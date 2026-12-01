"""Scheduled backup orchestration tests; service copies/Docker are controlled doubles.

Underlying pause/WAL/SQLite verification is exercised separately by test_backup.py.
These tests do not claim activation, Docker acceptance or offsite replication.
"""
import datetime as dt
import fcntl
import importlib.util
import json
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import patch

import activation

HERE = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location('scheduled_backup', HERE / 'scheduled-backup.py')
scheduled = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(scheduled)


class ScheduledBackupTest(unittest.TestCase):
    def setUp(self):
        self.work = tempfile.TemporaryDirectory(prefix='iva-scheduled-backup-')
        self.root = Path(self.work.name)
        self.sets = self.root / 'scheduled'
        self.state, self.config, self.runtime = (self.root / name for name in ('state', 'config', 'runtime'))
        for path in (self.sets, self.state, self.config, self.runtime):
            path.mkdir(mode=0o700)
        self.pins = {'services': {service: {'image': f'ghcr.io/decorum-guy/iva-games-{service}@sha256:' + 'a' * 64}
                                  for service in scheduled.SERVICES}}
        (self.config / 'pins.json').write_text(json.dumps(self.pins))
        self.patches = [patch.object(scheduled, 'ROOT', self.sets),
                        patch.object(activation, 'STATE', self.state),
                        patch.object(activation, 'CONFIG', self.config),
                        patch.object(activation, 'RUNTIME', self.runtime),
                        patch.object(activation, 'command', self.command)]
        for patched in self.patches:
            patched.start()
        self.calls = []
        self.volumes = set()
        self.backup_failure = None
        self.restore_failure = False
        self.volume_collision = False
        self.check_lock = False
        self.sequence = 0

    def tearDown(self):
        for patched in reversed(self.patches):
            patched.stop()
        self.work.cleanup()

    def service_copy(self, destination, service):
        destination.mkdir(mode=0o700)
        (destination / 'data').mkdir(mode=0o700)
        (destination / 'service.txt').write_text(service + '\n')
        (destination / 'image-reference.txt').write_text(self.pins['services'][service]['image'] + '\n')
        with sqlite3.connect(destination / 'data' / f'{service}.sqlite') as database:
            database.execute('CREATE TABLE retained (value TEXT)')
            database.execute("INSERT INTO retained VALUES ('durable test data')")

    def command(self, *args, **kwargs):
        self.calls.append((args, kwargs))
        if self.check_lock:
            with (self.state / 'release.lock').open('a') as contender:
                with self.assertRaises(BlockingIOError):
                    fcntl.flock(contender, fcntl.LOCK_EX | fcntl.LOCK_NB)
        binary = Path(args[0]).name
        if binary == 'backup.sh':
            _, service, destination = args
            self.assertEqual(kwargs['timeout'], 180)
            self.assertEqual(kwargs['cleanup_timeout'], 25)
            self.assertEqual(kwargs['env']['CHESS_IMAGE'], self.pins['services']['chess']['image'])
            self.service_copy(Path(destination), service)
            if self.backup_failure == service:
                (Path(destination) / 'INCOMPLETE').touch()
                raise RuntimeError('controlled backup failure')
            return ''
        if binary == 'restore-check.sh':
            _, source, volume = args
            self.assertTrue(scheduled.service_verified(Path(source), Path(source).name))
            self.assertNotIn(volume, self.volumes)
            self.volumes.add(volume)
            self.assertEqual(kwargs['cleanup_timeout'], 25)
            if self.restore_failure:
                raise RuntimeError('controlled restore failure')
            return ''
        if args[:3] == ('docker', 'volume', 'ls'):
            name = args[4].removeprefix('name=^').removesuffix('$')
            return name if name in self.volumes or self.volume_collision else ''
        if args[:3] == ('docker', 'volume', 'rm'):
            self.assertEqual(len(args), 4)
            self.volumes.remove(args[3])
            return args[3]
        self.fail(f'Unexpected command: {args}')

    def complete(self, day, *, restored=False):
        self.sequence += 1
        created = dt.datetime(2026, 11, day, 1, 15, tzinfo=dt.timezone.utc)
        path = self.sets / (created.strftime('%Y%m%dT%H%M%SZ-') + f'{self.sequence:016x}')
        path.mkdir(mode=0o700)
        for service in scheduled.SERVICES:
            self.service_copy(path / service, service)
        owner = {'owner': scheduled.OWNER, 'set_id': path.name}
        (path / 'OWNER.json').write_text(json.dumps(owner))
        manifest = {**owner, 'created_at': int(created.timestamp()), 'services': list(scheduled.SERVICES), 'offsite': 'not_configured'}
        (path / 'COMPLETE.json').write_text(json.dumps(manifest))
        if restored:
            (path / 'RESTORE_CHECK.json').write_text(json.dumps({**owner, 'services': list(scheduled.SERVICES)}))
        return path

    def test_publishes_complete_two_service_set_and_local_only_receipt(self):
        path = scheduled.backup(dt.datetime(2026, 11, 30, 1, 15, tzinfo=dt.timezone.utc))
        self.assertFalse((path / 'INCOMPLETE').exists())
        self.assertIsNotNone(scheduled.verified_set(path))
        receipt = json.loads((self.state / 'scheduled-backup.json').read_text())
        self.assertEqual(receipt['set_id'], path.name)
        self.assertEqual(receipt['offsite'], 'not_configured')
        self.assertEqual([call[0][1] for call in self.calls], ['chess', 'platform'])
        self.assertFalse(self.volumes)

    def test_partial_second_service_does_not_publish_or_prune_last_good_sets(self):
        previous = [self.complete(day) for day in range(1, 21)]
        good_receipt = {'previous': 'unchanged'}
        (self.state / 'scheduled-backup.json').write_text(json.dumps(good_receipt))
        self.backup_failure = 'platform'
        with self.assertRaisesRegex(RuntimeError, 'controlled backup failure'):
            scheduled.backup(dt.datetime(2026, 11, 30, tzinfo=dt.timezone.utc))
        self.assertTrue(all(path.exists() for path in previous))
        partial = [path for path in self.sets.iterdir() if (path / 'INCOMPLETE').exists()]
        self.assertEqual(len(partial), 1)
        self.assertFalse((partial[0] / 'COMPLETE.json').exists())
        self.assertIsNone(scheduled.verified_set(partial[0]))
        self.assertEqual(json.loads((self.state / 'scheduled-backup.json').read_text()), good_receipt)

    def test_retention_keeps_daily_weekly_newest_and_last_restore_while_ignoring_unowned_data(self):
        history = {day: self.complete(day, restored=day == 1) for day in range(1, 31)}
        deployment = self.root / '20261001T000000Z-old-deploy-platform'
        deployment.mkdir(); (deployment / 'keep').write_text('deployment rollback data')
        incomplete = self.sets / '20261001T000000Z-aaaaaaaaaaaaaaaa'
        incomplete.mkdir(); (incomplete / 'INCOMPLETE').touch()
        unknown = self.sets / '20261002T000000Z-bbbbbbbbbbbbbbbb'
        unknown.mkdir(); (unknown / 'OWNER.json').write_text('{"owner":"someone-else"}')
        symlink = self.sets / '20261003T000000Z-cccccccccccccccc'
        symlink.symlink_to(deployment, target_is_directory=True)
        nested_symlink = history[2] / 'chess' / 'data' / 'do-not-follow'
        nested_symlink.symlink_to(deployment, target_is_directory=True)
        scheduled.retain_sets()
        kept_days = {day for day, path in history.items() if path.exists()}
        self.assertEqual(kept_days, {1, 2, 15, 22, 24, 25, 26, 27, 28, 29, 30})
        self.assertEqual((deployment / 'keep').read_text(), 'deployment rollback data')
        self.assertTrue(incomplete.exists()); self.assertTrue(unknown.exists()); self.assertTrue(symlink.is_symlink())
        self.assertTrue(nested_symlink.is_symlink())

    def test_lock_contention_never_pauses_or_changes_a_service(self):
        with (self.state / 'release.lock').open('a') as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            with patch.object(sys, 'argv', ['scheduled-backup.py', 'backup']):
                self.assertEqual(scheduled.main(), 75)
        self.assertEqual(self.calls, [])

    def test_interrupted_retention_never_leaves_a_partial_set_marked_complete(self):
        history = [self.complete(day) for day in range(1, 31)]
        with patch.object(scheduled.shutil, 'rmtree', side_effect=OSError('controlled interruption')):
            with self.assertRaises(OSError):
                scheduled.retain_sets()
        retiring = list(self.sets.glob('*/PRUNING.json'))
        self.assertEqual(len(retiring), 1)
        self.assertIsNone(scheduled.verified_set(retiring[0].parent))
        self.assertIsNotNone(scheduled.verified_set(history[-1]))

    def test_new_complete_copy_is_protected_even_when_host_clock_moves_backwards(self):
        history = [self.complete(day) for day in range(1, 31)]
        source = scheduled.backup(dt.datetime(2026, 10, 1, tzinfo=dt.timezone.utc))
        self.assertIsNotNone(scheduled.verified_set(source))
        self.assertIsNotNone(scheduled.verified_set(history[-1]))

    def test_main_holds_the_existing_release_lock_for_both_backups(self):
        self.check_lock = True
        with patch.object(sys, 'argv', ['scheduled-backup.py', 'backup']):
            self.assertEqual(scheduled.main(), 0)
        self.assertEqual(len(self.calls), 2)
        with (self.state / 'release.lock').open('a') as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)

    def test_pending_deployment_and_symlink_root_are_refused_before_copy(self):
        (self.state / 'pending.json').write_text('{}')
        with self.assertRaisesRegex(RuntimeError, 'Pending deployment'):
            scheduled.backup()
        (self.state / 'pending.json').unlink()
        link = self.root / 'linked-root'; link.symlink_to(self.sets, target_is_directory=True)
        with patch.object(scheduled, 'ROOT', link):
            with self.assertRaisesRegex(RuntimeError, 'without symlinks'):
                scheduled.backup()
        self.assertEqual(self.calls, [])

    def test_restore_checks_latest_set_and_removes_only_its_new_disposable_volumes(self):
        self.complete(29)
        latest = self.complete(30)
        self.volumes.add('production-do-not-touch')
        self.assertEqual(scheduled.restore_check(), latest)
        self.assertEqual(self.volumes, {'production-do-not-touch'})
        self.assertTrue((latest / 'RESTORE_CHECK.json').exists())
        receipt = json.loads((self.state / 'scheduled-restore-check.json').read_text())
        self.assertEqual(receipt['set_id'], latest.name)
        self.assertEqual(receipt['offsite'], 'not_configured')
        restores = [args for args, _ in self.calls if Path(args[0]).name == 'restore-check.sh']
        self.assertEqual([Path(args[1]).name for args in restores], ['chess', 'platform'])

    def test_restore_failure_cleans_created_volume_but_never_marks_success(self):
        source = self.complete(30)
        self.restore_failure = True
        with self.assertRaisesRegex(RuntimeError, 'controlled restore failure'):
            scheduled.restore_check()
        self.assertFalse(self.volumes)
        self.assertFalse((source / 'RESTORE_CHECK.json').exists())
        self.assertFalse((self.state / 'scheduled-restore-check.json').exists())
        self.assertTrue((source / 'chess' / 'data' / 'chess.sqlite').exists())

    def test_restore_name_collision_never_deletes_or_starts_that_volume(self):
        self.complete(30)
        self.volume_collision = True
        with self.assertRaisesRegex(RuntimeError, 'already exists'):
            scheduled.restore_check()
        self.assertEqual(len(self.calls), 1)
        self.assertEqual(self.calls[0][0][:3], ('docker', 'volume', 'ls'))


if __name__ == '__main__':
    unittest.main()
