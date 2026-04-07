/**
 * lib/handler.js
 * Adapts express-style controllers (req, res, next) into Next.js API handlers.
 *
 * FIXES:
 *   BUG 1: withCompany did not catch exceptions thrown inside handler body —
 *           if handler throws after withAuth passes, error was unhandled and
 *           caused a Node.js UnhandledPromiseRejection (Vercel → 500 with no JSON)
 *   BUG 2: console.error only in development — always log server errors in production
 *           so Vercel logs capture them (omit stack trace in prod for security)
 *   BUG 3: handleError — AI errors with statusCode 503 were returned as 500
 *           because statusCode wasn't being preserved correctly
 */
const connectDB = require('./db');
const jwt       = require('jsonwebtoken');
const { User }  = require('../models');

/* ── Error handler ───────────────────────────────────────── */
function handleError(err, res) {
  let status  = err.statusCode || err.status || 500;
  let message = err.message    || 'Lỗi server nội bộ';

  if (err.name === 'ValidationError') {
    status  = 400;
    message = Object.values(err.errors).map(e => e.message).join(', ');
  }
  if (err.code === 11000) {
    status  = 400;
    message = `${Object.keys(err.keyValue || {})[0]} đã tồn tại.`;
  }
  if (err.name === 'CastError') { status = 400; message = 'ID không hợp lệ.'; }

  // Always log server errors — Vercel captures stdout/stderr
  if (status >= 500) {
    console.error(`[handler] ${status} ${message}`, process.env.NODE_ENV !== 'production' ? err.stack : '');
  }

  if (!res.headersSent) {
    res.status(status).json({ success: false, message });
  }
}

/* ── next() shim ─────────────────────────────────────────── */
function makeNext(res) {
  return (err) => { if (err) handleError(err, res); };
}

/* ── Wrappers ─────────────────────────────────────────────── */

/** Connect DB only */
function withDB(handler) {
  return async (req, res) => {
    try {
      await connectDB();
      await handler(req, res, makeNext(res));
    } catch (err) {
      handleError(err, res);
    }
  };
}

/** Connect DB + verify JWT */
function withAuth(handler) {
  return withDB(async (req, res, next) => {
    const auth = req.headers.authorization;
    if (!auth?.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Chưa xác thực. Vui lòng đăng nhập.' });
    }
    try {
      const decoded = jwt.verify(auth.split(' ')[1], process.env.JWT_SECRET);
      const user    = await User.findById(decoded.userId).populate(
        'company_id', 'name industry logo color bhi_score bhi_weights'
      );
      if (!user || !user.is_active) {
        return res.status(401).json({ success: false, message: 'Tài khoản không tồn tại hoặc đã bị khóa.' });
      }
      req.user      = user;
      req.companyId = user.company_id?._id;
      await handler(req, res, next);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        return res.status(401).json({ success: false, message: 'Token hết hạn. Vui lòng đăng nhập lại.', code: err.name });
      }
      if (err.name === 'JsonWebTokenError') {
        return res.status(401).json({ success: false, message: 'Token không hợp lệ.', code: err.name });
      }
      handleError(err, res);
    }
  });
}

/** Connect DB + JWT + require company */
function withCompany(handler) {
  return withAuth(async (req, res, next) => {
    if (!req.companyId) {
      return res.status(400).json({ success: false, message: 'Tài khoản chưa được gán vào công ty.' });
    }
    // BUG FIX: wrap handler in try/catch so exceptions thrown inside the route
    // controller are caught here and converted to clean JSON — not dropped silently.
    try {
      await handler(req, res, next);
    } catch (err) {
      handleError(err, res);
    }
  });
}

/** Role guard — returns false and sends 403 if not allowed */
function authorize(req, res, ...roles) {
  if (!roles.includes(req.user.role)) {
    res.status(403).json({
      success: false,
      message: `Vai trò "${req.user.role}" không có quyền thực hiện thao tác này.`,
    });
    return false;
  }
  return true;
}

module.exports = { withDB, withAuth, withCompany, authorize, handleError, makeNext };
