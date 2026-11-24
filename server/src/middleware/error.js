import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';

/** 404 for unmatched API routes. */
export const notFound = (req, _res, next) => {
  next(ApiError.notFound(`No API route matches ${req.method} ${req.originalUrl}`, 'ROUTE_NOT_FOUND'));
};

/**
 * Central error translator.
 * Guarantees the client only ever sees safe, human messages — stack traces,
 * Mongo errors and driver internals stay in the server log.
 */
// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, _next) => {
  let error = err;

  // Mongoose validation → field details
  if (err.name === 'ValidationError' && err.errors) {
    const details = {};
    Object.keys(err.errors).forEach((key) => {
      details[key] = err.errors[key].message;
    });
    error = ApiError.validation('Please check the highlighted fields.', details);
  }

  // Bad ObjectId
  if (err.name === 'CastError') {
    error = ApiError.notFound('That item could not be found.', 'INVALID_ID');
  }

  // Duplicate key (unique index)
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    error = ApiError.conflict(
      field === 'email' ? 'An account with that email already exists.' : 'That value is already taken.',
      'DUPLICATE_KEY',
    );
  }

  // Malformed JSON
  if (err.type === 'entity.parse.failed') {
    error = ApiError.badRequest('The request body was not valid JSON.', 'MALFORMED_JSON');
  }

  if (!(error instanceof ApiError)) {
    logger.error(`Unhandled error on ${req.method} ${req.originalUrl}`, {
      message: err.message,
      stack: env.isProduction ? undefined : err.stack,
    });
    error = ApiError.badRequest('Something went wrong on our side. Please try again.', 'INTERNAL_ERROR');
    error.statusCode = 500;
  }

  const payload = {
    success: false,
    error: {
      message: error.message,
      code: error.code || 'ERROR',
    },
  };
  if (error.details) payload.error.details = error.details;
  if (!env.isProduction && error.stack) payload.error.stack = error.stack;

  res.status(error.statusCode || 500).json(payload);
};

export default errorHandler;
