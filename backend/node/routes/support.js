const express = require('express');
const { authMiddleware, optionalAuth } = require('../lib/auth');
const { requireSupervisor, isSupervisorRole } = require('../lib/supervisor');
const Support = require('../lib/support');

const router = express.Router();

/** Simple in-memory create throttle: 8 / IP / 10 min */
const createHits = new Map();
function throttleCreate(req, res, next) {
  const ip = String(
    req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'local'
  )
    .split(',')[0]
    .trim();
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  let entry = createHits.get(ip);
  if (!entry || now - entry.start > windowMs) {
    entry = { start: now, count: 0 };
  }
  entry.count += 1;
  createHits.set(ip, entry);
  if (entry.count > 8) {
    return res.status(429).json({
      success: false,
      error: { code: 'rate_limited', message: 'Too many tickets; try later' },
    });
  }
  next();
}

function sendErr(res, err) {
  const status = err.status || 500;
  res.status(status).json({
    success: false,
    error: {
      code: err.code || 'server',
      message: err.message || 'Server error',
    },
  });
}

router.get('/contact', (_req, res) => {
  res.json({ success: true, data: Support.getContactInfo() });
});

router.post('/', optionalAuth, throttleCreate, async (req, res) => {
  try {
    const source =
      req.body?.source ||
      (req.user ? 'console' : 'web');
    const data = await Support.createTicket({
      body: { ...req.body, source },
      userId: req.user?.sub || null,
      tenantId: req.user?.tenantId || null,
      userEmail: req.user?.email || null,
      userName: req.body?.name || null,
    });
    res.status(201).json({ success: true, data });
  } catch (err) {
    sendErr(res, err);
  }
});

router.get('/mine', authMiddleware, async (req, res) => {
  try {
    const data = await Support.listMine(req.user);
    res.json({ success: true, data });
  } catch (err) {
    sendErr(res, err);
  }
});

router.get('/', authMiddleware, requireSupervisor, async (req, res) => {
  try {
    const data = await Support.listAll(req.query);
    res.json({ success: true, data });
  } catch (err) {
    sendErr(res, err);
  }
});

router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const detail = await Support.getTicketDetail(req.params.id);
    if (!Support.canAccessTicket(detail.ticket, req.user)) {
      return res.status(403).json({
        success: false,
        error: { code: 'forbidden', message: 'Forbidden' },
      });
    }
    res.json({ success: true, data: detail });
  } catch (err) {
    sendErr(res, err);
  }
});

router.post('/:id/messages', authMiddleware, async (req, res) => {
  try {
    const data = await Support.addMessage({
      ticketId: req.params.id,
      body: req.body,
      user: req.user,
      asStaff: isSupervisorRole(req.user.role),
    });
    res.status(201).json({ success: true, data });
  } catch (err) {
    sendErr(res, err);
  }
});

router.patch('/:id', authMiddleware, requireSupervisor, async (req, res) => {
  try {
    const data = await Support.patchTicket({
      ticketId: req.params.id,
      body: req.body,
      user: req.user,
    });
    res.json({ success: true, data });
  } catch (err) {
    sendErr(res, err);
  }
});

module.exports = { router };
