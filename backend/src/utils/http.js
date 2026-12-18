/** Error with an HTTP status and stable machine-readable code. */
export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message, code = 'VALIDATION_ERROR', details) =>
  new ApiError(400, code, message, details);
export const unauthorized = (message = 'Please sign in to continue.') =>
  new ApiError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = 'You do not have access to this resource.') =>
  new ApiError(403, 'FORBIDDEN', message);
export const notFound = (message = 'Resource not found.') =>
  new ApiError(404, 'NOT_FOUND', message);
export const conflict = (message, code = 'CONFLICT') => new ApiError(409, code, message);

/** Wrap async route handlers so rejected promises reach the error middleware. */
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

export const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });
