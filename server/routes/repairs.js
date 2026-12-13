import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import { db, uploadsDir, nextCode, getSetting, logAudit, createNotification } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}-${safeName}`);
  }
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

export const repairsRouter = Router();

// List repair files with role-based scoping
repairsRouter.get('/repairs', requireAuth, (req, res) => {
  const { status, mechanic_id, customer_id, q = '' } = req.query;
  const term = `%${q.trim()}%`;
  let sql = `
    SELECT rf.*,
      v.registration_or_serial, v.make, v.model, v.category AS vehicle_category, v.usage_unit,
      c.customer_code, c.first_name, c.last_name, c.company_name, c.phone AS customer_phone,
      u.full_name AS mechanic_name,
      b.name AS bay_name,
      (SELECT q2.status FROM quotations q2 WHERE q2.repair_file_id = rf.id ORDER BY q2.id DESC LIMIT 1) AS latest_quote_status,
      (SELECT q2.total_amount FROM quotations q2 WHERE q2.repair_file_id = rf.id ORDER BY q2.id DESC LIMIT 1) AS latest_quote_amount,
      (SELECT COUNT(*) FROM final_inspections fi WHERE fi.repair_file_id = rf.id AND fi.overall_result = 'passed') AS passed_inspections_count,
      (SELECT COALESCE(SUM(ro.working_time_hours), 0) FROM repair_operations ro WHERE ro.repair_file_id = rf.id) AS total_hours_logged
    FROM repair_files rf
    JOIN vehicles v ON v.id = rf.vehicle_id
    JOIN customers c ON c.id = rf.customer_id
    LEFT JOIN users u ON u.id = rf.assigned_mechanic_id
    LEFT JOIN bays_equipment b ON b.id = rf.bay_id
    WHERE (rf.reference_number LIKE ? OR v.registration_or_serial LIKE ? OR v.make LIKE ? OR v.model LIKE ? OR c.last_name LIKE ? OR c.company_name LIKE ?)
  `;
  const params = [term, term, term, term, term, term];

  if (req.user.role === 'customer') {
    sql += ' AND rf.customer_id = ?';
    params.push(req.user.customer_id);
  } else if (req.user.role === 'mechanic' && mechanic_id === 'mine') {
    sql += ' AND rf.assigned_mechanic_id = ?';
    params.push(req.user.id);
  } else if (mechanic_id) {
    sql += ' AND rf.assigned_mechanic_id = ?';
    params.push(Number(mechanic_id));
  }
  if (customer_id && req.user.role !== 'customer') {
    sql += ' AND rf.customer_id = ?';
    params.push(Number(customer_id));
  }
  if (status) {
    sql += ' AND rf.status = ?';
    params.push(status);
  }
  sql += ' ORDER BY rf.id DESC';
  const repairs = db.prepare(sql).all(...params);
  res.json({ repairs });
});

// Get full repair file detail
repairsRouter.get('/repairs/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const repair = db.prepare(`
    SELECT rf.*,
      v.registration_or_serial, v.make, v.model, v.year, v.category AS vehicle_category, v.usage_value, v.usage_unit, v.fuel_type, v.technical_specs,
      c.customer_code, c.first_name, c.last_name, c.company_name, c.address AS customer_address, c.phone AS customer_phone, c.email AS customer_email,
      u.full_name AS mechanic_name, u.specialty AS mechanic_specialty, u.hourly_rate AS mechanic_hourly_rate,
      b.name AS bay_name, b.bay_type
    FROM repair_files rf
    JOIN vehicles v ON v.id = rf.vehicle_id
    JOIN customers c ON c.id = rf.customer_id
    LEFT JOIN users u ON u.id = rf.assigned_mechanic_id
    LEFT JOIN bays_equipment b ON b.id = rf.bay_id
    WHERE rf.id = ?
  `).get(id);

  if (!repair) return res.status(404).json({ error: 'Repair file not found' });
  if (req.user.role === 'customer' && repair.customer_id !== req.user.customer_id) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const attachments = db.prepare('SELECT * FROM repair_attachments WHERE repair_file_id = ? ORDER BY id DESC').all(id);
  const quotations = db.prepare(`
    SELECT q.*, u.full_name AS manager_approver_name
    FROM quotations q
    LEFT JOIN users u ON u.id = q.manager_approved_by
    WHERE q.repair_file_id = ? ORDER BY q.id DESC
  `).all(id);
  for (const q of quotations) {
    q.items = db.prepare('SELECT * FROM quotation_items WHERE quotation_id = ?').all(q.id);
  }
  const operations = db.prepare(`
    SELECT ro.*, u.full_name AS mechanic_name
    FROM repair_operations ro
    JOIN users u ON u.id = ro.mechanic_id
    WHERE ro.repair_file_id = ? ORDER BY ro.id DESC
  `).all(id);
  const inspections = db.prepare(`
    SELECT fi.*, u.full_name AS inspector_name
    FROM final_inspections fi
    JOIN users u ON u.id = fi.inspector_id
    WHERE fi.repair_file_id = ? ORDER BY fi.id DESC
  `).all(id);
  const partRequests = db.prepare(`
    SELECT pr.*, u.full_name AS mechanic_name, ii.code AS part_code, ii.available_quantity
    FROM part_requests pr
    JOIN users u ON u.id = pr.mechanic_id
    LEFT JOIN inventory_items ii ON ii.id = pr.inventory_item_id
    WHERE pr.repair_file_id = ? ORDER BY pr.id DESC
  `).all(id);
  const partsUsed = db.prepare(`
    SELECT sm.*, ii.code, ii.description, ii.unit, ii.purchase_price, ii.selling_price
    FROM stock_movements sm
    JOIN inventory_items ii ON ii.id = sm.inventory_item_id
    WHERE sm.repair_file_id = ? AND sm.movement_type = 'outgoing'
    ORDER BY sm.id DESC
  `).all(id);
  const invoices = db.prepare('SELECT * FROM invoices WHERE repair_file_id = ? ORDER BY id DESC').all(id);
  const auditLogs = db.prepare('SELECT * FROM audit_logs WHERE repair_file_id = ? ORDER BY id DESC').all(id);

  res.json({
    repair,
    attachments,
    quotations,
    operations,
    inspections,
    partRequests,
    partsUsed,
    invoices,
    auditLogs
  });
});

// Create repair file (intake)
repairsRouter.post('/repairs', requireAuth, (req, res) => {
  const {
    vehicle_id,
    arrival_date,
    reported_symptoms,
    requested_repairs,
    fault_category = 'General',
    apparent_condition = '',
    mileage_or_hours_at_arrival = 0,
    priority = 'normal'
  } = req.body;

  if (!vehicle_id || !reported_symptoms || !requested_repairs) {
    return res.status(400).json({ error: 'vehicle_id, reported_symptoms, and requested_repairs are required' });
  }
  const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(Number(vehicle_id));
  if (!vehicle) return res.status(404).json({ error: 'Vehicle not found' });
  if (req.user.role === 'customer' && vehicle.customer_id !== req.user.customer_id) {
    return res.status(403).json({ error: 'You can only submit repair intake for your own vehicles' });
  }

  const ref = nextCode('RF-2026', 'repair_files', 'reference_number');
  const arrival = arrival_date || new Date().toISOString().slice(0, 10);
  const usageAtArrival = Number(mileage_or_hours_at_arrival) || vehicle.usage_value;

  const result = db.prepare(`
    INSERT INTO repair_files (
      reference_number, vehicle_id, customer_id, arrival_date,
      reported_symptoms, requested_repairs, fault_category, apparent_condition,
      mileage_or_hours_at_arrival, priority, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'intake')
  `).run(
    ref,
    vehicle.id,
    vehicle.customer_id,
    arrival,
    reported_symptoms.trim(),
    requested_repairs.trim(),
    fault_category,
    apparent_condition.trim(),
    usageAtArrival,
    priority
  );

  // Update vehicle latest usage value if higher
  if (usageAtArrival > vehicle.usage_value) {
    db.prepare('UPDATE vehicles SET usage_value = ? WHERE id = ?').run(usageAtArrival, vehicle.id);
  }

  const repair = db.prepare('SELECT * FROM repair_files WHERE id = ?').get(result.lastInsertRowid);
  logAudit({
    entityType: 'repair_file',
    entityId: repair.id,
    repairFileId: repair.id,
    action: 'CREATE_INTAKE',
    summary: `Created repair file ${repair.reference_number} for ${vehicle.make} ${vehicle.model} (${vehicle.registration_or_serial}).`,
    newValues: repair,
    user: req.user
  });
  createNotification({
    targetRole: 'workshop_manager',
    repairFileId: repair.id,
    title: `New Vehicle Intake: ${repair.reference_number}`,
    message: `${vehicle.make} ${vehicle.model} (${vehicle.registration_or_serial}) arrived — ${fault_category}.`,
    type: priority === 'critical' ? 'alert' : 'info'
  });

  res.status(201).json({ repair });
});

// Upload attachment (photo, document, inspection_evidence)
repairsRouter.post('/repairs/:id/attachments', requireAuth, upload.single('file'), (req, res) => {
  const id = Number(req.params.id);
  const repair = db.prepare('SELECT * FROM repair_files WHERE id = ?').get(id);
  if (!repair) return res.status(404).json({ error: 'Repair file not found' });
  if (req.user.role === 'customer' && repair.customer_id !== req.user.customer_id) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  const attachmentType = req.body.attachment_type || 'photo';
  const description = req.body.description || '';
  const relPath = `/uploads/${path.basename(req.file.path)}`;

  const result = db.prepare(`
    INSERT INTO repair_attachments (repair_file_id, attachment_type, file_name, file_path, mime_type, description, uploaded_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, attachmentType, req.file.originalname, relPath, req.file.mimetype, description, req.user.id);

  const attachment = db.prepare('SELECT * FROM repair_attachments WHERE id = ?').get(result.lastInsertRowid);
  logAudit({
    entityType: 'repair_file',
    entityId: id,
    repairFileId: id,
    action: 'ATTACHMENT_UPLOADED',
    summary: `Uploaded ${attachmentType}: ${req.file.originalname}`,
    newValues: attachment,
    user: req.user
  });
  res.status(201).json({ attachment });
});

// Customer requests a quotation explicitly
repairsRouter.post('/repairs/:id/request-quotation', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const repair = db.prepare('SELECT * FROM repair_files WHERE id = ?').get(id);
  if (!repair) return res.status(404).json({ error: 'Repair file not found' });
  if (req.user.role === 'customer' && repair.customer_id !== req.user.customer_id) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  logAudit({
    entityType: 'repair_file',
    entityId: id,
    repairFileId: id,
    action: 'QUOTATION_REQUESTED',
    summary: `Customer requested formal quotation for ${repair.reference_number}.`,
    user: req.user
  });
  createNotification({
    targetRole: 'workshop_manager',
    repairFileId: id,
    title: `Quotation Requested: ${repair.reference_number}`,
    message: `Customer requested a formal repair quotation for ${repair.reference_number}.`,
    type: 'info'
  });
  res.json({ ok: true, message: 'Quotation request logged and sent to workshop team.' });
});

// Manager assigns mechanic, bay, and schedule (with conflict detection)
repairsRouter.put('/repairs/:id/schedule', requireAuth, requireRole('workshop_manager'), (req, res) => {
  const id = Number(req.params.id);
  const repair = db.prepare('SELECT * FROM repair_files WHERE id = ?').get(id);
  if (!repair) return res.status(404).json({ error: 'Repair file not found' });

  const { assigned_mechanic_id, bay_id, scheduled_start, scheduled_end, priority } = req.body;

  if (scheduled_start && scheduled_end && scheduled_start >= scheduled_end) {
    return res.status(400).json({ error: 'scheduled_end must be after scheduled_start' });
  }

  // Check bay conflict
  if (bay_id && scheduled_start && scheduled_end) {
    const bayConflict = db.prepare(`
      SELECT id, reference_number FROM repair_files
      WHERE id != ? AND bay_id = ? AND status NOT IN ('completed', 'cancelled')
        AND scheduled_start IS NOT NULL AND scheduled_end IS NOT NULL
        AND scheduled_start < ? AND scheduled_end > ?
    `).get(id, Number(bay_id), scheduled_end, scheduled_start);
    if (bayConflict) {
      return res.status(409).json({ error: `Bay conflict with ${bayConflict.reference_number} during this time window.` });
    }
  }

  // Check mechanic conflict
  if (assigned_mechanic_id && scheduled_start && scheduled_end) {
    const mechConflict = db.prepare(`
      SELECT id, reference_number FROM repair_files
      WHERE id != ? AND assigned_mechanic_id = ? AND status NOT IN ('completed', 'cancelled')
        AND scheduled_start IS NOT NULL AND scheduled_end IS NOT NULL
        AND scheduled_start < ? AND scheduled_end > ?
    `).get(id, Number(assigned_mechanic_id), scheduled_end, scheduled_start);
    if (mechConflict) {
      return res.status(409).json({ error: `Mechanic already scheduled on ${mechConflict.reference_number} during this time window.` });
    }
  }

  const nextStatus = repair.status === 'intake' && assigned_mechanic_id ? 'diagnostic' : repair.status;

  db.prepare(`
    UPDATE repair_files
    SET assigned_mechanic_id = ?, bay_id = ?, scheduled_start = ?, scheduled_end = ?, priority = ?, status = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    assigned_mechanic_id ?? repair.assigned_mechanic_id,
    bay_id ?? repair.bay_id,
    scheduled_start ?? repair.scheduled_start,
    scheduled_end ?? repair.scheduled_end,
    priority ?? repair.priority,
    nextStatus,
    id
  );

  const updated = db.prepare('SELECT * FROM repair_files WHERE id = ?').get(id);
  logAudit({
    entityType: 'repair_file',
    entityId: id,
    repairFileId: id,
    action: 'SCHEDULE_UPDATED',
    summary: `Assigned mechanic #${updated.assigned_mechanic_id} and bay #${updated.bay_id} (${updated.scheduled_start || 'unscheduled'} -> ${updated.scheduled_end || 'unscheduled'}).`,
    oldValues: { assigned_mechanic_id: repair.assigned_mechanic_id, bay_id: repair.bay_id, scheduled_start: repair.scheduled_start, scheduled_end: repair.scheduled_end },
    newValues: { assigned_mechanic_id: updated.assigned_mechanic_id, bay_id: updated.bay_id, scheduled_start: updated.scheduled_start, scheduled_end: updated.scheduled_end },
    user: req.user
  });

  if (updated.assigned_mechanic_id) {
    createNotification({
      userId: updated.assigned_mechanic_id,
      repairFileId: id,
      title: `Job Assigned: ${repair.reference_number}`,
      message: `You have been assigned to ${repair.reference_number}${scheduled_start ? ` starting ${scheduled_start}` : ''}.`,
      type: 'info'
    });
  }
  res.json({ repair: updated });
});

// Mechanic updates technical diagnostic & status
repairsRouter.put('/repairs/:id/diagnostic', requireAuth, requireRole('mechanic', 'workshop_manager'), (req, res) => {
  const id = Number(req.params.id);
  const repair = db.prepare('SELECT * FROM repair_files WHERE id = ?').get(id);
  if (!repair) return res.status(404).json({ error: 'Repair file not found' });

  const { diagnostic_notes, diagnostic_fault_codes, estimated_hours, fault_category, status } = req.body;
  const newStatus = status || (repair.status === 'intake' ? 'diagnostic' : repair.status);

  db.prepare(`
    UPDATE repair_files
    SET diagnostic_notes = ?, diagnostic_fault_codes = ?, estimated_hours = ?, fault_category = ?, status = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    diagnostic_notes ?? repair.diagnostic_notes,
    diagnostic_fault_codes ?? repair.diagnostic_fault_codes,
    estimated_hours !== undefined ? Number(estimated_hours) : repair.estimated_hours,
    fault_category ?? repair.fault_category,
    newStatus,
    id
  );

  const updated = db.prepare('SELECT * FROM repair_files WHERE id = ?').get(id);
  logAudit({
    entityType: 'repair_file',
    entityId: id,
    repairFileId: id,
    action: 'DIAGNOSTIC_RECORDED',
    summary: `Updated technical diagnostics (codes: ${updated.diagnostic_fault_codes || 'none'}, est: ${updated.estimated_hours}h).`,
    oldValues: { diagnostic_notes: repair.diagnostic_notes, status: repair.status },
    newValues: { diagnostic_notes: updated.diagnostic_notes, status: updated.status },
    user: req.user
  });
  res.json({ repair: updated });
});

// Quotations: Create quotation with auto-threshold check
repairsRouter.post('/repairs/:id/quotations', requireAuth, requireRole('workshop_manager', 'mechanic'), (req, res) => {
  const repairId = Number(req.params.id);
  const repair = db.prepare('SELECT * FROM repair_files WHERE id = ?').get(repairId);
  if (!repair) return res.status(404).json({ error: 'Repair file not found' });

  const {
    labor_hours = 0,
    labor_rate = Number(getSetting('default_labor_rate', '95')),
    parts_estimate = 0,
    other_charges = 0,
    discount_amount = 0,
    tax_rate = Number(getSetting('default_tax_rate', '18')),
    valid_until,
    notes = '',
    items = []
  } = req.body;

  // Compute totals from items if provided, otherwise from summary fields
  let computedLabor = Number(labor_hours) * Number(labor_rate);
  let computedParts = Number(parts_estimate);
  let computedOther = Number(other_charges);

  if (Array.isArray(items) && items.length > 0) {
    computedLabor = 0;
    computedParts = 0;
    computedOther = 0;
    for (const it of items) {
      const lineTotal = Number(it.quantity) * Number(it.unit_price);
      if (it.item_type === 'labor') computedLabor += lineTotal;
      else if (it.item_type === 'part') computedParts += lineTotal;
      else computedOther += lineTotal;
    }
  }

  const subtotal = Math.max(0, computedLabor + computedParts + computedOther - Number(discount_amount));
  const totalAmount = Number((subtotal * (1 + Number(tax_rate) / 100)).toFixed(2));
  const threshold = Number(getSetting('quote_approval_threshold', '2500'));
  const requiresManagerApproval = totalAmount > threshold ? 1 : 0;

  // If manager creates it directly, can auto-approve; if mechanic creates and > threshold, goes to pending_manager_approval
  let quoteStatus = 'sent_to_customer';
  let rfStatus = 'quoted';
  let approvedBy = null;
  let approvedAt = null;

  if (requiresManagerApproval && req.user.role !== 'workshop_manager') {
    quoteStatus = 'pending_manager_approval';
    rfStatus = 'awaiting_manager_approval';
  } else if (requiresManagerApproval && req.user.role === 'workshop_manager') {
    quoteStatus = 'sent_to_customer';
    rfStatus = 'quoted';
    approvedBy = req.user.id;
    approvedAt = new Date().toISOString();
  }

  const quoteNumber = nextCode('QT-2026', 'quotations', 'quote_number');
  const validDate = valid_until || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

  const qRes = db.prepare(`
    INSERT INTO quotations (
      quote_number, repair_file_id, labor_hours, labor_rate, parts_estimate, other_charges,
      discount_amount, tax_rate, total_amount, valid_until, notes, status,
      requires_manager_approval, manager_approved_by, manager_approved_at, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    quoteNumber, repairId, Number(labor_hours), Number(labor_rate), computedParts, computedOther,
    Number(discount_amount), Number(tax_rate), totalAmount, validDate, notes, quoteStatus,
    requiresManagerApproval, approvedBy, approvedAt, req.user.id
  );
  const quoteId = qRes.lastInsertRowid;

  const insertItem = db.prepare(`
    INSERT INTO quotation_items (quotation_id, item_type, description, inventory_item_id, quantity, unit_price, total_price)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  for (const it of items) {
    insertItem.run(
      quoteId,
      it.item_type || 'service',
      it.description,
      it.inventory_item_id || null,
      Number(it.quantity),
      Number(it.unit_price),
      Number((Number(it.quantity) * Number(it.unit_price)).toFixed(2))
    );
  }

  db.prepare(`UPDATE repair_files SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(rfStatus, repairId);

  logAudit({
    entityType: 'quotation',
    entityId: quoteId,
    repairFileId: repairId,
    action: 'QUOTATION_CREATED',
    summary: `Created quotation ${quoteNumber} ($${totalAmount.toFixed(2)}). ${requiresManagerApproval && !approvedBy ? `Exceeds $${threshold} threshold — awaiting manager approval.` : 'Sent to customer.'}`,
    newValues: { quoteNumber, totalAmount, quoteStatus, requiresManagerApproval },
    user: req.user
  });

  if (quoteStatus === 'pending_manager_approval') {
    createNotification({
      targetRole: 'workshop_manager',
      repairFileId: repairId,
      title: `Approval Required: ${quoteNumber}`,
      message: `Quotation ${quoteNumber} ($${totalAmount.toFixed(2)}) for ${repair.reference_number} exceeds the $${threshold} threshold.`,
      type: 'warning'
    });
  } else {
    createNotification({
      customerId: repair.customer_id,
      targetRole: 'customer',
      repairFileId: repairId,
      title: `New Quotation Ready: ${quoteNumber}`,
      message: `A quotation of $${totalAmount.toFixed(2)} for ${repair.reference_number} is ready for your review.`,
      type: 'info'
    });
  }

  const quotation = db.prepare('SELECT * FROM quotations WHERE id = ?').get(quoteId);
  res.status(201).json({ quotation });
});

// Manager approves or rejects quotation exceeding threshold
repairsRouter.post('/quotations/:id/manager-decision', requireAuth, requireRole('workshop_manager'), (req, res) => {
  const id = Number(req.params.id);
  const { decision, notes = '' } = req.body; // 'approve' | 'reject'
  const quote = db.prepare('SELECT * FROM quotations WHERE id = ?').get(id);
  if (!quote) return res.status(404).json({ error: 'Quotation not found' });
  if (!['approve', 'reject'].includes(decision)) {
    return res.status(400).json({ error: 'decision must be approve or reject' });
  }

  if (decision === 'approve') {
    db.prepare(`
      UPDATE quotations
      SET status = 'sent_to_customer', manager_approved_by = ?, manager_approved_at = datetime('now')
      WHERE id = ?
    `).run(req.user.id, id);
    db.prepare(`UPDATE repair_files SET status = 'quoted', updated_at = datetime('now') WHERE id = ?`).run(quote.repair_file_id);

    const repair = db.prepare('SELECT * FROM repair_files WHERE id = ?').get(quote.repair_file_id);
    logAudit({
      entityType: 'quotation',
      entityId: id,
      repairFileId: quote.repair_file_id,
      action: 'MANAGER_APPROVED_QUOTE',
      summary: `Workshop Manager approved quotation ${quote.quote_number} ($${quote.total_amount.toFixed(2)}) and released to customer.`,
      user: req.user
    });
    createNotification({
      customerId: repair.customer_id,
      targetRole: 'customer',
      repairFileId: repair.id,
      title: `Quotation Ready: ${quote.quote_number}`,
      message: `Quotation ${quote.quote_number} ($${quote.total_amount.toFixed(2)}) for ${repair.reference_number} is ready for your acceptance.`,
      type: 'info'
    });
  } else {
    db.prepare(`
      UPDATE quotations SET status = 'rejected', rejection_reason = ? WHERE id = ?
    `).run(notes || 'Rejected by Workshop Manager during cost review', id);
    db.prepare(`UPDATE repair_files SET status = 'diagnostic', updated_at = datetime('now') WHERE id = ?`).run(quote.repair_file_id);
    logAudit({
      entityType: 'quotation',
      entityId: id,
      repairFileId: quote.repair_file_id,
      action: 'MANAGER_REJECTED_QUOTE',
      summary: `Workshop Manager rejected quotation ${quote.quote_number}: ${notes}`,
      user: req.user
    });
  }
  res.json({ quotation: db.prepare('SELECT * FROM quotations WHERE id = ?').get(id) });
});

// Customer accepts or rejects quotation
repairsRouter.post('/quotations/:id/customer-decision', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const { decision, rejection_reason = '' } = req.body; // 'accept' | 'reject'
  const quote = db.prepare('SELECT * FROM quotations WHERE id = ?').get(id);
  if (!quote) return res.status(404).json({ error: 'Quotation not found' });

  const repair = db.prepare('SELECT * FROM repair_files WHERE id = ?').get(quote.repair_file_id);
  if (req.user.role === 'customer' && repair.customer_id !== req.user.customer_id) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (quote.status === 'pending_manager_approval') {
    return res.status(400).json({ error: 'Quotation requires Workshop Manager approval before customer acceptance.' });
  }
  if (!['accept', 'reject'].includes(decision)) {
    return res.status(400).json({ error: 'decision must be accept or reject' });
  }

  if (decision === 'accept') {
    db.prepare(`UPDATE quotations SET status = 'accepted', customer_responded_at = datetime('now') WHERE id = ?`).run(id);
    db.prepare(`UPDATE repair_files SET status = 'in_progress', updated_at = datetime('now') WHERE id = ?`).run(repair.id);
    logAudit({
      entityType: 'quotation',
      entityId: id,
      repairFileId: repair.id,
      action: 'CUSTOMER_ACCEPTED_QUOTE',
      summary: `Customer accepted quotation ${quote.quote_number} ($${quote.total_amount.toFixed(2)}). Repair moved to in_progress.`,
      user: req.user
    });
    createNotification({
      targetRole: 'workshop_manager',
      repairFileId: repair.id,
      title: `Quotation Accepted: ${quote.quote_number}`,
      message: `Customer accepted ${quote.quote_number} for ${repair.reference_number}. Work authorized.`,
      type: 'success'
    });
  } else {
    db.prepare(`UPDATE quotations SET status = 'rejected', rejection_reason = ?, customer_responded_at = datetime('now') WHERE id = ?`).run(rejection_reason, id);
    db.prepare(`UPDATE repair_files SET status = 'quote_rejected', updated_at = datetime('now') WHERE id = ?`).run(repair.id);
    logAudit({
      entityType: 'quotation',
      entityId: id,
      repairFileId: repair.id,
      action: 'CUSTOMER_REJECTED_QUOTE',
      summary: `Customer rejected quotation ${quote.quote_number}. Reason: ${rejection_reason || 'None provided'}`,
      user: req.user
    });
    createNotification({
      targetRole: 'workshop_manager',
      repairFileId: repair.id,
      title: `Quotation Rejected: ${quote.quote_number}`,
      message: `Customer rejected ${quote.quote_number} for ${repair.reference_number}.`,
      type: 'warning'
    });
  }
  res.json({ quotation: db.prepare('SELECT * FROM quotations WHERE id = ?').get(id) });
});

// Mechanic logs repair operation
repairsRouter.post('/repairs/:id/operations', requireAuth, requireRole('mechanic', 'workshop_manager'), (req, res) => {
  const repairId = Number(req.params.id);
  const repair = db.prepare('SELECT * FROM repair_files WHERE id = ?').get(repairId);
  if (!repair) return res.status(404).json({ error: 'Repair file not found' });

  const {
    start_date,
    end_date = null,
    working_time_hours = 0,
    operations_performed,
    test_results = '',
    difficulties_encountered = '',
    status = 'completed'
  } = req.body;

  if (!start_date || !operations_performed) {
    return res.status(400).json({ error: 'start_date and operations_performed are required' });
  }

  const resOp = db.prepare(`
    INSERT INTO repair_operations (repair_file_id, mechanic_id, start_date, end_date, working_time_hours, operations_performed, test_results, difficulties_encountered, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    repairId,
    req.user.id,
    start_date,
    end_date,
    Number(working_time_hours),
    operations_performed.trim(),
    test_results.trim(),
    difficulties_encountered.trim(),
    status
  );

  if (['intake', 'diagnostic', 'quote_approved', 'quoted'].includes(repair.status)) {
    db.prepare(`UPDATE repair_files SET status = 'in_progress', updated_at = datetime('now') WHERE id = ?`).run(repairId);
  }

  const operation = db.prepare('SELECT * FROM repair_operations WHERE id = ?').get(resOp.lastInsertRowid);
  logAudit({
    entityType: 'repair_operation',
    entityId: operation.id,
    repairFileId: repairId,
    action: 'OPERATION_LOGGED',
    summary: `Mechanic logged ${working_time_hours}h work (${status}): ${operations_performed.slice(0, 80)}`,
    newValues: operation,
    user: req.user
  });
  res.status(201).json({ operation });
});

// Mark repair ready for final inspection
repairsRouter.post('/repairs/:id/submit-for-inspection', requireAuth, requireRole('mechanic', 'workshop_manager'), (req, res) => {
  const id = Number(req.params.id);
  const repair = db.prepare('SELECT * FROM repair_files WHERE id = ?').get(id);
  if (!repair) return res.status(404).json({ error: 'Repair file not found' });

  const ops = db.prepare('SELECT COUNT(*) AS cnt FROM repair_operations WHERE repair_file_id = ?').get(id);
  if (ops.cnt === 0) {
    return res.status(400).json({ error: 'At least one repair operation must be logged before submitting for final inspection.' });
  }

  db.prepare(`UPDATE repair_files SET status = 'inspection_pending', updated_at = datetime('now') WHERE id = ?`).run(id);
  logAudit({
    entityType: 'repair_file',
    entityId: id,
    repairFileId: id,
    action: 'SUBMITTED_FOR_INSPECTION',
    summary: `Repair file ${repair.reference_number} submitted for final technical inspection.`,
    user: req.user
  });
  res.json({ repair: db.prepare('SELECT * FROM repair_files WHERE id = ?').get(id) });
});

// Record Final Inspection
repairsRouter.post('/repairs/:id/inspections', requireAuth, requireRole('mechanic', 'workshop_manager'), (req, res) => {
  const repairId = Number(req.params.id);
  const repair = db.prepare('SELECT * FROM repair_files WHERE id = ?').get(repairId);
  if (!repair) return res.status(404).json({ error: 'Repair file not found' });

  const {
    checklist = [],
    complies_with_specs = true,
    remaining_defects = '',
    overall_result = 'passed',
    notes = ''
  } = req.body;

  if (!Array.isArray(checklist) || checklist.length === 0) {
    return res.status(400).json({ error: 'Inspection checklist items are required' });
  }
  if (overall_result === 'passed' && !complies_with_specs) {
    return res.status(400).json({ error: 'Cannot mark overall_result as passed when complies_with_specs is false' });
  }

  const insRes = db.prepare(`
    INSERT INTO final_inspections (repair_file_id, inspector_id, inspection_date, checklist_json, complies_with_specs, remaining_defects, overall_result, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    repairId,
    req.user.id,
    new Date().toISOString().slice(0, 10),
    JSON.stringify(checklist),
    complies_with_specs ? 1 : 0,
    remaining_defects,
    overall_result,
    notes
  );

  if (overall_result === 'failed') {
    db.prepare(`UPDATE repair_files SET status = 'in_progress', updated_at = datetime('now') WHERE id = ?`).run(repairId);
  }

  const inspection = db.prepare('SELECT * FROM final_inspections WHERE id = ?').get(insRes.lastInsertRowid);
  logAudit({
    entityType: 'final_inspection',
    entityId: inspection.id,
    repairFileId: repairId,
    action: 'FINAL_INSPECTION',
    summary: `Final inspection recorded: ${overall_result.toUpperCase()}. Remaining defects: ${remaining_defects || 'None'}`,
    newValues: inspection,
    user: req.user
  });
  res.status(201).json({ inspection });
});

// Technical closure (STRICT RULE: blocked unless all operations are completed AND a passing final inspection exists!)
repairsRouter.post('/repairs/:id/technical-close', requireAuth, requireRole('mechanic', 'workshop_manager'), (req, res) => {
  const id = Number(req.params.id);
  const repair = db.prepare('SELECT * FROM repair_files WHERE id = ?').get(id);
  if (!repair) return res.status(404).json({ error: 'Repair file not found' });

  const pendingOps = db.prepare(`SELECT COUNT(*) AS cnt FROM repair_operations WHERE repair_file_id = ? AND status != 'completed'`).get(id);
  if (pendingOps.cnt > 0) {
    return res.status(400).json({ error: 'Technical closure blocked: there are still in-progress repair operations.' });
  }
  const totalOps = db.prepare(`SELECT COUNT(*) AS cnt FROM repair_operations WHERE repair_file_id = ?`).get(id);
  if (totalOps.cnt === 0) {
    return res.status(400).json({ error: 'Technical closure blocked: no repair operations have been documented.' });
  }

  const latestInsp = db.prepare(`SELECT * FROM final_inspections WHERE repair_file_id = ? ORDER BY id DESC LIMIT 1`).get(id);
  if (!latestInsp || latestInsp.overall_result !== 'passed' || !latestInsp.complies_with_specs) {
    return res.status(400).json({
      error: 'Technical closure blocked: a passing final inspection complying with required specifications must be documented first.'
    });
  }

  db.prepare(`
    UPDATE repair_files
    SET status = 'ready_for_pickup', technical_closed_at = datetime('now'), technical_closed_by = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(req.user.id, id);

  logAudit({
    entityType: 'repair_file',
    entityId: id,
    repairFileId: id,
    action: 'TECHNICAL_CLOSURE',
    summary: `Repair file ${repair.reference_number} passed all checks & final inspection; marked ready for customer pickup.`,
    user: req.user
  });

  createNotification({
    customerId: repair.customer_id,
    targetRole: 'customer',
    repairFileId: id,
    title: `Repairs Completed: ${repair.reference_number}`,
    message: `Repairs and final inspection for ${repair.reference_number} are complete. Your vehicle is ready for pickup.`,
    type: 'success'
  });

  res.json({ repair: db.prepare('SELECT * FROM repair_files WHERE id = ?').get(id) });
});

// Return vehicle to customer (complete repair file)
repairsRouter.post('/repairs/:id/return-vehicle', requireAuth, requireRole('workshop_manager', 'mechanic'), (req, res) => {
  const id = Number(req.params.id);
  const repair = db.prepare('SELECT * FROM repair_files WHERE id = ?').get(id);
  if (!repair) return res.status(404).json({ error: 'Repair file not found' });
  if (repair.status !== 'ready_for_pickup') {
    return res.status(400).json({ error: 'Vehicle cannot be returned before technical closure (ready_for_pickup).' });
  }

  db.prepare(`
    UPDATE repair_files
    SET status = 'completed', returned_at = datetime('now'), updated_at = datetime('now')
    WHERE id = ?
  `).run(id);

  logAudit({
    entityType: 'repair_file',
    entityId: id,
    repairFileId: id,
    action: 'VEHICLE_RETURNED',
    summary: `Vehicle returned to customer; repair file ${repair.reference_number} closed.`,
    user: req.user
  });
  res.json({ repair: db.prepare('SELECT * FROM repair_files WHERE id = ?').get(id) });
});
