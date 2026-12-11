const checks = [
  ['http://127.0.0.1:4331/health/ready', 1, 'buildRevision'],
  ['http://127.0.0.1:4320/health/realtime/ready', 'iva-realtime@1', 'revision'],
];
try {
  await Promise.all(checks.map(async ([url, protocolVersion, revisionField]) => {
    const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
    const health = await response.json();
    if (!response.ok || health.ok !== true || health.service !== 'iva-realtime' ||
        health.protocolVersion !== protocolVersion || health[revisionField] !== process.env.IVA_BUILD_SHA ||
        (health.unavailableMatches ?? 0) !== 0) {
      throw new Error('Realtime is not ready');
    }
  }));
} catch {
  process.exitCode = 1;
}
