export function sendSuccess(res, data, { status = 200, message = 'OK', meta = undefined } = {}) {
  const body = { success: true, message, data };
  if (meta !== undefined) body.meta = meta;
  return res.status(status).json(body);
}

export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }
}

export const Errors = {
  badRequest: (msg, details) => new AppError(msg, 400, 'BAD_REQUEST', details),
  unauthorized: (msg = 'Authentication required') => new AppError(msg, 401, 'UNAUTHORIZED'),
  forbidden: (msg = 'You do not have permission for this action') => new AppError(msg, 403, 'FORBIDDEN'),
  notFound: (msg = 'Resource not found') => new AppError(msg, 404, 'NOT_FOUND'),
  conflict: (msg, details) => new AppError(msg, 409, 'CONFLICT', details),
  unprocessable: (msg, details) => new AppError(msg, 422, 'VALIDATION_ERROR', details),
};
