/** Native CORS handling compatible with the previous `cors` middleware configuration. */

function appendVary(res, value) {
  const current = res.getHeader('Vary');
  if (!current) {
    res.setHeader('Vary', value);
    return;
  }
  const values = String(current)
    .split(',')
    .map((part) => part.trim().toLowerCase());
  if (!values.includes(value.toLowerCase())) {
    res.setHeader('Vary', `${current}, ${value}`);
  }
}

export function parseOrigins(value) {
  return String(value || '*')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

/**
 * Applies CORS headers to every response and completes OPTIONS preflight
 * requests immediately. Returns true when the request was handled.
 */
export function applyCors(req, res, allowedOrigins) {
  const requestOrigin = req.headers.origin;
  const allowWildcard = allowedOrigins.includes('*');
  let allowedOrigin = null;

  if (requestOrigin) {
    if (allowWildcard || allowedOrigins.includes(requestOrigin)) {
      allowedOrigin = requestOrigin;
    }
  } else if (allowWildcard) {
    allowedOrigin = '*';
  }

  if (allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    if (allowedOrigin !== '*') appendVary(res, 'Origin');
  } else if (!allowWildcard) {
    appendVary(res, 'Origin');
  }

  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,PUT,PATCH,POST,DELETE');
    const requestHeaders = req.headers['access-control-request-headers'];
    if (requestHeaders) {
      res.setHeader('Access-Control-Allow-Headers', requestHeaders);
      appendVary(res, 'Access-Control-Request-Headers');
    }
    res.statusCode = 204;
    res.setHeader('Content-Length', '0');
    res.end();
    return true;
  }

  return false;
}
