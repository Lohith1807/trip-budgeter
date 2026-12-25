import { logger } from '../config/logger.js';
import { env } from '../config/env.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    code: 'ROUTE_NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
}

export function errorHandler(err, req, res, _next) {
  // Multer file-size/type errors
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({
      success: false,
      code: 'FILE_TOO_LARGE',
      message: `Receipt file exceeds maximum allowed size (${Math.round(env.MAX_UPLOAD_BYTES / 1024 / 1024)} MB)`,
    });
  }

  // Mongoose duplicate key error
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'resource';
    return res.status(409).json({
      success: false,
      code: 'DUPLICATE_KEY',
      message: `A record with this ${field} already exists`,
    });
  }

  // Mongoose cast / validation error
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      code: 'INVALID_ID',
      message: `Invalid identifier for ${err.path}`,
    });
  }
  if (err.name === 'ValidationError') {
    return res.status(422).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: err.message,
    });
  }

  const statusCode = err.statusCode || 500;
  const isOperational = Boolean(err.isOperational);

  if (statusCode >= 500) {
    logger.error({ err, method: req.method, url: req.originalUrl }, 'Unhandled server error');
  } else {
    logger.warn({ code: err.code, message: err.message, method: req.method, url: req.originalUrl }, 'Client error');
  }

  return res.status(statusCode).json({
    success: false,
    code: err.code || 'INTERNAL_ERROR',
    message: isOperational ? err.message : 'An unexpected server error occurred',
    ...(err.details ? { details: err.details } : {}),
  });
}
