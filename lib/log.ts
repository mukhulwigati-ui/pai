// Logging error yang aman: pesan asli exception tetap terlihat,
// tetapi rahasia (connection string, token, nilai env sensitif) disamarkan.

const SECRET_ENV_KEYS = [
  'DATABASE_URL',
  'DIRECT_URL',
  'JWT_SECRET',
  'SUPABASE_SERVICE_ROLE_KEY',
  'GEMINI_API_KEY',
  'GOOGLE_API_KEY',
];

export function redact(input: string): string {
  let out = input;

  for (const key of SECRET_ENV_KEYS) {
    const value = process.env[key];
    if (value && value.length >= 6) {
      out = out.split(value).join(`[${key}]`);
    }
  }

  return out
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s'"<>]+/gi, (m) =>
      /^https?:\/\//i.test(m) ? m : '[url-disamarkan]'
    )
    .replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/g, '[jwt]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [token]')
    .replace(/\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}/g, '[bcrypt-hash]')
    .replace(/(password|passwd|secret|token|apikey|api_key)(["']?\s*[:=]\s*["']?)[^\s"',}]+/gi, '$1$2[disamarkan]');
}

export function newErrorId(): string {
  return Math.random().toString(36).slice(2, 10);
}

/**
 * Mencatat error dengan nama, kode, pesan asli, dan beberapa frame stack
 * (semua sudah disamarkan). Mengembalikan errorId untuk dicocokkan dengan
 * laporan pengguna.
 */
export function logError(scope: string, error: unknown, extra?: Record<string, unknown>): string {
  const id = newErrorId();
  const e = error as { name?: unknown; code?: unknown; message?: unknown; stack?: unknown; cause?: unknown } | null;

  const name = typeof e?.name === 'string' ? e.name : typeof error;
  const code = typeof e?.code === 'string' || typeof e?.code === 'number' ? String(e.code) : undefined;
  const message = redact(typeof e?.message === 'string' ? e.message : String(error));
  const stack =
    typeof e?.stack === 'string'
      ? redact(e.stack).split('\n').slice(0, 8).join('\n')
      : undefined;
  const cause =
    e?.cause instanceof Error ? redact(`${e.cause.name}: ${e.cause.message}`) : undefined;

  console.error(
    JSON.stringify({ level: 'error', scope, errorId: id, name, code, message, cause, extra, stack })
  );

  return id;
}
