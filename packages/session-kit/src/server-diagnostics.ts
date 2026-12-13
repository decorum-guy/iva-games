/** Server-only structured diagnostics. User payloads and exception messages never enter logs. */
export interface ServerDiagnosticContext {
  /** A static operation/route label, never a request URL. */
  route?: string;
  method?: string;
  gameId?: string;
  matchId?: string;
  roomId?: string;
}

export interface ServerDiagnostics {
  report(event: string, error: unknown, context?: ServerDiagnosticContext): void;
  snapshot(): { errors: number; lastErrorAt: number | null };
}

interface ErrorSummary { type: string; code?: string; frames: string[] }
const errorTypes = new Set(['Error', 'TypeError', 'RangeError', 'SyntaxError', 'ReferenceError',
  'EvalError', 'URIError', 'AggregateError', 'SqliteError', 'SessionError', 'BenchError']);
const sqliteCodes = new Set(['SQLITE_ERROR', 'SQLITE_INTERNAL', 'SQLITE_PERM', 'SQLITE_ABORT',
  'SQLITE_BUSY', 'SQLITE_LOCKED', 'SQLITE_NOMEM', 'SQLITE_READONLY', 'SQLITE_INTERRUPT',
  'SQLITE_IOERR', 'SQLITE_CORRUPT', 'SQLITE_NOTFOUND', 'SQLITE_FULL', 'SQLITE_CANTOPEN',
  'SQLITE_PROTOCOL', 'SQLITE_EMPTY', 'SQLITE_SCHEMA', 'SQLITE_TOOBIG', 'SQLITE_CONSTRAINT',
  'SQLITE_MISMATCH', 'SQLITE_MISUSE', 'SQLITE_NOLFS', 'SQLITE_AUTH', 'SQLITE_FORMAT',
  'SQLITE_RANGE', 'SQLITE_NOTADB', 'SQLITE_NOTICE', 'SQLITE_WARNING']);

function property(value: object, key: string): unknown {
  try { return Reflect.get(value, key); } catch { return undefined; }
}

function contextForLog(context: ServerDiagnosticContext | undefined): ServerDiagnosticContext {
  const clean: ServerDiagnosticContext = {};
  if (!context || typeof context !== 'object') return clean;
  for (const key of ['route', 'method', 'gameId', 'matchId', 'roomId'] as const) {
    const value = property(context, key);
    // Reject complete unsafe fields, including query strings, userinfo, whitespace and controls.
    if (key === 'method' && (typeof value !== 'string' || !['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'CONNECT', 'TRACE'].includes(value))) continue;
    if (typeof value === 'string' && /^[A-Za-z0-9/:._-]{1,128}$/.test(value)) clean[key] = value;
  }
  return clean;
}

function sourceFrames(stack: unknown, message: unknown): string[] {
  if (typeof stack !== 'string') return [];
  const frames: string[] = [];
  // Skip the entire exception header/message. Keep only source locations, not function names,
  // eval strings or arguments; those can contain request data or credentials.
  const messageAt = typeof message === 'string' && message ? stack.indexOf(message) : -1;
  const firstFrame = stack.indexOf('\n', messageAt >= 0 && messageAt <= 128 ? messageAt + (message as string).length : 0);
  if (firstFrame < 0) return frames;
  for (const line of stack.slice(firstFrame, firstFrame + 16_384).split('\n').slice(1, 33)) {
    if (!/^\s+at\s/.test(line)) continue;
    // A drive path may contain spaces, Unicode or file URL escapes. Only let
    // the same ASCII project suffix through, never the Windows home prefix.
    const windows = /(?:\(|\s)(?:file:\/\/\/|\/)?[A-Za-z]:\/[^()?#\r\n]*?\/((?:apps|games|packages|dist-platform|dist-server|node_modules)\/[A-Za-z0-9_./-]+):(\d+):(\d+)\)?$/.exec(line.replaceAll('\\', '/'));
    const location = windows ?? /(?:\(|\s)((?:file:\/\/\/|\/|node:)[A-Za-z0-9_./:-]+):(\d+):(\d+)\)?$/.exec(line);
    if (!location) continue;
    const [, path, row, column] = location;
    if (!/\.(?:[cm]?js|tsx?)$/.test(path) && !path.startsWith('node:')) continue;
    // Never emit a host username or private directory above the checked-in/built code.
    const relative = /(?:^|\/)((?:apps|games|packages|dist-platform|dist-server|node_modules)\/.*)$/.exec(path)?.[1]
      ?? (path.startsWith('node:') ? path : path.split('/').at(-1)!);
    if (relative.length > 240) continue;
    frames.push(`${relative}:${row}:${column}`);
    if (frames.length === 12) break;
  }
  return frames;
}

function summarizeError(error: unknown): ErrorSummary {
  if (!(error instanceof Error)) return { type: 'ThrownValue', frames: [] };
  const name = property(error, 'name');
  const code = property(error, 'code');
  // SQLite's extended code suffixes are finite constants. Keep their base only.
  const baseCode = typeof code === 'string' ? /^SQLITE_[A-Z]+/.exec(code)?.[0] : undefined;
  return {
    type: typeof name === 'string' && errorTypes.has(name) ? name : 'Error',
    ...(baseCode && sqliteCodes.has(baseCode) ? { code: baseCode } : {}),
    frames: sourceFrames(property(error, 'stack'), property(error, 'message')),
  };
}

/** Counts diagnostics since process start; no unbounded queue or per-player state. */
export function createServerDiagnostics(service: string, options: {
  now?: () => number;
  write?: (line: string) => void;
} = {}): ServerDiagnostics {
  const serviceName = /^[a-z][a-z0-9-]{0,31}$/.test(service) ? service : 'server';
  const now = options.now ?? Date.now;
  const write = options.write ?? ((line: string) => console.error(line));
  let errors = 0, lastErrorAt: number | null = null;
  return {
    report(event, error, context) {
      errors = Math.min(Number.MAX_SAFE_INTEGER, errors + 1);
      try {
        const time = now();
        lastErrorAt = Number.isSafeInteger(time) && time >= 0 ? time : Date.now();
        write(JSON.stringify({ level: 'error', time: lastErrorAt, service: serviceName,
          event: /^[A-Z][A-Z0-9_]{0,63}$/.test(event) ? event : 'SERVER_ERROR',
          ...contextForLog(context), error: summarizeError(error) }));
      } catch {
        // A failed diagnostic sink must never replace the original failure or break recovery.
      }
    },
    snapshot: () => ({ errors, lastErrorAt }),
  };
}

/** Worker messages contain only the sanitized JSON above; validate again before forwarding.
 * The parent supplies its own timestamp/service and accounts for the fault in /health. */
export function forwardServerDiagnostic(diagnostics: ServerDiagnostics, line: string): boolean {
  if (line.length > 8192) return false;
  try {
    const record: unknown = JSON.parse(line);
    if (!record || typeof record !== 'object') return false;
    const event = property(record, 'event'), summary = property(record, 'error');
    if (typeof event !== 'string' || !/^[A-Z][A-Z0-9_]{0,63}$/.test(event) || !summary || typeof summary !== 'object') return false;
    const type = property(summary, 'type'), frames = property(summary, 'frames'), code = property(summary, 'code');
    if (typeof type !== 'string' || !Array.isArray(frames)) return false;
    const error = new Error();
    error.name = errorTypes.has(type) ? type : 'Error';
    error.stack = [error.name, ...frames.slice(0, 12).filter(frame => typeof frame === 'string' &&
      /^(?:[A-Za-z0-9_./-]+\.(?:[cm]?js|tsx?)|node:[A-Za-z0-9_/-]+):\d+:\d+$/.test(frame))
      .map(frame => `    at (${String(frame).startsWith('node:') ? frame : '/' + frame})`)].join('\n');
    if (typeof code === 'string' && sqliteCodes.has(code)) Object.assign(error, { code });
    diagnostics.report(event, type === 'ThrownValue' ? undefined : error, contextForLog(record as ServerDiagnosticContext));
    return true;
  } catch { return false; }
}
