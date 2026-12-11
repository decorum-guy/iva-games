"""Restore CLI regression: configured runtime paths must open restored SQLite data.

Docker is a CLI double, not an image acceptance. Its runtime checks the effective
database environment against the image registry and reads actual restored rows.
"""
import json
import os
import pathlib
import shutil
import sqlite3
import subprocess
import tempfile
import unittest


HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parent.parent
FAKE_DOCKER = r'''#!/usr/bin/env python3
import json, os, pathlib, shutil, sqlite3, subprocess, sys
root = pathlib.Path(os.environ['RESTORE_TEST_ROOT'])
args = sys.argv[1:]
containers = root / 'containers'
if args[:2] == ['volume', 'inspect']:
    sys.exit(1)
elif args[:2] == ['volume', 'create']:
    (root / 'volume').mkdir()
elif args[:2] == ['image', 'inspect']:
    pass
elif args[0] == 'ps':
    prefix = args[args.index('--filter') + 1].removeprefix('name=')
    for path in containers.iterdir():
        if prefix in path.name: print(path.name)
elif args[0] == 'run':
    assert args[args.index('--network') + 1] == 'none'
    if '--name' not in args:
        assert args[args.index('--entrypoint') + 1] == 'node'
        key, value = args[args.index('--env') + 1].split('=', 1)
        script = sys.stdin.read().replace("'/backup'", json.dumps(str(root / 'backup' / 'data')))
        script = script.replace("'/app/game-registry.json'", json.dumps(str(root / 'registry.json')))
        result = subprocess.run(['node', '--input-type=module', '-'], input=script, text=True, env={**os.environ, key: value})
        sys.exit(result.returncode)
    assert '--name' in args
    name = args[args.index('--name') + 1]
    assert name in ('iva-games-restore-test-copy', 'iva-games-restore-test-runtime')
    marker = containers / name
    marker.write_text('running')
    if '--entrypoint' in args:
        shutil.copytree(root / 'backup' / 'data', root / 'volume', dirs_exist_ok=True)
        marker.unlink()  # --rm copy container exits after copying the actual files.
    else:
        assert '--read-only' in args
        env = {'DATABASE_PATH': '/data/remorse.sqlite'}  # Existing image default.
        for index, arg in enumerate(args):
            if arg == '--env':
                key, value = args[index + 1].split('=', 1)
                env[key] = value
        expected = json.loads((root / 'expected-paths.json').read_text())
        for game in json.loads((root / 'registry.json').read_text())['games']:
            database = game.get('chess', {}).get('database')
            if not database:
                continue
            path = env.get(database['environment'])
            assert path == expected[database['environment']], (game['gameId'], path)
            # Read-only URI fails if a configured path would create an empty DB.
            with sqlite3.connect((root / 'volume' / path.removeprefix('/data/')).as_uri() + '?mode=ro', uri=True) as db:
                assert db.execute('SELECT value FROM durable').fetchall() == [(game['gameId'],)]
        (root / 'runtime-checked').touch()
        print(name)
elif args[0] == 'inspect':
    print('0' if 'ExitCode' in args[2] else 'running/healthy')
elif args[0] == 'exec':
    # The separate image fixture covers the Node integrity verifier. This test
    # targets whether the launched process receives the restored file mappings.
    assert (root / 'runtime-checked').exists()
    sys.stdin.read()
elif args[0] == 'stop':
    assert args[-1] == 'iva-games-restore-test-runtime'
    assert (containers / args[-1]).exists()
elif args[0] == 'rm':
    assert args[1] == '--force'
    assert args[-1] in ('iva-games-restore-test-copy', 'iva-games-restore-test-runtime')
    (containers / args[-1]).unlink()
else:
    raise AssertionError('Unexpected Docker action: ' + repr(args))
'''


class RestoreTest(unittest.TestCase):
    def setUp(self):
        self.work = tempfile.TemporaryDirectory(prefix='iva-restore-test-')
        self.root = pathlib.Path(self.work.name)
        (self.root / 'bin').mkdir()
        (self.root / 'containers').mkdir()
        (self.root / 'containers' / 'production-chess').write_text('running')
        self.backup = self.root / 'backup'
        (self.backup / 'data').mkdir(parents=True)
        self.backup.joinpath('service.txt').write_text('chess\n')
        self.backup.joinpath('image-reference.txt').write_text('ghcr.io/decorum-guy/iva-games-chess@sha256:' + 'a' * 64 + '\n')
        registry = REPO / 'packages' / 'game-registry' / 'games.json'
        shutil.copy2(registry, self.root / 'registry.json')
        self.expected_paths = {}
        for game in json.loads(registry.read_text())['games']:
            database = game.get('chess', {}).get('database')
            if database:
                self.expected_paths[database['environment']] = '/data/' + database['file']
                with sqlite3.connect(self.backup / 'data' / database['file']) as db:
                    db.execute('CREATE TABLE durable(value TEXT)')
                    db.execute('INSERT INTO durable VALUES (?)', (game['gameId'],))
        (self.root / 'expected-paths.json').write_text(json.dumps(self.expected_paths))
        docker = self.root / 'bin' / 'docker'
        docker.write_text(FAKE_DOCKER)
        docker.chmod(0o700)
        self.env = {**os.environ, 'PATH': str(self.root / 'bin') + os.pathsep + os.environ['PATH'],
                    'RESTORE_TEST_ROOT': str(self.root)}

    def tearDown(self):
        self.work.cleanup()

    def run_restore(self, script=None):
        return subprocess.run(['bash', str(script or HERE / 'restore-check.sh'), str(self.backup), 'iva-games-restore-test'],
                              env=self.env, capture_output=True, text=True, timeout=10)

    def test_every_registered_runtime_database_reads_its_restored_rows(self):
        result = self.run_restore()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue((self.root / 'runtime-checked').exists())
        self.assertIn('Restore and isolated health passed', result.stdout)
        self.assertEqual([path.name for path in (self.root / 'containers').iterdir()], ['production-chess'])

    def test_missing_runtime_mapping_is_caught_by_the_regression_fixture(self):
        script = self.root / 'restore-missing-mapping.sh'
        original = (HERE / 'restore-check.sh').read_text()
        changed = original.replace('do args+=(--env "$assignment"); done',
                                   'do [[ "$assignment" == WILDCARD_DATABASE_PATH=* ]] || args+=(--env "$assignment"); done')
        self.assertNotEqual(changed, original)
        script.write_text(changed)
        shutil.copy2(HERE / 'chess-database-layout.mjs', self.root / 'chess-database-layout.mjs')
        result = self.run_restore(script)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("('wildcard', None)", result.stderr)
        self.assertFalse((self.root / 'runtime-checked').exists())
        self.assertNotIn('Restore and isolated health passed', result.stdout)

    def test_recorded_legacy_mapping_wins_over_a_duplicate_canonical_database(self):
        data = self.backup / 'data'
        (data / 'echo.sqlite').rename(data / 'remorse.sqlite.echo.sqlite')
        with sqlite3.connect(data / 'echo.sqlite') as db:
            db.execute('CREATE TABLE durable(value TEXT)')
            db.execute("INSERT INTO durable VALUES ('unused')")
        self.expected_paths['ECHO_DATABASE_PATH'] = '/data/remorse.sqlite.echo.sqlite'
        layout = json.dumps(self.expected_paths)
        (self.root / 'expected-paths.json').write_text(layout)
        (self.backup / 'chess-database-paths.json').write_text(layout)
        result = self.run_restore()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue((self.root / 'runtime-checked').exists())


if __name__ == '__main__':
    unittest.main()
