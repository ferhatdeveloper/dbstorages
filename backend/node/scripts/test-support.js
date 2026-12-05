/**
 * Support tickets unit tests (in-memory store).
 */
const path = require('path');
const root = path.join(__dirname, '..');

let failed = 0;
function assert(cond, msg) {
  if (!cond) {
    failed += 1;
    console.error('FAIL:', msg);
  } else {
    console.log('ok:', msg);
  }
}

async function main() {
  const store = require(path.join(root, 'lib/store'));
  store.supportTickets = [];
  store.supportMessages = [];

  const Support = require(path.join(root, 'lib/support'));
  const contact = Support.getContactInfo();
  assert(contact.email.includes('support@'), 'contact email');
  assert(/San Francisco/i.test(contact.location), 'SF location');
  assert(/94107/.test(contact.location), 'SoMa ZIP');
  assert(contact.mapEmbedUrl.includes('openstreetmap'), 'map embed');

  let threw = false;
  try {
    await Support.createTicket({ body: { email: 'bad', subject: 'x', message: 'hi' } });
  } catch (e) {
    threw = e.code === 'validation';
  }
  assert(threw, 'invalid email rejected');

  const created = await Support.createTicket({
    body: {
      email: 'user@example.com',
      name: 'Ada',
      subject: 'Cannot provision',
      message: 'EC2 create fails with timeout',
      category: 'cloud',
      priority: 'high',
      source: 'web',
    },
  });
  assert(created.ticket?.id?.startsWith('tkt_'), 'ticket id');
  assert(created.ticket.status === 'open', 'status open');
  assert(created.messages.length === 1, 'first message');
  assert(created.ticket.priority === 'high', 'priority high');

  const mine = await Support.listMine({
    sub: null,
    email: 'user@example.com',
    role: 'member',
  });
  assert(mine.some((t) => t.id === created.ticket.id), 'listMine by email');

  const staffUser = {
    sub: 'usr_sup',
    email: 'support@dbstorages.com',
    role: 'supervisor',
  };
  const replied = await Support.addMessage({
    ticketId: created.ticket.id,
    body: { message: 'We are looking into it.' },
    user: staffUser,
    asStaff: true,
  });
  assert(replied.messages.length === 2, 'staff reply added');
  assert(replied.ticket.status === 'pending', 'open→pending after staff');
  assert(
    replied.messages[1].author_type === 'staff',
    'author_type staff'
  );

  const patched = await Support.patchTicket({
    ticketId: created.ticket.id,
    body: { status: 'resolved', priority: 'normal' },
    user: staffUser,
  });
  assert(patched.ticket.status === 'resolved', 'status resolved');
  assert(patched.ticket.priority === 'normal', 'priority updated');

  const all = await Support.listAll({ status: 'resolved' });
  assert(all.some((t) => t.id === created.ticket.id), 'listAll filter');

  const customer = {
    sub: 'usr_other',
    email: 'other@example.com',
    role: 'member',
  };
  assert(
    Support.canAccessTicket(created.ticket, customer) === false,
    'other user denied'
  );
  assert(
    Support.canAccessTicket(created.ticket, {
      sub: 'x',
      email: 'user@example.com',
      role: 'member',
    }) === true,
    'owner email allowed'
  );

  if (failed) {
    console.error(`\ntest-support: ${failed} failure(s)`);
    process.exit(1);
  }
  console.log('\ntest-support: OK');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
