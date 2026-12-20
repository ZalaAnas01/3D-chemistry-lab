const isProduction = () => process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);

let warnedDevSecret = false;

const getJwtSecret = () => {
  const configured = process.env.JWT_SECRET && process.env.JWT_SECRET.trim();
  if (configured) {
    return configured;
  }

  if (isProduction()) {
    const err = new Error('Server configuration error: JWT_SECRET environment variable is not set.');
    err.statusCode = 500;
    err.expose = false;
    throw err;
  }

  if (!warnedDevSecret) {
    warnedDevSecret = true;
    console.warn('[Security Warning] JWT_SECRET is not set. Using development-only fallback secret.');
  }
  return 'supersecretchemkey_development_change_in_production';
};

const isSafeUrl = (value) => {
  if (!value) return true;
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/assets/')) {
    return !trimmed.includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch (_) {
    return false;
  }
};

const parsePagination = (query = {}, { defaultLimit = 100, maxLimit = 200 } = {}) => {
  const rawPage = Number.parseInt(query.page, 10);
  const rawLimit = Number.parseInt(query.limit, 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, maxLimit) : defaultLimit;
  const skip = (page - 1) * limit;
  return { page, limit, skip };
};

const sanitizeErrorMessage = (msg) => {
  if (typeof msg !== 'string') return '';
  return msg.replace(/mongodb(?:\+srv)?:\/\/[^\s'"]+/gi, '[redacted-db-uri]');
};

module.exports = {
  isProduction,
  getJwtSecret,
  isSafeUrl,
  parsePagination,
  sanitizeErrorMessage
};
