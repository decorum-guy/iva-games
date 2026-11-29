#!/usr/bin/env python3
"""Enter the dedicated BotFather token on the Mac and configure Iva Games."""

import argparse
import getpass
import json
from pathlib import Path
import re
import secrets
import socket
import subprocess
import sys
import time

WEBHOOK = 'https://iva-games.pro/integrations/telegram/auth-webhook'


def stop_tunnel(tunnel):
    if tunnel.poll() is None:
        tunnel.terminate()
    try:
        tunnel.wait(timeout=5)
    except subprocess.TimeoutExpired:
        tunnel.kill()
        tunnel.wait()


def start_tunnel(jump):
    with socket.socket() as probe:
        probe.bind(('127.0.0.1', 0))
        port = probe.getsockname()[1]
    proxy = [
        '-o', 'ProxyCommand=/usr/bin/ssh -T -oBatchMode=yes -oStrictHostKeyChecking=yes '
        '-oControlMaster=no -oControlPath=none -oConnectTimeout=8 -W %h:%p ha-vps',
    ] if jump else []
    tunnel = subprocess.Popen(
        ['/usr/bin/ssh', '-N', '-T', '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes',
         '-o', 'ControlMaster=no', '-o', 'ControlPath=none', '-o', 'ExitOnForwardFailure=yes',
         '-o', 'ConnectTimeout=8', *proxy, '-L', f'127.0.0.1:{port}:api.telegram.org:443', 'kz-bot'],
        stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    try:
        deadline = time.monotonic() + 10
        while tunnel.poll() is None and time.monotonic() < deadline:
            with socket.socket() as probe:
                probe.settimeout(0.5)
                if probe.connect_ex(('127.0.0.1', port)) == 0:
                    result = subprocess.run(
                        ['/usr/bin/curl', '--silent', '--max-time', '7', '--noproxy', '*',
                         '--connect-to', f'api.telegram.org:443:127.0.0.1:{port}', '--output', '/dev/null',
                         '--write-out', '%{http_code}', 'https://api.telegram.org/'],
                        capture_output=True, text=True, timeout=9, check=False,
                    )
                    if result.returncode == 0 and re.fullmatch(r'[23]\d\d', result.stdout):
                        return tunnel, port
                    break
            time.sleep(0.2)
    except BaseException:
        stop_tunnel(tunnel)
        raise
    stop_tunnel(tunnel)
    raise RuntimeError('Telegram tunnel did not reach the Bot API.')


def telegram_tunnel():
    # Both paths terminate at the same dedicated forwarding account and
    # validate its known host key. The secondary host only relays that SSH hop.
    for jump in (True, False):
        try:
            return start_tunnel(jump)
        except (OSError, RuntimeError, subprocess.TimeoutExpired):
            continue
    raise RuntimeError('Не удалось соединиться с Telegram через kz-bot. Повторите попытку позже.')


def bot_api(port, token, method, body=None):
    # curl receives the URL and any credentials over stdin; its errors are sanitized.
    config = [
        'silent', 'max-time = 15', 'noproxy = "*"',
        f'connect-to = "api.telegram.org:443:127.0.0.1:{port}"',
        f'url = "https://api.telegram.org/bot{token}/{method}"',
        'header = "Content-Type: application/json"',
        'data-binary = ' + json.dumps(json.dumps(body or {})),
    ]
    response = subprocess.run(['/usr/bin/curl', '--config', '-'], input='\n'.join(config) + '\n',
                              capture_output=True, text=True, timeout=20, check=False)
    try:
        result = json.loads(response.stdout)
    except ValueError:
        result = {}
    if response.returncode or result.get('ok') is not True:
        raise RuntimeError(f'Telegram Bot API не подтвердил {method}. Проверьте токен и соединение.')
    return result.get('result')


def configure_vps(admin_helper, request):
    script = ("exec /opt/iva-games/deploy/configure-telegram-auth.py <<'TELEGRAM_CONFIG'\n"
              + json.dumps(request) + '\nTELEGRAM_CONFIG\n')
    result = subprocess.run([sys.executable, str(admin_helper), 'sudo', '2233'], input=script,
                            text=True, timeout=190, check=False, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if result.returncode:
        raise RuntimeError('VPS не подтвердил конфигурацию. Проверьте SSH и готовность выпуска.')
    if result.stdout.strip():
        print(result.stdout.strip())


def configure_outbound_vps(token, sha):
    keychain = subprocess.run(['/usr/bin/security', 'find-generic-password', '-s', 'Iva Games VPS',
        '-a', 'iva-admin sudo', '-w'], capture_output=True, text=True, timeout=12, check=False)
    if keychain.returncode or not keychain.stdout.strip():
        raise RuntimeError('Не удалось получить административный доступ из Связки ключей Mac.')
    result = subprocess.run(['/usr/bin/ssh', '-T', '-oBatchMode=yes', '-oStrictHostKeyChecking=yes',
        '-oConnectTimeout=8', 'iva-games', "sudo -k -S -p '' -- /opt/iva-games/deploy/configure-telegram-auth.py"],
        input=keychain.stdout.rstrip('\n') + '\n' + json.dumps({'outbound': True, 'token': token, 'sha': sha}),
        capture_output=True, text=True, timeout=240, check=False)
    if result.returncode:
        raise RuntimeError('VPS не подтвердил исходящую отправку. Проверьте текущий выпуск и прокси.')
    print('Бот готов автоматически присылать новые коды входа.')


def main():
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--admin-helper', type=Path)
    mode.add_argument('--outbound-sha', metavar='DEPLOYED_SHA')
    options = parser.parse_args()
    print('Iva Games — подключение выделенного Telegram-бота')
    if options.outbound_sha and not re.fullmatch(r'[a-f0-9]{40}', options.outbound_sha):
        raise RuntimeError('Укажите SHA опубликованной версии.')
    print('Введите токен действующего бота из @BotFather. Введённые символы скрыты.' if options.outbound_sha
          else 'Введите токен нового бота из @BotFather. Введённые символы скрыты.')
    token = getpass.getpass('Токен бота: ').strip()
    if not re.fullmatch(r'\d{4,}:[A-Za-z0-9_-]{20,}', token):
        raise RuntimeError('Формат токена неверен.')
    tunnel, port = telegram_tunnel()
    try:
        identity = bot_api(port, token, 'getMe')
        if not identity.get('is_bot') or not re.fullmatch('[A-Za-z0-9_]{5,32}', identity.get('username', '')):
            raise RuntimeError('Telegram не подтвердил данные бота.')
        webhook = bot_api(port, token, 'getWebhookInfo')
        if options.outbound_sha:
            if webhook.get('url') != WEBHOOK:
                raise RuntimeError('Этот бот ещё не подключён к входу Iva Games.')
            configure_outbound_vps(token, options.outbound_sha)
            return
        if webhook.get('url') not in ('', WEBHOOK):
            raise RuntimeError('Этот бот уже подключён к другому адресу. Используйте отдельного бота для Iva Games.')
        request = {'bot_id': str(identity['id']), 'username': identity['username'], 'secret': secrets.token_urlsafe(40)}
        configure_vps(options.admin_helper, {**request, 'check': True})
        # Use the approved VPS during DNS propagation; Telegram still verifies
        # the certificate for the public hostname when delivering an update.
        bot_api(port, token, 'setWebhook', {'url': WEBHOOK, 'secret_token': request['secret'],
                'ip_address': '78.137.109.13', 'allowed_updates': ['message', 'callback_query']})
        configure_vps(options.admin_helper, request)
        try:
            info = bot_api(port, token, 'getWebhookInfo')
        except (OSError, RuntimeError, subprocess.TimeoutExpired):
            print('Telegram подтвердил установку webhook, VPS применил настройки. Повторная проверка webhook пока недоступна.')
        else:
            if info.get('url') != WEBHOOK:
                raise RuntimeError('Настройки VPS применены. Telegram вернул другой адрес webhook.')
        try:
            for language, labels in (('', ('Profile', 'Friends', 'Incoming requests')),
                                     ('ru', ('Профиль', 'Друзья', 'Входящие заявки'))):
                commands = [{'command': cmd, 'description': label}
                            for cmd, label in zip(('profile', 'friends', 'requests'), labels)]
                bot_api(port, token, 'setMyCommands', {'commands': commands, 'language_code': language})
        except (OSError, RuntimeError, subprocess.TimeoutExpired):
            print('Вход настроен. Команды можно открыть кнопками бота после /start.')
        print('Webhook сохранён. Регистрация станет доступна после публичного HTTPS.')
    finally:
        stop_tunnel(tunnel)


if __name__ == '__main__':
    try:
        main()
    except (OSError, RuntimeError, subprocess.TimeoutExpired) as error:
        print(str(error) if isinstance(error, RuntimeError) else 'Настройка не завершилась. Запустите окно повторно.', file=sys.stderr)
        sys.exit(1)
