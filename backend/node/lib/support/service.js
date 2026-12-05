/**
 * Support ticket business logic.
 */
const store = require('../store');
const repo = require('./repository');
const { notifyNewTicket, supportInbox } = require('./mail');
const { isSupervisorRole } = require('../supervisor');

const STATUSES = new Set(['open', 'pending', 'resolved', 'closed']);
const PRIORITIES = new Set(['low', 'normal', 'high']);
const CATEGORIES = new Set([
  'general',
  'billing',
  'technical',
  'cloud',
  'account',
]);

function getContactInfo() {
  return {
    email: supportInbox(),
    location: 'SoMa District, San Francisco, CA 94107, United States',
    region: 'San Francisco Bay Area',
    country: 'USA',
    mapEmbedUrl:
      'https://www.openstreetmap.org/export/embed.html?bbox=-122.41%2C37.77%2C-122.39%2C37.79&layer=mapnik',
    mapLink: 'https://www.openstreetmap.org/#map=15/37.778/-122.40',
  };
}

function validateCreate(body = {}) {
  const email = String(body.email || '').trim().toLowerCase();
  const subject = String(body.subject || '').trim();
  const message = String(body.message || body.body || '').trim();
  const name = String(body.name || '').trim().slice(0, 120);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const err = new Error('Valid email is required');
    err.status = 400;
    err.code = 'validation';
    throw err;
  }
  if (!subject || subject.length < 3) {
    const err = new Error('Subject must be at least 3 characters');
    err.status = 400;
    err.code = 'validation';
    throw err;
  }
  if (!message || message.length < 5) {
    const err = new Error('Message must be at least 5 characters');
    err.status = 400;
    err.code = 'validation';
    throw err;
  }
  let category = String(body.category || 'general').toLowerCase();
  if (!CATEGORIES.has(category)) category = 'general';
  let priority = String(body.priority || 'normal').toLowerCase();
  if (!PRIORITIES.has(priority)) priority = 'normal';
  let source = String(body.source || 'web').toLowerCase();
  if (source !== 'console' && source !== 'web') source = 'web';
  return {
    email,
    name: name || null,
    subject: subject.slice(0, 200),
    message: message.slice(0, 10000),
    category,
    priority,
    source,
  };
}

async function createTicket({
  body,
  userId = null,
  tenantId = null,
  userEmail = null,
  userName = null,
} = {}) {
  const v = validateCreate({
    ...body,
    email: body.email || userEmail,
    name: body.name || userName,
  });
  const now = new Date().toISOString();
  const ticket = {
    id: store.newId('tkt'),
    tenant_id: tenantId || null,
    user_id: userId || null,
    email: v.email,
    name: v.name,
    subject: v.subject,
    category: v.category,
    priority: v.priority,
    status: 'open',
    source: v.source,
    created_at: now,
    updated_at: now,
  };
  await repo.insertTicket(ticket);
  const msg = {
    id: store.newId('tmsg'),
    ticket_id: ticket.id,
    author_type: 'customer',
    author_user_id: userId || null,
    author_name: v.name || v.email,
    body: v.message,
    created_at: now,
  };
  await repo.insertMessage(msg);
  await notifyNewTicket(ticket, v.message).catch(() => {});
  const messages = await repo.listMessages(ticket.id);
  return { ticket, messages };
}

async function getTicketDetail(id) {
  const ticket = await repo.getTicket(id);
  if (!ticket) {
    const err = new Error('Ticket not found');
    err.status = 404;
    err.code = 'not_found';
    throw err;
  }
  const messages = await repo.listMessages(id);
  return { ticket, messages };
}

function canAccessTicket(ticket, user) {
  if (!user) return false;
  if (isSupervisorRole(user.role)) return true;
  if (ticket.user_id && ticket.user_id === user.sub) return true;
  if (
    user.email &&
    String(ticket.email || '').toLowerCase() ===
      String(user.email).toLowerCase()
  ) {
    return true;
  }
  return false;
}

async function listMine(user) {
  return repo.listByUser({
    userId: user.sub,
    email: user.email,
  });
}

async function listAll(query = {}) {
  const status = query.status ? String(query.status).toLowerCase() : null;
  if (status && !STATUSES.has(status)) {
    const err = new Error('Invalid status filter');
    err.status = 400;
    err.code = 'validation';
    throw err;
  }
  return repo.listAll({ status: status || undefined });
}

async function addMessage({ ticketId, body, user, asStaff = false } = {}) {
  const text = String(body?.message || body?.body || '').trim();
  if (!text || text.length < 1) {
    const err = new Error('Message body required');
    err.status = 400;
    err.code = 'validation';
    throw err;
  }
  const ticket = await repo.getTicket(ticketId);
  if (!ticket) {
    const err = new Error('Ticket not found');
    err.status = 404;
    err.code = 'not_found';
    throw err;
  }
  if (!canAccessTicket(ticket, user)) {
    const err = new Error('Forbidden');
    err.status = 403;
    err.code = 'forbidden';
    throw err;
  }
  const staff = asStaff || isSupervisorRole(user.role);
  const now = new Date().toISOString();
  const msg = {
    id: store.newId('tmsg'),
    ticket_id: ticketId,
    author_type: staff ? 'staff' : 'customer',
    author_user_id: user.sub || null,
    author_name: user.email || (staff ? 'Support' : ticket.name),
    body: text.slice(0, 10000),
    created_at: now,
  };
  await repo.insertMessage(msg);
  const patch = {};
  if (staff && ticket.status === 'open') {
    patch.status = 'pending';
  } else if (
    !staff &&
    (ticket.status === 'resolved' || ticket.status === 'pending')
  ) {
    patch.status = 'open';
  }
  if (Object.keys(patch).length) {
    await repo.updateTicket(ticketId, patch);
  } else {
    await repo.updateTicket(ticketId, {});
  }
  return getTicketDetail(ticketId);
}

async function patchTicket({ ticketId, body, user } = {}) {
  if (!isSupervisorRole(user?.role)) {
    const err = new Error('Supervisor access required');
    err.status = 403;
    err.code = 'forbidden';
    throw err;
  }
  const ticket = await repo.getTicket(ticketId);
  if (!ticket) {
    const err = new Error('Ticket not found');
    err.status = 404;
    err.code = 'not_found';
    throw err;
  }
  const patch = {};
  if (body.status != null) {
    const s = String(body.status).toLowerCase();
    if (!STATUSES.has(s)) {
      const err = new Error('Invalid status');
      err.status = 400;
      err.code = 'validation';
      throw err;
    }
    patch.status = s;
  }
  if (body.priority != null) {
    const p = String(body.priority).toLowerCase();
    if (!PRIORITIES.has(p)) {
      const err = new Error('Invalid priority');
      err.status = 400;
      err.code = 'validation';
      throw err;
    }
    patch.priority = p;
  }
  if (!Object.keys(patch).length) {
    return getTicketDetail(ticketId);
  }
  await repo.updateTicket(ticketId, patch);
  return getTicketDetail(ticketId);
}

module.exports = {
  getContactInfo,
  createTicket,
  getTicketDetail,
  canAccessTicket,
  listMine,
  listAll,
  addMessage,
  patchTicket,
  STATUSES,
  PRIORITIES,
  CATEGORIES,
};
