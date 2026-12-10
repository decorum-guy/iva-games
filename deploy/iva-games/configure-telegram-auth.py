#!/usr/bin/env python3
"""Privileged VPS helper. Read the bot configuration on stdin."""

import base64
import fcntl
import ipaddress
import json
import os
from pathlib import Path
import re
import secrets
import sys
import tempfile

import activation

PROXY_PORT = 11081
OUTBOUND_PROBE = r'''
import { request } from 'node:https';
import { SocksProxyAgent } from 'socks-proxy-agent';
const { TELEGRAM_AUTH_PROXY_URL, TELEGRAM_AUTH_BOT_TOKEN, TELEGRAM_AUTH_BOT_ID } = process.env;
try {
  const agent = new SocksProxyAgent(TELEGRAM_AUTH_PROXY_URL);
  const result = await new Promise((resolve, reject) => {
    const call = request({hostname: 'api.telegram.org', path: `/bot${TELEGRAM_AUTH_BOT_TOKEN}/getMe`,
      method: 'POST', agent, signal: AbortSignal.timeout(8000)}, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('error', reject);
      response.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString())); }
        catch { reject(new Error('Invalid Telegram response')); }
      });
    });
    call.on('error', reject);
    call.end();
  });
  agent.destroy();
  if (result.ok !== true || result.result.is_bot !== true || String(result.result.id) !== TELEGRAM_AUTH_BOT_ID) process.exit(1);
} catch { process.exit(1); }
'''


def write_env(path, text):
    with tempfile.NamedTemporaryFile(mode='w', dir=path.parent, delete=False) as output:
        destination = Path(output.name)
        try:
            output.write(text)
            output.flush()
            os.fsync(output.fileno())
            os.replace(destination, path)
        finally:
            destination.unlink(missing_ok=True)


def configure_outbound(request):
    token, sha = (request[key] for key in ('token', 'sha'))
    if not isinstance(token, str) or not re.fullmatch(r'\d{4,}:[A-Za-z0-9_-]{20,}', token) or (
        not isinstance(sha, str) or not re.fullmatch(r'[a-f0-9]{40}', sha)
    ):
        raise RuntimeError('Invalid outgoing Telegram configuration.')
    with (activation.STATE / 'release.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if (activation.STATE / 'pending.json').exists():
            raise RuntimeError('Resolve the pending platform deployment first.')
        path = activation.CONFIG / 'platform.env'
        config = activation.platform_environment(path)
        if config.get('TELEGRAM_AUTH_ENABLED') != 'true' or config.get('TELEGRAM_AUTH_BOT_ID') != token.split(':')[0]:
            raise RuntimeError('Use the token of the bot already receiving login updates.')
        pins = activation.load(activation.CONFIG / 'pins.json')
        if pins.get('sha') != sha:
            raise RuntimeError('The requested platform release is not installed.')
        gateway = activation.command('docker', 'network', 'inspect', 'iva-games_default',
                                     '--format', '{{(index .IPAM.Config 0).Gateway}}').strip()
        if not ipaddress.IPv4Address(gateway).is_private:
            raise RuntimeError('The platform proxy must listen on the private bridge.')
        activation.command('systemctl', 'is-active', '--quiet', 'iva-games-telegram-proxy')
        settings = {'TELEGRAM_AUTH_BOT_TOKEN': token, 'TELEGRAM_AUTH_PROXY_URL': f'socks5h://{gateway}:{PROXY_PORT}'}
        old_text = path.read_text()
        original = [line for line in old_text.splitlines() if line.partition('=')[0] not in settings]
        new_text = '\n'.join(original + [f'{key}={value}' for key, value in settings.items()]) + '\n'
        changed = any(config.get(key) != value for key, value in settings.items())
        if changed:
            write_env(path, new_text)
        try:
            if changed:
                activation.up(pins, 'platform')
            activation.compose(pins, 'exec', '-T', 'platform', 'node', '--input-type=module', '-e', OUTBOUND_PROBE)
            if not activation.public_health():
                raise RuntimeError('Public readiness check failed.')
        except (OSError, RuntimeError):
            if changed:
                write_env(path, old_text)
                activation.up(pins, 'platform')
            raise RuntimeError('Outgoing Telegram verification failed.') from None
    print('Платформа подтвердила доступ к Telegram через kz-bot и готовность сайта.')


def configure():
    if os.geteuid() != 0:
        raise RuntimeError('Run the VPS helper with sudo.')
    request = json.loads(sys.stdin.buffer.read(4096))
    if request.get('outbound') is True:
        configure_outbound(request)
        return
    bot_id, username, secret = (request[k] for k in ('bot_id', 'username', 'secret'))
    if not all(isinstance(value, str) for value in (bot_id, username, secret)) or (
        not re.fullmatch(r'[1-9]\d{3,18}', bot_id)
        or not re.fullmatch('[A-Za-z0-9_]{5,32}', username)
        or not re.fullmatch('[A-Za-z0-9_-]{32,256}', secret)
    ):
        raise RuntimeError('Invalid bot configuration.')
    with (activation.STATE / 'release.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if (activation.STATE / 'pending.json').exists():
            raise RuntimeError('Resolve the pending platform deployment first.')
        path = activation.CONFIG / 'platform.env'
        config = activation.platform_environment(path)
        if config.get('TELEGRAM_AUTH_BOT_ID') not in (None, '', bot_id):
            raise RuntimeError('Switching bot identity requires an account migration.')
        if request.get('check') is True:
            return
        if config.get('MAIL_MODE') != 'disabled':
            raise RuntimeError('The Telegram platform release is not installed.')
        pins = activation.load(activation.CONFIG / 'pins.json')
        old_text = path.read_text()
        key = config.get('TELEGRAM_AUTH_CODE_KEY_BASE64') or base64.b64encode(secrets.token_bytes(32)).decode()
        settings = {
            'TELEGRAM_AUTH_ENABLED': 'true',
            'TELEGRAM_AUTH_BOT_ID': bot_id,
            'TELEGRAM_AUTH_BOT_USERNAME': username,
            'TELEGRAM_AUTH_WEBHOOK_SECRET': secret,
            'TELEGRAM_AUTH_CODE_KEY_BASE64': key,
        }
        original = [line for line in old_text.splitlines() if line.partition('=')[0] not in settings]
        new_text = '\n'.join(original + [f'{field}={value}' for field, value in settings.items()]) + '\n'
        write_env(path, new_text)
        try:
            activation.up(pins, 'platform')
            probe = activation.compose(
                pins, 'exec', '-T', 'platform', 'node', '-e',
                """fetch('http://127.0.0.1:4310/api/platform/v1/session').then(r=>r.json()).then(s=>{
                    if (!s.auth?.telegram || s.auth.email) process.exit(1);
                }).catch(()=>process.exit(1))""",
            )
            if probe:
                raise RuntimeError('Unexpected platform readiness result.')
        except RuntimeError:
            write_env(path, old_text)
            activation.up(pins, 'platform')
            raise
    print(f'Telegram account bot @{username} is configured on the VPS.')


if __name__ == '__main__':
    try:
        configure()
    except (KeyError, OSError, TypeError, ValueError, RuntimeError) as error:
        print(str(error) if isinstance(error, RuntimeError) else 'Cannot configure the account bot.', file=sys.stderr)
        sys.exit(1)
