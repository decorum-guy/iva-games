import { expect, test } from '@playwright/test';

// Unlike Vite preview acceptance, this suite uses the actual production HTTP host
// and its policy. The other online file retains its existing 2D-only options.
test.use({ viewport: { width: 1280, height: 900 }, launchOptions: {
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
} });

const games = ['remorse', 'overdrive', 'colossus', 'wildcard', 'chorus', 'chimera', 'signal',
  'echo', 'veil', 'borrowed-strike'] as const;
interface PolicyViolation {
  directive: string;
  blockedURI: string;
  sourceFile: string;
  line: number;
  column: number;
  disposition: string;
}
type PolicyWindow = Window & { __httpPolicyViolations?: PolicyViolation[] };

test.afterEach(async ({ page }, testInfo) => {
  if (testInfo.status === testInfo.expectedStatus || page.isClosed()) return;
  const violations = await page.evaluate(() => (window as PolicyWindow).__httpPolicyViolations ?? []).catch(() => null);
  console.log('Production CSP violation details:', JSON.stringify(violations));
});

for (const game of games) test(`${game}: production policy permits real 3D modules and assets`, async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const target = Object.assign(window, { __httpPolicyViolations: [] as PolicyViolation[] });
    // Keep the resource origin/path or data MIME, never a full embedded payload.
    const resource = (uri: string) => uri.startsWith('data:') ? uri.split(',')[0] + ',[payload omitted]' : uri;
    window.addEventListener('securitypolicyviolation', event => {
      target.__httpPolicyViolations.push({
        directive: event.effectiveDirective,
        blockedURI: resource(event.blockedURI),
        sourceFile: resource(event.sourceFile),
        line: event.lineNumber,
        column: event.columnNumber,
        disposition: event.disposition,
      });
    });
    // Presentation preferences only; every game still starts through its public UI.
    const preferences: Record<string, unknown> = {
      'remorse-settings-v1': { locale: 'en', board: '3d', sound: false, reduce: true },
      'overdrive-settings-v1': { version: 1, settings: { lang: 'en', mute: true, volume: 0, view: '3d', reduced: true } },
      'colossus.settings.v1': { lang: 'en', view: '3d', sound: false, reduced: true, theme: 'ivory' },
      'iva.wildcard.preferences.v1': { lang: 'en', view: '3d', volume: 0, level: 1 },
      'iva.chorus.preferences.v1': { language: 'en', sound: false, view: '3d' },
      'chimera.settings.v1': { lang: 'en', view: '3d', volume: 0, level: 1 },
      'signal:settings:1': { lang: 'en', view: '3d', sound: false, level: 1 },
    };
    for (const [key, value] of Object.entries(preferences)) localStorage.setItem(key, JSON.stringify(value));
  });
  const response = await page.goto(`/${game}/`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()['content-security-policy']).toContain("worker-src 'self'");
  expect(response?.headers()['content-security-policy']?.split(';').map(value => value.trim())).toContain("font-src 'self' data:");
  expect(response?.headers()['cache-control']).toBe('no-cache');
  if (game === 'echo' || game === 'veil' || game === 'borrowed-strike') {
    await expect(page.locator('[data-sculptures="12"] canvas')).toBeVisible({ timeout: 30_000 });
  } else if (game === 'remorse') {
    await page.getByTestId('mode-learn').click();
    await page.getByTestId('tutorial-start').click();
  }
  else if (game === 'colossus') await page.getByTestId('start-game').click();
  else {
    if (game === 'wildcard' || game === 'chorus') await page.getByRole('button', { name: 'New game', exact: true }).click();
    await page.getByRole('button', { name: 'Start game', exact: true }).click();
  }
  const canvas = page.locator('canvas').first();
  await expect(canvas).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => canvas.evaluate(element => {
    const surface = element as HTMLCanvasElement;
    const context = surface.getContext('webgl2') ?? surface.getContext('webgl');
    return !!context && !context.isContextLost() && surface.width > 100 && surface.height > 100;
  }), { timeout: 30_000 }).toBe(true);
  await page.waitForLoadState('networkidle');
  await page.evaluate(async () => { await document.fonts.ready; });
  if (game === 'remorse') await expect(page.locator('[data-scene-ready="true"]')).toBeVisible();

  if (game === 'signal') {
    // A real user move starts the packaged search module. Its reply is committed
    // to the ordinary save; merely constructing a Worker would not prove it ran.
    await page.locator('button').filter({ hasText: /^2D$/ }).click();
    await page.locator('button[data-square="e2"]').click();
    const workerStarted = page.waitForEvent('worker');
    await page.locator('button[data-square="e4"]').click();
    const worker = await workerStarted;
    expect(new URL(worker.url()).pathname).toMatch(/search\.worker-[A-Za-z0-9_-]+\.js$/);
    await expect.poll(() => page.evaluate(() => {
      const save = JSON.parse(localStorage.getItem('signal:save:1') ?? 'null') as { state?: { ply?: number } } | null;
      return save?.state?.ply;
    }), { timeout: 20_000 }).toBe(2);
  }
  expect(await page.evaluate(() => (window as PolicyWindow).__httpPolicyViolations)).toEqual([]);
  expect(errors).toEqual([]);
});
