"""Real restore shell + controlled Docker CLI; no Docker daemon or VPS is used."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

import activation

HERE = Path(__file__).resolve().parent
DOCKER = r'''#!/usr/bin/env python3
import json, os, pathlib, signal, sys
root = pathlib.Path(os.environ['RESTORE_TEST_ROOT'])
args = sys.argv[1:]
with (root / 'commands.jsonl').open('a') as log:
    log.write(json.dumps(args) + '\n')
containers = root / 'containers'
fault = os.environ.get('RESTORE_TEST_FAULT', '')
if args[:2] == ['volume', 'inspect']:
    sys.exit(1)
elif args[:2] == ['image', 'inspect']:
    pass
elif args[:2] == ['volume', 'create']:
    (root / 'created-volume').write_text(args[2])
elif args[0] == 'ps':
    if fault == 'inventory_failure': sys.exit(1)
    prefix = args[args.index('--filter') + 1].removeprefix('name=')
    for path in containers.iterdir():
        if prefix in path.name: print(path.name)
elif args[0] == 'run':
    assert '--name' in args, 'every disposable Docker run must be named before launch'
    name = args[args.index('--name') + 1]
    assert name.startswith('iva-games-restore-test-')
    assert args[args.index('--network') + 1] == 'none'
    marker = containers / name
    marker.write_text('running')
    copy = name.endswith('-copy')
    if copy:
        (root / 'copy-started').touch()
        if fault == 'copy_reply_lost': sys.exit(1)
        if fault == 'copy_timeout': signal.pause()
        marker.unlink()
    else:
        if fault == 'runtime_reply_lost': sys.exit(1)
        print(name)
elif args[0] == 'inspect':
    if 'ExitCode' in args[2]: print('0')
    else: print('running/healthy')
elif args[0] == 'exec':
    sys.stdin.read()
elif args[0] == 'stop':
    assert (containers / args[-1]).exists()
    (containers / args[-1]).write_text('stopped')
elif args[0] == 'rm':
    assert args[1] == '--force'
    assert args[2].startswith('iva-games-restore-test-')
    if fault == 'cleanup_failure': sys.exit(1)
    (containers / args[2]).unlink()
else:
    raise AssertionError('Unexpected fake Docker action: ' + repr(args))
'''


@unittest.skipUnless(shutil.which('timeout'), 'Restore cleanup requires GNU timeout on Linux')
class RestoreCleanupTest(unittest.TestCase):
    def setUp(self):
        self.work = tempfile.TemporaryDirectory(prefix='iva-restore-cleanup-')
        self.root = Path(self.work.name)
        self.backup = self.root / 'backup'
        (self.backup / 'data').mkdir(parents=True)
        (self.backup / 'service.txt').write_text('platform\n')
        (self.backup / 'image-reference.txt').write_text('ghcr.io/decorum-guy/iva-games-platform@sha256:' + 'a' * 64 + '\n')
        self.containers = self.root / 'containers'; self.containers.mkdir()
        (self.containers / 'production-platform').write_text('running')
        self.bin = self.root / 'bin'; self.bin.mkdir()
        (self.bin / 'docker').write_text(DOCKER); (self.bin / 'docker').chmod(0o700)
        self.volume = 'iva-games-restore-test-cleanup'
        self.env = {**os.environ, 'PATH': f'{self.bin}{os.pathsep}{os.environ["PATH"]}', 'RESTORE_TEST_ROOT': str(self.root)}

    def tearDown(self):
        self.work.cleanup()

    def run_script(self, fault=''):
        return subprocess.run(['bash', str(HERE / 'restore-check.sh'), str(self.backup), self.volume],
                              capture_output=True, text=True, timeout=10,
                              env={**self.env, 'RESTORE_TEST_FAULT': fault})

    def assert_production_only(self):
        self.assertEqual([path.name for path in self.containers.iterdir()], ['production-platform'])
        self.assertEqual((self.containers / 'production-platform').read_text(), 'running')

    def test_success_removes_only_the_named_disposable_runtime(self):
        result = self.run_script()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assert_production_only()

    def test_lost_copy_reply_still_removes_its_named_container(self):
        result = self.run_script('copy_reply_lost')
        self.assertNotEqual(result.returncode, 0)
        self.assertTrue((self.root / 'copy-started').exists())
        self.assert_production_only()

    def test_lost_runtime_reply_still_removes_its_named_container(self):
        result = self.run_script('runtime_reply_lost')
        self.assertNotEqual(result.returncode, 0)
        self.assert_production_only()

    def test_outer_timeout_waits_for_disposable_copy_cleanup(self):
        with self.assertRaises(RuntimeError):
            activation.command('bash', str(HERE / 'restore-check.sh'), str(self.backup), self.volume,
                               timeout=2, cleanup_timeout=5,
                               env={**self.env, 'RESTORE_TEST_FAULT': 'copy_timeout'})
        self.assertTrue((self.root / 'copy-started').exists())
        self.assert_production_only()

    def test_preexisting_name_is_not_removed_and_no_volume_is_created(self):
        collision = self.containers / (self.volume + '-copy'); collision.write_text('preexisting')
        result = self.run_script()
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(collision.read_text(), 'preexisting')
        self.assertFalse((self.root / 'created-volume').exists())

    def test_failed_inventory_is_refused_before_any_docker_mutation(self):
        result = self.run_script('inventory_failure')
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('Could not inspect restore container names', result.stderr)
        self.assertFalse((self.root / 'created-volume').exists())
        self.assert_production_only()
        commands = [json.loads(line) for line in (self.root / 'commands.jsonl').read_text().splitlines()]
        self.assertEqual([args[0] for args in commands], ['volume', 'image', 'ps'])

    def test_cleanup_failure_is_not_reported_as_success(self):
        result = self.run_script('cleanup_failure')
        self.assertNotEqual(result.returncode, 0)
        self.assertTrue((self.containers / (self.volume + '-runtime')).exists())
        self.assertEqual((self.containers / 'production-platform').read_text(), 'running')


if __name__ == '__main__':
    unittest.main()
