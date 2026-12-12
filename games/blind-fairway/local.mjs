import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../../', import.meta.url))
const port = Number(process.argv[2] || 46271)
const origin = 'http://127.0.0.1:' + port
const folder = resolve(root, '.runtime', 'fairway-' + port)
const child = spawn(process.execPath, ['dist-platform/main.js'], {
  cwd: root,
  stdio: 'inherit',
  env: {
    SystemRoot: process.env.SystemRoot,
    PATH: process.env.PATH,
    TEMP: process.env.TEMP,
    NODE_ENV: 'development',
    PLATFORM_HOST: '127.0.0.1',
    PLATFORM_PORT: String(port),
    PORTAL_ORIGIN: origin,
    PLATFORM_ALLOWED_HOSTS: '127.0.0.1:' + port,
    PLATFORM_ALLOWED_ORIGINS: origin,
    PLATFORM_DATABASE_PATH: resolve(folder, 'portal.sqlite'),
    PLATFORM_LAB_DATABASE_PATH: resolve(folder, 'runtime.sqlite'),
    MAIL_MODE: 'file',
    MAIL_FILE_DIRECTORY: resolve(folder, 'mail'),
    TELEGRAM_ENABLED: 'false',
    TELEGRAM_AUTH_ENABLED: 'false',
    PORTAL_DIST_DIRECTORY: resolve(root, 'apps/portal/dist'),
  },
})
child.on('exit', (code) => (process.exitCode = code ?? 1))
