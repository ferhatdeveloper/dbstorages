/**
 * Support tickets persistence — Postgres meta DB or in-memory store.
 */
const { isMetaReady, getMetaPool } = require('../db');
const store = require('../store');

if (!store.supportTickets) store.supportTickets = [];
if (!store.supportMessages) store.supportMessages = [];

function memTickets() {
  return store.supportTickets;
}
function memMessages() {
  return store.supportMessages;
}

async function insertTicket(row) {
  if (isMetaReady()) {
    await getMetaPool().query(
      `INSERT INTO support_tickets
        (id, tenant_id, user_id, email, name, subject, category, priority, status, source, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        row.id,
        row.tenant_id || null,
        row.user_id || null,
        row.email,
        row.name || null,
        row.subject,
        row.category,
        row.priority,
        row.status,
        row.source,
        row.created_at,
        row.updated_at,
      ]
    );
    return row;
  }
  memTickets().unshift({ ...row });
  return row;
}

async function insertMessage(row) {
  if (isMetaReady()) {
    await getMetaPool().query(
      `INSERT INTO support_ticket_messages
        (id, ticket_id, author_type, author_user_id, author_name, body, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        row.id,
        row.ticket_id,
        row.author_type,
        row.author_user_id || null,
        row.author_name || null,
        row.body,
        row.created_at,
      ]
    );
    return row;
  }
  memMessages().push({ ...row });
  return row;
}

async function updateTicket(id, patch) {
  if (isMetaReady()) {
    const cur = await getTicket(id);
    if (!cur) return null;
    const next = {
      ...cur,
      ...patch,
      updated_at: new Date().toISOString(),
    };
    await getMetaPool().query(
      `UPDATE support_tickets
       SET status = $2, priority = $3, updated_at = $4
       WHERE id = $1`,
      [id, next.status, next.priority, next.updated_at]
    );
    return getTicket(id);
  }
  const list = memTickets();
  const idx = list.findIndex((t) => t.id === id);
  if (idx < 0) return null;
  list[idx] = {
    ...list[idx],
    ...patch,
    updated_at: new Date().toISOString(),
  };
  return { ...list[idx] };
}

async function getTicket(id) {
  if (isMetaReady()) {
    const { rows } = await getMetaPool().query(
      `SELECT * FROM support_tickets WHERE id = $1 LIMIT 1`,
      [id]
    );
    return rows[0] || null;
  }
  return memTickets().find((t) => t.id === id) || null;
}

async function listMessages(ticketId) {
  if (isMetaReady()) {
    const { rows } = await getMetaPool().query(
      `SELECT * FROM support_ticket_messages
       WHERE ticket_id = $1
       ORDER BY created_at ASC`,
      [ticketId]
    );
    return rows;
  }
  return memMessages()
    .filter((m) => m.ticket_id === ticketId)
    .slice()
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
}

async function listByUser({ userId, email } = {}) {
  if (isMetaReady()) {
    const { rows } = await getMetaPool().query(
      `SELECT * FROM support_tickets
       WHERE ($1::text IS NOT NULL AND user_id = $1)
          OR ($2::text IS NOT NULL AND lower(email) = lower($2))
       ORDER BY updated_at DESC
       LIMIT 200`,
      [userId || null, email || null]
    );
    return rows;
  }
  return memTickets()
    .filter(
      (t) =>
        (userId && t.user_id === userId) ||
        (email &&
          String(t.email || '').toLowerCase() === String(email).toLowerCase())
    )
    .slice(0, 200);
}

async function listAll({ status } = {}) {
  if (isMetaReady()) {
    if (status) {
      const { rows } = await getMetaPool().query(
        `SELECT * FROM support_tickets WHERE status = $1 ORDER BY updated_at DESC LIMIT 500`,
        [status]
      );
      return rows;
    }
    const { rows } = await getMetaPool().query(
      `SELECT * FROM support_tickets ORDER BY updated_at DESC LIMIT 500`
    );
    return rows;
  }
  let list = memTickets().slice();
  if (status) list = list.filter((t) => t.status === status);
  return list.slice(0, 500);
}

module.exports = {
  insertTicket,
  insertMessage,
  updateTicket,
  getTicket,
  listMessages,
  listByUser,
  listAll,
};
