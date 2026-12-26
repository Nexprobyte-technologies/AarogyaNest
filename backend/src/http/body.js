import { ApiError } from '../utils/http.js';

const MAX_BODY_BYTES = 1024 * 1024;
const MAX_DOCUMENT_BODY_BYTES = 8 * 1024 * 1024;

function isJsonContentType(value) {
  return /^application\/json(?:\s*;|$)/i.test(String(value || ''));
}

/**
 * Parse a JSON request body using the raw Node.js request stream.
 * Enforces the standard JSON body limit, with a larger cap for booking document uploads.
 */
export function readJsonBody(req, { limit = /^POST\s+\/api\/bookings\/[^/?]+\/documents(?:\?|$)/i.test(`${req.method || ''} ${req.url || ''}`) ? MAX_DOCUMENT_BODY_BYTES : MAX_BODY_BYTES } = {}) {
  return new Promise((resolve, reject) => {
    if (!isJsonContentType(req.headers['content-type'])) {
      // Drain any non-JSON payload so keep-alive connections are not left with unread data.
      req.on('error', () => {});
      req.on('aborted', () => {});
      req.resume();
      resolve({});
      return;
    }

    const chunks = [];
    let size = 0;
    let settled = false;

    const cleanup = () => {
      req.removeListener('data', onData);
      req.removeListener('end', onEnd);
      // Keep the error/aborted guards attached; they become no-ops once settled
      // and prevent unhandled stream errors while an early error response drains.
    };

    const fail = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const onData = (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > limit) {
        fail(new ApiError(413, 'PAYLOAD_TOO_LARGE', `Request body is too large (maximum ${Math.floor(limit / (1024 * 1024))} MB).`));
        // Drain the rest instead of leaving the request stream paused.
        req.resume();
        return;
      }
      chunks.push(chunk);
    };

    const onEnd = () => {
      if (settled) return;
      settled = true;
      cleanup();

      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }

      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch {
        reject(new ApiError(400, 'INVALID_JSON', 'Request body must be valid JSON.'));
        return;
      }

      if (parsed === null || typeof parsed !== 'object') {
        reject(new ApiError(400, 'INVALID_JSON', 'Request body must be a JSON object or array.'));
        return;
      }

      resolve(parsed);
    };

    const onError = () => fail(new ApiError(400, 'INVALID_REQUEST', 'Could not read the request body.'));

    const onAborted = () => fail(new ApiError(400, 'REQUEST_ABORTED', 'The request was aborted.'));

    req.on('data', onData);
    req.on('end', onEnd);
    req.on('error', onError);
    req.on('aborted', onAborted);
  });
}
