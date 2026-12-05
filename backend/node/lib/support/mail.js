/**
 * Support inbox notifications via nodemailer (optional SMTP).
 */
const nodemailer = require('nodemailer');

const DEFAULT_INBOX = 'support@dbstorages.com';

function supportInbox() {
  return (
    process.env.SUPPORT_INBOX ||
    process.env.SUPPORT_EMAIL ||
    DEFAULT_INBOX
  ).trim();
}

function supportFrom() {
  return (
    process.env.SUPPORT_FROM ||
    process.env.SMTP_FROM ||
    `dbstorages <${supportInbox()}>`
  ).trim();
}

function smtpConfig() {
  const host =
    process.env.SUPPORT_SMTP_HOST || process.env.SMTP_HOST || '';
  if (!host) return null;
  const port = Number(
    process.env.SUPPORT_SMTP_PORT || process.env.SMTP_PORT || 587
  );
  const user =
    process.env.SUPPORT_SMTP_USER || process.env.SMTP_USER || '';
  const pass =
    process.env.SUPPORT_SMTP_PASS || process.env.SMTP_PASS || '';
  const secure =
    String(process.env.SUPPORT_SMTP_SECURE || process.env.SMTP_SECURE || '') ===
      '1' || port === 465;
  return {
    host,
    port,
    secure,
    auth: user ? { user, pass } : undefined,
  };
}

/**
 * Notify inbox about a new ticket. No-op (logs) when SMTP unset.
 */
async function notifyNewTicket(ticket, firstMessage) {
  const to = supportInbox();
  const subject = `[Ticket ${ticket.id}] ${ticket.subject}`;
  const text = [
    `New support ticket`,
    ``,
    `ID: ${ticket.id}`,
    `From: ${ticket.name || '—'} <${ticket.email}>`,
    `Category: ${ticket.category}`,
    `Priority: ${ticket.priority}`,
    `Source: ${ticket.source}`,
    ``,
    firstMessage || '(no body)',
  ].join('\n');

  const cfg = smtpConfig();
  if (!cfg) {
    console.info('[support/mail] SMTP unset — ticket notify skipped:', subject);
    return { sent: false, reason: 'smtp_unset' };
  }
  try {
    const transport = nodemailer.createTransport(cfg);
    await transport.sendMail({
      from: supportFrom(),
      to,
      replyTo: ticket.email,
      subject,
      text,
    });
    return { sent: true };
  } catch (err) {
    console.warn('[support/mail] send failed:', err.message);
    return { sent: false, reason: err.message };
  }
}

module.exports = {
  supportInbox,
  supportFrom,
  notifyNewTicket,
  DEFAULT_INBOX,
};
