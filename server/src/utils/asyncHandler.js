/**
 * Wraps async Express route handlers so rejected promises reach error middleware.
 */
export function asyncHandler(fn) {
  return function wrappedHandler(req, res, next) {
    return Promise.resolve(fn(req, res, next)).catch(next);
  };
}
