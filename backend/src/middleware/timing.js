// backend/src/middleware/timing.js
// Adds X-Response-Time to every response so clients and support can see
// whether a slow flow was backend-bound. The header must be set before headers
// are flushed: compression and some handlers write them before res.end.
function timing(req, res, next) {
  const start = process.hrtime.bigint();
  const elapsed = () => `${(Number(process.hrtime.bigint() - start) / 1e6).toFixed(1)}ms`;

  const originalWriteHead = res.writeHead;
  res.writeHead = function writeHead(...args) {
    if (!res.getHeader('X-Response-Time')) res.setHeader('X-Response-Time', elapsed());
    return originalWriteHead.apply(this, args);
  };

  const originalEnd = res.end;
  res.end = function end(...args) {
    if (!res.headersSent && !res.getHeader('X-Response-Time')) {
      res.setHeader('X-Response-Time', elapsed());
    }
    return originalEnd.apply(this, args);
  };

  next();
}

module.exports = timing;
