/**
 * Global error handling middleware for Express.
 */
export function errorHandler(err, req, res, _next) {
  console.error('🔥 Error:', err.message);
  if (err.stack) console.error(err.stack);

  if (err.status) {
    return res.status(err.status).json({
      error: err.message,
      ...(err.details && { details: err.details }),
    });
  }

  // Validation errors
  if (err.name === 'ValidationError') {
    return res.status(400).json({ error: err.message });
  }

  // Database errors
  if (err.code && err.code.startsWith('2')) {
    return res.status(500).json({ error: 'Database error. Please try again.' });
  }

  // Default 500
  res.status(500).json({
    error: err.message || 'Internal server error',
    details: err.message,
  });
}

/**
 * Create an HTTP error with status code.
 */
export function createError(status, message, details) {
  const err = new Error(message);
  err.status = status;
  if (details) err.details = details;
  return err;
}

/**
 * Async route handler wrapper to catch promise rejections.
 */
export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
