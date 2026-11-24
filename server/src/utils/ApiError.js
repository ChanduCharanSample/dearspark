/**
 * ApiError — the single error primitive of the DearSpark API.
 * Controllers throw it, the error middleware translates it into a response
 * shaped like: { success:false, error:{ message, code, details? } }
 */
export class ApiError extends Error {
  /**
   * @param {number} statusCode HTTP status code
   * @param {string} message Human safe message
   * @param {string} [code] Machine readable code (e.g. "INVALID_CREDENTIALS")
   * @param {object} [details] Optional field level details (never sensitive)
   */
  constructor(statusCode, message, code = 'ERROR', details = undefined) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace?.(this, this.constructor);
  }

  static badRequest(message = 'Something went wrong with that request.', code = 'BAD_REQUEST', details) {
    return new ApiError(400, message, code, details);
  }
  static unauthorized(message = 'Please sign in to continue.', code = 'UNAUTHORIZED') {
    return new ApiError(401, message, code);
  }
  static forbidden(message = 'You do not have permission to do that.', code = 'FORBIDDEN') {
    return new ApiError(403, message, code);
  }
  static notFound(message = 'We could not find what you were looking for.', code = 'NOT_FOUND') {
    return new ApiError(404, message, code);
  }
  static conflict(message = 'That already exists.', code = 'CONFLICT') {
    return new ApiError(409, message, code);
  }
  static validation(message = 'Please check the highlighted fields.', details, code = 'VALIDATION_ERROR') {
    const err = new ApiError(422, message, code, details);
    return err;
  }
  static tooMany(message = 'Too many attempts. Please wait a moment and try again.', code = 'RATE_LIMITED') {
    return new ApiError(429, message, code);
  }
}

export default ApiError;
