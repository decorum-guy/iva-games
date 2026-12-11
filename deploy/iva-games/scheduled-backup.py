#!/usr/bin/env python3
"""Owned local backup sets. This does not configure or claim offsite replication."""
import datetime as dt
import fcntl
import json
import os
from pathlib import Path
import re
import shutil
import sys
import uuid

import activation

ROOT = Path('/srv/iva-games-backups/scheduled')
OWNER = 'iva-games-scheduled-v1'
SERVICES = ('chess', 'platform')
SET_NAME = re.compile(r'\d{8}T\d{6}Z-[0-9a-f]{16}')
IMAGE = re.compile(r'ghcr\.io/decorum-guy/iva-games-(chess|platform)@sha256:[0-9a-f]{64}')


def read_json(path):
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 65536:
        raise ValueError('Invalid backup metadata')
    return json.loads(path.read_text())


def ensure_root():
    if not ROOT.is_absolute() or any(path.is_symlink() for path in (ROOT, *ROOT.parents)):
        raise RuntimeError('Scheduled backup root must be an absolute directory without symlinks')
    ROOT.mkdir(mode=0o700, parents=True, exist_ok=True)
    if not ROOT.is_dir() or ROOT.stat().st_mode & 0o077 or ROOT.stat().st_uid != os.geteuid():
        raise RuntimeError('Scheduled backup root must be a private directory (0700)')


def service_verified(path, service):
    if path.is_symlink() or not path.is_dir() or (path / 'INCOMPLETE').exists():
        return False
    if not (path / 'data').is_dir() or any(child.is_symlink() for child in path.rglob('*')):
        return False
    try:
        image = (path / 'image-reference.txt').read_text().strip()
        return ((path / 'service.txt').read_text().strip() == service and IMAGE.fullmatch(image)
                and f'iva-games-{service}@' in image)
    except (OSError, ValueError):
        return False


def verified_set(path):
    """Only our complete, non-symlink sets can ever become retention candidates."""
    if (not SET_NAME.fullmatch(path.name) or path.is_symlink() or not path.is_dir()
            or path.parent != ROOT or (path / 'INCOMPLETE').exists()
            or any(child.is_symlink() for child in path.rglob('*'))):
        return None
    try:
        owner = read_json(path / 'OWNER.json')
        manifest = read_json(path / 'COMPLETE.json')
        if owner != {'owner': OWNER, 'set_id': path.name}:
            return None
        if (not isinstance(manifest, dict) or manifest.get('owner') != OWNER or manifest.get('set_id') != path.name
                or manifest.get('services') != list(SERVICES)
                or type(manifest.get('created_at')) is not int):
            return None
        created = dt.datetime.fromtimestamp(manifest['created_at'], dt.timezone.utc)
        if not path.name.startswith(created.strftime('%Y%m%dT%H%M%SZ-')):
            return None
        if not all(service_verified(path / service, service) for service in SERVICES):
            return None
        return manifest
    except (OSError, ValueError, OverflowError, TypeError):
        return None


def complete_sets():
    return sorted(((path, manifest) for path in ROOT.iterdir()
                   if (manifest := verified_set(path)) is not None),
                  key=lambda pair: (pair[1]['created_at'], pair[0].name), reverse=True)


def restored(path):
    try:
        record = read_json(path / 'RESTORE_CHECK.json')
        return (isinstance(record, dict) and record.get('owner') == OWNER and record.get('set_id') == path.name
                and record.get('services') == list(SERVICES))
    except (OSError, ValueError, TypeError):
        return False


def retain_sets(protected=None):
    """Keep 7 daily + 4 weekly representatives and the latest tested restore set.

    Existing deployment copies, partial sets, unknown folders and symlinks are
    deliberately outside this deletion policy. No last-good set is removed.
    """
    sets = complete_sets()
    if not sets:
        return []
    keep = {sets[0][0]}
    if protected is not None:
        if verified_set(protected) is None:
            raise RuntimeError('The new backup is no longer complete; retention refused')
        keep.add(protected)  # Also protect this run if the host clock moved backwards.
    days, weeks = set(), set()
    for path, manifest in sets:
        created = dt.datetime.fromtimestamp(manifest['created_at'], dt.timezone.utc)
        day, week = created.date(), created.isocalendar()[:2]
        if day not in days and len(days) < 7:
            keep.add(path); days.add(day)
        if week not in weeks and len(weeks) < 4:
            keep.add(path); weeks.add(week)
    last_restore = next((path for path, _ in sets if restored(path)), None)
    if last_restore is not None:
        keep.add(last_restore)
    if not shutil.rmtree.avoids_symlink_attacks:
        raise RuntimeError('Safe directory removal is unavailable; retention refused')
    deleted = []
    for path, _ in sets:
        # Recheck the ownership manifest immediately before deleting, under the
        # release lock and the private root. rmtree does not follow swapped links.
        if path not in keep and verified_set(path) is not None:
            # A killed deletion must never leave a partial directory still
            # advertised as a complete restore point on the next run.
            os.replace(path / 'COMPLETE.json', path / 'PRUNING.json')
            descriptor = os.open(path, os.O_DIRECTORY)
            try:
                os.fsync(descriptor)
            finally:
                os.close(descriptor)
            shutil.rmtree(path)
            deleted.append(path.name)
    return deleted


def current_release():
    if (activation.STATE / 'pending.json').exists():
        raise RuntimeError('Pending deployment must be recovered before scheduled backup work')
    pins = activation.load(activation.CONFIG / 'pins.json')
    for service in SERVICES:
        image = pins.get('services', {}).get(service, {}).get('image', '')
        if not IMAGE.fullmatch(image) or f'iva-games-{service}@' not in image:
            raise RuntimeError('Expected existing pinned images for both services')
    return pins


def backup(now=None):
    ensure_root()
    pins = current_release()
    now = now or dt.datetime.now(dt.timezone.utc)
    stamp = now.astimezone(dt.timezone.utc).replace(microsecond=0)
    path = ROOT / (stamp.strftime('%Y%m%dT%H%M%SZ-') + uuid.uuid4().hex[:16])
    path.mkdir(mode=0o700)
    (path / 'INCOMPLETE').touch(mode=0o600)
    activation.save(path / 'OWNER.json', {'owner': OWNER, 'set_id': path.name})
    for service in SERVICES:
        # Reuse the established pause/copy/thaw/SQLite-check contract and its
        # bounded signal cleanup. The release lock stays held throughout thaw.
        activation.command(str(activation.RUNTIME / 'backup.sh'), service, str(path / service),
                           timeout=180, cleanup_timeout=25, env=activation.release_env(pins))
        if not service_verified(path / service, service):
            raise RuntimeError('Backup verification did not produce a complete service copy')
    manifest = {'owner': OWNER, 'set_id': path.name, 'created_at': int(stamp.timestamp()),
                'services': list(SERVICES), 'offsite': 'not_configured'}
    activation.save(path / 'COMPLETE.json', manifest)
    (path / 'INCOMPLETE').unlink()
    activation.save(activation.STATE / 'scheduled-backup.json', manifest)
    deleted = retain_sets(protected=path)
    print(f'LOCAL_BACKUP_COMPLETE {path.name}; offsite=not_configured; pruned={len(deleted)}')
    return path


def remove_restore_volume(volume):
    # The caller proved this random name did not exist before restore-check.
    # Never force-remove a volume; an attached verifier must be inspected first.
    present = activation.command('docker', 'volume', 'ls', '--filter', f'name=^{volume}$',
                                 '--format', '{{.Name}}', timeout=10)
    if not present:
        return
    if present != volume or not re.fullmatch(r'iva-games-restore-scheduled-[0-9a-f]{16}-(chess|platform)', volume):
        raise RuntimeError('Unexpected restore volume; cleanup refused')
    activation.command('docker', 'volume', 'rm', volume, timeout=10)


def restore_check(now=None):
    ensure_root()
    current_release()
    sets = complete_sets()
    if not sets:
        raise RuntimeError('No complete scheduled backup is available for restore checking')
    path, _ = sets[0]
    for service in SERVICES:
        volume = f'iva-games-restore-scheduled-{uuid.uuid4().hex[:16]}-{service}'
        present = activation.command('docker', 'volume', 'ls', '--filter', f'name=^{volume}$',
                                     '--format', '{{.Name}}', timeout=10)
        if present:
            raise RuntimeError('Restore volume name already exists; refusing to touch it')
        try:
            activation.command(str(activation.RUNTIME / 'restore-check.sh'), str(path / service), volume,
                               timeout=180, cleanup_timeout=25)
        finally:
            remove_restore_volume(volume)
    now = now or dt.datetime.now(dt.timezone.utc)
    record = {'owner': OWNER, 'set_id': path.name, 'checked_at': int(now.timestamp()),
              'services': list(SERVICES), 'offsite': 'not_configured'}
    activation.save(path / 'RESTORE_CHECK.json', record)
    activation.save(activation.STATE / 'scheduled-restore-check.json', record)
    print(f'LOCAL_RESTORE_CHECK_COMPLETE {path.name}; offsite=not_configured')
    return path


def main():
    os.umask(0o077)
    if len(sys.argv) != 2 or sys.argv[1] not in ('backup', 'restore-check'):
        print('Usage: scheduled-backup.py backup|restore-check', file=sys.stderr)
        return 2
    try:
        with (activation.STATE / 'release.lock').open('a') as lock:
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                print('DEFERRED release lock busy', file=sys.stderr)
                return 75
            (backup if sys.argv[1] == 'backup' else restore_check)()
    except Exception as error:
        # Do not print command arguments, Docker output, credentials or raw causes.
        print(f'SCHEDULED_BACKUP_FAILED {type(error).__name__}', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
