import { Router } from 'express';
import { db, nextCode, getSetting, logAudit, createNotification } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';

export const billingRouter = Router();

// List invoices (role-scoped)
billingRouter.get('/invoices', requireAuth, (req, res) => {
  let sql = `
    SELECT i.*, rf.reference_number AS repair_ref,
      v.make, v.model, v.registration_or_serial,
      c.customer_code, c.first_name, c.last_name, c.company_name, c.email AS customer_email, c.phone AS customer_phone, c.address AS customer_address
    FROM invoices i
    JOIN repair_files rf ON rf.id = i.repair_file_id
    JOIN vehicles v ON v.id = rf.vehicle_id
    JOIN customers c ON c.id = i.customer_id
  `;
  const params = [];
  if (req.user.role === 'customer') {
    sql += ' WHERE i.customer_id = ?';
    params.push(req.user.customer_id);
  }
  sql += ' ORDER BY i.id DESC';

  const invoices = db.prepare(sql).all(...params);
  for (const inv of invoices) {
    inv.items = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ?').all(inv.id);
    inv.payments = db.prepare('SELECT * FROM payments WHERE invoice_id = ? ORDER BY id DESC').all(inv.id);
    inv.credit_notes = db.prepare('SELECT * FROM credit_notes WHERE invoice_id = ? ORDER BY id DESC').all(inv.id);
  }
  res.json({ invoices });
});

// Preview invoice calculation from repair file (accepted quote + actual parts used + recorded mechanic working time)
billingRouter.get('/repairs/:id/invoice-preview', requireAuth, requireRole('workshop_manager', 'mechanic'), (req, res) => {
  const repairId = Number(req.params.id);
  const repair = db.prepare(`
    SELECT rf.*, u.hourly_rate AS mechanic_hourly_rate
    FROM repair_files rf LEFT JOIN users u ON u.id = rf.assigned_mechanic_id
    WHERE rf.id = ?
  `).get(repairId);
  if (!repair) return res.status(404).json({ error: 'Repair file not found' });

  const acceptedQuote = db.prepare(`
    SELECT * FROM quotations WHERE repair_file_id = ? AND status = 'accepted' ORDER BY id DESC LIMIT 1
  `).get(repairId);

  const ops = db.prepare('SELECT SUM(working_time_hours) AS hours FROM repair_operations WHERE repair_file_id = ?').get(repairId);
  const recordedHours = Number(ops?.hours || 0);
  const laborRate = acceptedQuote?.labor_rate || repair.mechanic_hourly_rate || Number(getSetting('default_labor_rate', '95'));

  const partsUsed = db.prepare(`
    SELECT sm.quantity, ii.code, ii.description, ii.selling_price, ii.purchase_price
    FROM stock_movements sm
    JOIN inventory_items ii ON ii.id = sm.inventory_item_id
    WHERE sm.repair_file_id = ? AND sm.movement_type = 'outgoing'
  `).all(repairId);

  const items = [];
  if (recordedHours > 0) {
    items.push({
      item_type: 'labor',
      description: `Recorded Mechanic Labor (${recordedHours}h @ $${laborRate}/h)`,
      quantity: recordedHours,
      unit_price: laborRate,
      total_price: Number((recordedHours * laborRate).toFixed(2))
    });
  } else if (acceptedQuote && acceptedQuote.labor_hours > 0) {
    items.push({
      item_type: 'labor',
      description: `Quoted Labor (${acceptedQuote.labor_hours}h)`,
      quantity: acceptedQuote.labor_hours,
      unit_price: laborRate,
      total_price: Number((acceptedQuote.labor_hours * laborRate).toFixed(2))
    });
  }

  for (const p of partsUsed) {
    const unitPrice = p.selling_price > 0 ? p.selling_price : Number((p.purchase_price * 1.35).toFixed(2));
    items.push({
      item_type: 'part',
      description: `${p.code} - ${p.description}`,
      quantity: p.quantity,
      unit_price: unitPrice,
      total_price: Number((p.quantity * unitPrice).toFixed(2))
    });
  }

  // Include service charges from accepted quote
  if (acceptedQuote) {
    const qServices = db.prepare(`SELECT * FROM quotation_items WHERE quotation_id = ? AND item_type = 'service'`).all(acceptedQuote.id);
    for (const s of qServices) {
      items.push({
        item_type: 'service',
        description: s.description,
        quantity: s.quantity,
        unit_price: s.unit_price,
        total_price: s.total_price
      });
    }
  }

  const taxRate = acceptedQuote?.tax_rate ?? Number(getSetting('default_tax_rate', '18'));
  const discountAmount = acceptedQuote?.discount_amount ?? 0;
  res.json({
    acceptedQuote,
    recordedHours,
    laborRate,
    taxRate,
    discountAmount,
    items
  });
});

// Generate invoice for a repair file
billingRouter.post('/invoices', requireAuth, requireRole('workshop_manager'), (req, res) => {
  const { repair_file_id, items = [], discount_amount = 0, tax_rate = 18, due_date, notes = '' } = req.body;
  const repair = db.prepare('SELECT * FROM repair_files WHERE id = ?').get(Number(repair_file_id));
  if (!repair) return res.status(404).json({ error: 'Repair file not found' });
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Invoice must contain at least one line item' });
  }

  const acceptedQuote = db.prepare(`SELECT id FROM quotations WHERE repair_file_id = ? AND status = 'accepted' ORDER BY id DESC LIMIT 1`).get(repair.id);

  const subtotal = Number(items.reduce((acc, it) => acc + Number(it.quantity) * Number(it.unit_price), 0).toFixed(2));
  const taxable = Math.max(0, subtotal - Number(discount_amount));
  const taxAmount = Number((taxable * (Number(tax_rate) / 100)).toFixed(2));
  const totalAmount = Number((taxable + taxAmount).toFixed(2));

  const invoiceNumber = nextCode('INV-2026', 'invoices', 'invoice_number');
  const issueDate = new Date().toISOString().slice(0, 10);
  const due = due_date || new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  const r = db.prepare(`
    INSERT INTO invoices (
      invoice_number, repair_file_id, customer_id, quotation_id, issue_date, due_date,
      subtotal, discount_amount, tax_rate, tax_amount, total_amount, amount_paid, credit_note_total, balance_due, status, notes, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 'issued', ?, ?)
  `).run(
    invoiceNumber, repair.id, repair.customer_id, acceptedQuote ? acceptedQuote.id : null,
    issueDate, due, subtotal, Number(discount_amount), Number(tax_rate), taxAmount, totalAmount, totalAmount, notes, req.user.id
  );
  const invoiceId = r.lastInsertRowid;

  const stmt = db.prepare(`
    INSERT INTO invoice_items (invoice_id, item_type, description, quantity, unit_price, total_price)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const it of items) {
    stmt.run(invoiceId, it.item_type || 'service', it.description, Number(it.quantity), Number(it.unit_price), Number((Number(it.quantity) * Number(it.unit_price)).toFixed(2)));
  }

  logAudit({
    entityType: 'invoice',
    entityId: invoiceId,
    repairFileId: repair.id,
    action: 'INVOICE_ISSUED',
    summary: `Generated invoice ${invoiceNumber} for ${repair.reference_number} ($${totalAmount.toFixed(2)}).`,
    user: req.user
  });
  createNotification({
    customerId: repair.customer_id,
    targetRole: 'customer',
    repairFileId: repair.id,
    title: `Invoice Issued: ${invoiceNumber}`,
    message: `Invoice ${invoiceNumber} for $${totalAmount.toFixed(2)} (${repair.reference_number}) has been issued.`,
    type: 'info'
  });

  const invoice = db.prepare('SELECT * FROM invoices WHERE id = ?').get(invoiceId);
  invoice.items = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ?').all(invoiceId);
  res.status(201).json({ invoice });
});

function refreshInvoiceBalances(invoiceId) {
  const inv = db.prepare('SELECT * FROM invoices WHERE id = ?').get(invoiceId);
  const paidRow = db.prepare('SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE invoice_id = ?').get(invoiceId);
  const cnRow = db.prepare('SELECT COALESCE(SUM(amount), 0) AS total FROM credit_notes WHERE invoice_id = ?').get(invoiceId);
  const amountPaid = Number(paidRow.total.toFixed(2));
  const cnTotal = Number(cnRow.total.toFixed(2));
  const balanceDue = Math.max(0, Number((inv.total_amount - amountPaid - cnTotal).toFixed(2)));

  let status = 'issued';
  if (balanceDue <= 0.01) {
    status = cnTotal >= inv.total_amount ? 'credited' : 'paid';
  } else if (amountPaid > 0 || cnTotal > 0) {
    status = 'partially_paid';
  }

  db.prepare(`
    UPDATE invoices SET amount_paid = ?, credit_note_total = ?, balance_due = ?, status = ? WHERE id = ?
  `).run(amountPaid, cnTotal, balanceDue, status, invoiceId);
  return db.prepare('SELECT * FROM invoices WHERE id = ?').get(invoiceId);
}

// Record Payment
billingRouter.post('/invoices/:id/payments', requireAuth, requireRole('workshop_manager'), (req, res) => {
  const invoiceId = Number(req.params.id);
  const inv = db.prepare('SELECT * FROM invoices WHERE id = ?').get(invoiceId);
  if (!inv) return res.status(404).json({ error: 'Invoice not found' });

  const { amount, payment_method = 'bank_transfer', payment_date, reference = '', notes = '' } = req.body;
  const amt = Number(amount);
  if (!amt || amt <= 0) return res.status(400).json({ error: 'Payment amount must be positive' });

  const payNum = nextCode('PAY-2026', 'payments', 'payment_number');
  db.prepare(`
    INSERT INTO payments (payment_number, invoice_id, payment_date, amount, payment_method, reference, recorded_by, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(payNum, invoiceId, payment_date || new Date().toISOString().slice(0, 10), amt, payment_method, reference, req.user.id, notes);

  const updatedInvoice = refreshInvoiceBalances(invoiceId);
  logAudit({
    entityType: 'payment',
    entityId: invoiceId,
    repairFileId: inv.repair_file_id,
    action: 'PAYMENT_RECORDED',
    summary: `Recorded payment ${payNum} of $${amt.toFixed(2)} (${payment_method}) on ${inv.invoice_number}. Balance: $${updatedInvoice.balance_due.toFixed(2)}`,
    user: req.user
  });
  res.status(201).json({ invoice: updatedInvoice });
});

// Issue Credit Note
billingRouter.post('/invoices/:id/credit-notes', requireAuth, requireRole('workshop_manager'), (req, res) => {
  const invoiceId = Number(req.params.id);
  const inv = db.prepare('SELECT * FROM invoices WHERE id = ?').get(invoiceId);
  if (!inv) return res.status(404).json({ error: 'Invoice not found' });

  const { amount, reason } = req.body;
  const amt = Number(amount);
  if (!amt || amt <= 0 || !reason) {
    return res.status(400).json({ error: 'Positive amount and reason are required' });
  }

  const cnNum = nextCode('CN-2026', 'credit_notes', 'credit_note_number');
  db.prepare(`
    INSERT INTO credit_notes (credit_note_number, invoice_id, issue_date, amount, reason, issued_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(cnNum, invoiceId, new Date().toISOString().slice(0, 10), amt, reason.trim(), req.user.id);

  const updatedInvoice = refreshInvoiceBalances(invoiceId);
  logAudit({
    entityType: 'credit_note',
    entityId: invoiceId,
    repairFileId: inv.repair_file_id,
    action: 'CREDIT_NOTE_ISSUED',
    summary: `Issued credit note ${cnNum} of $${amt.toFixed(2)} on ${inv.invoice_number} (${reason}).`,
    user: req.user
  });
  res.status(201).json({ invoice: updatedInvoice });
});
