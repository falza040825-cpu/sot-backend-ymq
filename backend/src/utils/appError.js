export class AppError extends Error {
  /**
   * @param {number} [statusCode=500]
   * @param {string} [message='Terjadi kesalahan pada server.']
   * @param {string} [errorCode='INTERNAL_ERROR']
   * @param {Array<{ field?: string, message: string }> | null} [errors=null]
   */
  constructor(
    statusCode = 500,
    message = 'Terjadi kesalahan pada server.',
    errorCode = 'INTERNAL_ERROR',
    errors = null,
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.errors = errors;
    this.isOperational = true;

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}

export default AppError;

