const MAX_MESSAGE_LENGTH = 500;

/**
 * Removes credentials, connection strings, emails and token-like values from a
 * log message. Never pass request bodies or headers through this helper.
 */
export function redactSensitive(value) {
  if (typeof value !== 'string') return value;

  let text = value
    // Full connection URLs (including any user:password@ section)
    .replace(/postgres(?:ql)?:\/\/[^\s"'<>]+/gi, 'postgresql://[redacted]')
    // Authorization header values
    .replace(/\b(Bearer)\s+[A-Za-z0-9\-._~+/]+=*/gi, '$1 [redacted]')
    // JWT-shaped strings
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g, '[redacted-token]')
    // key=value pairs that commonly carry secrets
    .replace(/\b(password|passwd|pwd|secret|token|api[_-]?key)=([^&\s"']+)/gi, '$1=[redacted]')
    // Credentials embedded in non-PostgreSQL URLs
    .replace(/([a-z][a-z0-9+.-]*:\/\/)[^/\s"'@]+@/gi, '$1[redacted]@')
    // Email addresses (PII)
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]');

  if (text.length > MAX_MESSAGE_LENGTH) {
    text = `${text.slice(0, MAX_MESSAGE_LENGTH)}…`;
  }
  return text;
}

/**
 * Builds a compact, JSON-serialisable error description that is safe to log.
 * Database identifiers (code/table/constraint) are kept because they pinpoint
 * failures such as missing tables or bad credentials without exposing values.
 */
export function describeError(err) {
  if (!err) return { name: 'Error', message: 'Unknown error' };

  if (typeof err === 'string') {
    return { name: 'Error', message: redactSensitive(err) };
  }

  const out = { name: err.name || 'Error' };
  if (err.code !== undefined && err.code !== null) out.code = String(err.code);
  if (err.status !== undefined) out.status = err.status;
  if (err.statusCode !== undefined) out.statusCode = err.statusCode;
  if (err.message) out.message = redactSensitive(String(err.message));

  // Safe PostgreSQL / network diagnostic metadata (never row values or params).
  for (const key of ['severity', 'schema', 'table', 'column', 'constraint', 'routine', 'syscall', 'errno']) {
    if (err[key] !== undefined && err[key] !== null && typeof err[key] !== 'object') {
      out[key] = redactSensitive(String(err[key]));
    }
  }

  if (err.cause && err.cause !== err) {
    out.cause = describeError(err.cause);
  }
  return out;
}

/** Logs a sanitised error summary. Safe to call from any runtime path. */
export function logError(context, err) {
  try {
    console.error(context, JSON.stringify(describeError(err)));
  } catch {
    console.error(context, '[unloggable error]');
  }
}
