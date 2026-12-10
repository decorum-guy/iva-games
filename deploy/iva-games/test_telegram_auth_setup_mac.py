"""Telegram setup configuration tests with no network, SSH or Keychain access.

Every token, password, account, port and RFC 5737 address below is a fixture.
"""

from contextlib import ExitStack, redirect_stderr, redirect_stdout
import importlib.util
import io
import json
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch


SCRIPT = Path(__file__).with_name('telegram-auth-setup-mac.py')
SPEC = importlib.util.spec_from_file_location('telegram_auth_setup_mac', SCRIPT)
setup = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(setup)

SHA = 'a' * 40
TOKEN = '0' * 4 + ':' + 'fixture-token-value-' + 'x' * 20
ADMIN_ARGS = ['--admin-helper', '/fixture/admin-helper.py', '--ssh-port', '22022']


class TelegramAuthSetupMacTest(unittest.TestCase):
    def setUp(self):
        self.stack = ExitStack()
        self.addCleanup(self.stack.close)
        self.output = io.StringIO()
        self.errors = io.StringIO()
        self.stack.enter_context(redirect_stdout(self.output))
        self.stack.enter_context(redirect_stderr(self.errors))
        self.run = self.stack.enter_context(patch.object(
            setup.subprocess, 'run', side_effect=AssertionError('Unexpected external command')))
        self.popen = self.stack.enter_context(patch.object(
            setup.subprocess, 'Popen', side_effect=AssertionError('Unexpected tunnel process')))
        self.socket = self.stack.enter_context(patch.object(
            setup.socket, 'socket', side_effect=AssertionError('Unexpected socket')))
        self.prompt = self.stack.enter_context(patch.object(
            setup.getpass, 'getpass', side_effect=AssertionError('Unexpected credential prompt')))

    def setup_flow(self, extra_args=(), existing_url=''):
        """Run the actual orchestration against explicit transport doubles."""
        trace = []
        reads = 0
        tunnel = object()

        def bot_api(port, token, method, body=None):
            nonlocal reads
            self.assertEqual(port, 45678)
            self.assertEqual(token, TOKEN)
            trace.append(('api', method, body))
            if method == 'getMe':
                return {'is_bot': True, 'username': 'fixture_bot', 'id': 12345}
            if method == 'getWebhookInfo':
                reads += 1
                return {'url': existing_url if reads == 1 else setup.WEBHOOK}
            return True

        self.prompt.side_effect = None
        self.prompt.return_value = TOKEN
        self.stack.enter_context(patch.object(setup, 'telegram_tunnel', return_value=(tunnel, 45678)))
        stopped = self.stack.enter_context(patch.object(setup, 'stop_tunnel'))
        self.stack.enter_context(patch.object(setup, 'bot_api', side_effect=bot_api))
        configured = self.stack.enter_context(patch.object(
            setup, 'configure_vps', side_effect=lambda helper, request, port: trace.append(
                ('vps', dict(request), port))))
        setup.main([*ADMIN_ARGS, *extra_args])
        stopped.assert_called_once_with(tunnel)
        self.run.assert_not_called()
        self.popen.assert_not_called()
        self.socket.assert_not_called()
        return trace, configured

    def test_default_webhook_uses_dns_and_preserves_preflight_order(self):
        trace, configured = self.setup_flow()
        webhook = next(item[2] for item in trace if item[:2] == ('api', 'setWebhook'))
        self.assertNotIn('ip_address', webhook)
        self.assertEqual(webhook['url'], setup.WEBHOOK)
        self.assertEqual(webhook['allowed_updates'], ['message', 'callback_query'])
        self.assertEqual(len(configured.call_args_list), 2)
        first, second = configured.call_args_list
        self.assertTrue(first.args[1]['check'])
        self.assertNotIn('check', second.args[1])
        self.assertEqual(webhook['secret_token'], second.args[1]['secret'])
        self.assertEqual(first.args[2], 22022)
        self.assertEqual(second.args[2], 22022)
        kinds = [item[0] if item[0] == 'vps' else item[1] for item in trace]
        self.assertLess(kinds.index('vps'), kinds.index('setWebhook'))
        self.assertGreater(len(kinds) - 1 - kinds[::-1].index('vps'), kinds.index('setWebhook'))

    def test_explicit_documentation_ipv4_is_the_only_webhook_pin(self):
        trace, _ = self.setup_flow(['--webhook-ip', '198.51.100.27'])
        webhook = next(item[2] for item in trace if item[:2] == ('api', 'setWebhook'))
        self.assertEqual(webhook['ip_address'], '198.51.100.27')

    def test_invalid_or_missing_configuration_fails_before_credentials_or_network(self):
        invalid = [
            ['--admin-helper', '/fixture/helper.py'],
            ['--admin-helper', '/fixture/helper.py', '--ssh-port', '0'],
            ['--admin-helper', '/fixture/helper.py', '--ssh-port', '65536'],
            ['--admin-helper', '/fixture/helper.py', '--ssh-port', 'not-a-port'],
            [*ADMIN_ARGS, '--webhook-ip', '999.1.2.3'],
            [*ADMIN_ARGS, '--webhook-ip', 'https://example.invalid'],
            [*ADMIN_ARGS, '--webhook-ip', '198.51.100.27:443'],
            [*ADMIN_ARGS, '--webhook-ip', '2001:db8::1'],
            [*ADMIN_ARGS, '--webhook-ip', '127.0.0.1'],
            [*ADMIN_ARGS, '--webhook-ip', '0.0.0.0'],
            ['--outbound-sha', SHA],
            ['--outbound-sha', 'invalid', '--keychain-account', 'fixture-admin'],
            ['--outbound-sha', SHA, '--keychain-account='],
            ['--outbound-sha', SHA, '--keychain-account=fixture\nadmin'],
            ['--outbound-sha', SHA, '--keychain-account=-w'],
            ['--outbound-sha', SHA, '--keychain-account', 'fixture-admin', '--ssh-alias=-oProxyCommand=bad'],
            ['--outbound-sha', SHA, '--keychain-account', 'fixture-admin', '--ssh-alias=fixture\nhost'],
            ['--outbound-sha', SHA, '--keychain-account', 'fixture-admin', '--ssh-alias=host;command'],
            ['--outbound-sha', SHA, '--keychain-account', 'fixture-admin', '--ssh-port', '22022'],
            ['--outbound-sha', SHA, '--keychain-account', 'fixture-admin', '--webhook-ip', '198.51.100.27'],
        ]
        for arguments in invalid:
            with self.subTest(arguments=arguments), self.assertRaises(SystemExit) as failure:
                setup.main(arguments)
            self.assertEqual(failure.exception.code, 2)
        self.prompt.assert_not_called()
        self.run.assert_not_called()
        self.popen.assert_not_called()
        self.socket.assert_not_called()

    def test_admin_helper_uses_explicit_port_and_keeps_secret_in_stdin(self):
        self.run.side_effect = None
        self.run.return_value = subprocess.CompletedProcess([], 0, stdout='configured\n', stderr='')
        request = {'secret': 'fixture-webhook-secret', 'bot_id': '12345'}
        setup.configure_vps(Path('/fixture/helper.py'), request, 22022)
        args, kwargs = self.run.call_args
        self.assertEqual(args[0][-2:], ['sudo', '22022'])
        self.assertNotIn(request['secret'], ' '.join(args[0]))
        self.assertIn(json.dumps(request), kwargs['input'])
        self.assertEqual(self.output.getvalue(), 'configured\n')

    def test_outbound_keeps_keychain_and_strict_ssh_flow_with_explicit_identifiers(self):
        password = 'fixture-sudo-secret'
        self.run.side_effect = [
            subprocess.CompletedProcess([], 0, stdout=password + '\n', stderr=''),
            subprocess.CompletedProcess([], 0, stdout='', stderr=''),
        ]
        setup.configure_outbound_vps(TOKEN, SHA, 'fixture-host', 'Fixture service', 'fixture-admin')
        keychain, ssh = self.run.call_args_list
        self.assertEqual(keychain.args[0], [
            '/usr/bin/security', 'find-generic-password', '-s', 'Fixture service',
            '-a', 'fixture-admin', '-w',
        ])
        command = ssh.args[0]
        self.assertEqual(command[-2], 'fixture-host')
        self.assertIn('-oBatchMode=yes', command)
        self.assertIn('-oStrictHostKeyChecking=yes', command)
        self.assertNotIn(password, ' '.join(command))
        self.assertNotIn(TOKEN, ' '.join(command))
        first_line, payload = ssh.kwargs['input'].split('\n', 1)
        self.assertEqual(first_line, password)
        self.assertEqual(json.loads(payload), {'outbound': True, 'token': TOKEN, 'sha': SHA})
        self.assertNotIn(password, self.output.getvalue())
        self.assertNotIn(TOKEN, self.output.getvalue())

    def test_failed_keychain_does_not_attempt_ssh(self):
        self.run.side_effect = None
        self.run.return_value = subprocess.CompletedProcess([], 1, stdout='', stderr='fixture error')
        with self.assertRaisesRegex(RuntimeError, 'Связки ключей'):
            setup.configure_outbound_vps(TOKEN, SHA, 'fixture-host', 'Fixture service', 'fixture-admin')
        self.run.assert_called_once()
        self.popen.assert_not_called()
        self.socket.assert_not_called()

    def test_outbound_mode_uses_existing_webhook_without_reconfiguring_it(self):
        self.prompt.side_effect = None
        self.prompt.return_value = TOKEN
        tunnel = object()
        self.stack.enter_context(patch.object(setup, 'telegram_tunnel', return_value=(tunnel, 45678)))
        stopped = self.stack.enter_context(patch.object(setup, 'stop_tunnel'))
        api = self.stack.enter_context(patch.object(setup, 'bot_api', side_effect=[
            {'is_bot': True, 'username': 'fixture_bot', 'id': 12345}, {'url': setup.WEBHOOK},
        ]))
        outbound = self.stack.enter_context(patch.object(setup, 'configure_outbound_vps'))
        setup.main(['--outbound-sha', SHA, '--keychain-account', 'fixture-admin'])
        outbound.assert_called_once_with(TOKEN, SHA, 'iva-games', 'Iva Games VPS', 'fixture-admin')
        self.assertEqual([call.args[2] for call in api.call_args_list], ['getMe', 'getWebhookInfo'])
        stopped.assert_called_once_with(tunnel)
        self.run.assert_not_called()


if __name__ == '__main__':
    unittest.main()
