import AppError from '../utils/appError.js';

/**
 * Middleware validasi payload request berbasis fungsi validator.
 * Validator mengembalikan array `{ field, message }`; jika tidak kosong akan melempar 422.
 * @param {(req: import('express').Request) => Array<{ field: string, message: string }>} validatorFn
 */
export function validateRequest(validatorFn) {
  return (req, _res, next) => {
    const errors = validatorFn(req);
    if (Array.isArray(errors) && errors.length > 0) {
      return next(
        new AppError(
          422,
          errors[0].message || 'Validasi data gagal.',
          'VALIDATION_ERROR',
          errors,
        ),
      );
    }
    return next();
  };
}

export function isValidEmail(value) {
  if (typeof value !== 'string') return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export default validateRequest;

