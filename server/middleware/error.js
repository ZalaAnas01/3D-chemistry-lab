const { isProduction, sanitizeErrorMessage } = require('../config/env');

const errorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  const rawMessage = sanitizeErrorMessage(err.message || 'Internal Server Error');
  console.error(`[Error] ${req.method} ${req.originalUrl} -> ${isProduction() ? rawMessage : (err.stack || rawMessage)}`);

  // Malformed JSON request body
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      message: 'Invalid JSON payload in request body.'
    });
  }

  // Multer file upload errors
  if (err.name === 'MulterError') {
    const isTooLarge = err.code === 'LIMIT_FILE_SIZE';
    return res.status(isTooLarge ? 413 : 400).json({
      success: false,
      message: isTooLarge
        ? 'Uploaded file exceeds the 4 MB serverless limit.'
        : `Upload error: ${rawMessage}`
    });
  }

  // Mongoose bad ObjectId
  if (err.name === 'CastError') {
    return res.status(404).json({
      success: false,
      message: `Resource not found with id: ${err.value}`
    });
  }

  // Mongoose duplicate key
  if (err.code === 11000) {
    const field = err.keyValue ? Object.keys(err.keyValue)[0] : 'field';
    return res.status(400).json({
      success: false,
      message: `A record with this ${field} already exists.`
    });
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const message = Object.values(err.errors || {}).map(val => val.message).join(', ');
    return res.status(400).json({
      success: false,
      message: message || 'Validation failed.'
    });
  }

  // MongoDB network/selection timeouts
  if (err.name === 'MongooseServerSelectionError' || err.name === 'MongoNetworkError') {
    return res.status(503).json({
      success: false,
      message: 'Database service temporarily unavailable. Please try again.'
    });
  }

  const statusCode = err.statusCode || err.status || 500;
  const safeMessage =
    statusCode >= 500 && isProduction() && !err.expose
      ? 'Internal Server Error'
      : rawMessage || 'Internal Server Error';

  return res.status(statusCode).json({
    success: false,
    message: safeMessage
  });
};

module.exports = errorHandler;
