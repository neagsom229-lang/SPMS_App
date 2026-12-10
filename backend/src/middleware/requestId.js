// backend/src/middleware/requestId.js
// Correlation ID for every HTTP request. A caller-supplied X-Request-Id is
// trusted as-is (bounded to a safe length); otherwise a UUID is generated.
// The value is returned on the response and attached to req.id so logs and
// error envelopes can reference the same request.
const { randomUUID } = require('crypto');

const HEADER = 'x-request-id';
const MAX_LENGTH = 128;

function normalize(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_LENGTH) return null;
  // Header values must stay header-safe (no control characters or newlines).
  if (/[\r\n\u0000-\u001f\u007f]/.test(trimmed)) return null;
  return trimmed;
}

function requestId(req, res, next) {
  req.id = normalize(req.get(HEADER)) || randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
}

module.exports = requestId;
module.exports.HEADER = HEADER;
