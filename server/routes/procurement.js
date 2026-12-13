import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import { db, uploadsDir, nextCode, logAudit, createNotification } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => cb(null, `ncr-${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`)
});
const upload = multer({ storage });

export const procurementRouter = Router();

// Suppliers
procurementRouter.get('/suppliers', requireAuth, (_req, res) => {
  res.json({ suppliers: db.prepare('SELECT * FROM suppliers ORDER BY name ASC').all() });
});

procurementRouter.post('/suppliers', requireAuth, requireRole('inventory_manager', 'workshop_manager'), (req, res) => {
  const { name, contact_person = '', email, phone, address = '', country = '', specialties = '', rating = 4.5 } = req.body;
  if (!name || !email || !phone) return res.status(400).json({ error: 'name, email, and phone are required' });
  const code = nextCode('SUP', 'suppliers', 'supplier_code');
  const r = db.prepare(`
    INSERT INTO suppliers (supplier_code, name, contact_person, email, phone, address, country, specialties, rating)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(code, name.trim(), contact_person, email.trim(), phone.trim(), address, country, specialties, Number(rating));
  res.status(201).json({ supplier: db.prepare('SELECT * FROM suppliers WHERE id = ?').get(r.lastInsertRowid) });
});

// Purchase Requisitions
procurementRouter.get('/requisitions', requireAuth, (_req, res) => {
  const requisitions = db.prepare(`
    SELECT pr.*, u1.full_name AS prepared_by_name, u2.full_name AS authorized_by_name,
      ii.code AS item_code, p.request_number AS part_request_number
    FROM purchase_requisitions pr
    LEFT JOIN users u1 ON u1.id = pr.prepared_by
    LEFT JOIN users u2 ON u2.id = pr.authorized_by
    LEFT JOIN inventory_items ii ON ii.id = pr.inventory_item_id
    LEFT JOIN part_requests p ON p.id = pr.part_request_id
    ORDER BY pr.id DESC
  `).all();
  res.json({ requisitions });
});

procurementRouter.post('/requisitions', requireAuth, requireRole('inventory_manager', 'workshop_manager'), (req, res) => {
  const { inventory_item_id = null, item_description, quantity_needed, estimated_unit_cost = 0, justification, requires_tender = false } = req.body;
  if (!item_description || !quantity_needed || !justification) {
    return res.status(400).json({ error: 'item_description, quantity_needed, and justification are required' });
  }
  const reqNum = nextCode('REQ-2026', 'purchase_requisitions', 'requisition_number');
  const r = db.prepare(`
    INSERT INTO purchase_requisitions (
      requisition_number, inventory_item_id, item_description, quantity_needed,
      estimated_unit_cost, justification, requires_tender, prepared_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(reqNum, inventory_item_id ? Number(inventory_item_id) : null, item_description, Number(quantity_needed), Number(estimated_unit_cost), justification, requires_tender ? 1 : 0, req.user.id);

  createNotification({
    targetRole: 'workshop_manager',
    title: `New Requisition: ${reqNum}`,
    message: `${reqNum} (${quantity_needed}x ${item_description}) awaits authorization.`,
    type: 'info'
  });
  res.status(201).json({ requisition: db.prepare('SELECT * FROM purchase_requisitions WHERE id = ?').get(r.lastInsertRowid) });
});

procurementRouter.post('/requisitions/:id/authorize', requireAuth, requireRole('workshop_manager'), (req, res) => {
  const id = Number(req.params.id);
  const { decision, rejection_reason = '' } = req.body; // 'authorize' | 'reject'
  const requisition = db.prepare('SELECT * FROM purchase_requisitions WHERE id = ?').get(id);
  if (!requisition) return res.status(404).json({ error: 'Requisition not found' });

  if (decision === 'authorize') {
    db.prepare(`
      UPDATE purchase_requisitions SET status = 'authorized', authorized_by = ?, authorized_at = datetime('now') WHERE id = ?
    `).run(req.user.id, id);
    createNotification({
      targetRole: 'inventory_manager',
      title: `Requisition Authorized: ${requisition.requisition_number}`,
      message: `${requisition.requisition_number} authorized. You may now initiate procurement / tender.`,
      type: 'success'
    });
  } else {
    db.prepare(`
      UPDATE purchase_requisitions SET status = 'rejected', rejection_reason = ?, authorized_by = ?, authorized_at = datetime('now') WHERE id = ?
    `).run(rejection_reason, req.user.id, id);
  }
  logAudit({
    entityType: 'purchase_requisition',
    entityId: id,
    action: decision === 'authorize' ? 'REQUISITION_AUTHORIZED' : 'REQUISITION_REJECTED',
    summary: `${requisition.requisition_number} ${decision}d by Workshop Manager.`,
    user: req.user
  });
  res.json({ requisition: db.prepare('SELECT * FROM purchase_requisitions WHERE id = ?').get(id) });
});

// Tenders & Competitive Bidding
procurementRouter.get('/tenders', requireAuth, (_req, res) => {
  const tenders = db.prepare(`
    SELECT t.*, pr.requisition_number, pr.item_description, pr.quantity_needed, pr.inventory_item_id
    FROM tenders t
    JOIN purchase_requisitions pr ON pr.id = t.requisition_id
    ORDER BY t.id DESC
  `).all();

  for (const t of tenders) {
    t.invited_suppliers = db.prepare(`
      SELECT s.* FROM tender_invited_suppliers tis
      JOIN suppliers s ON s.id = tis.supplier_id
      WHERE tis.tender_id = ?
    `).all(t.id);
    t.bids = db.prepare(`
      SELECT tb.*, s.name AS supplier_name, s.supplier_code, s.country AS supplier_country, s.rating AS supplier_rating
      FROM tender_bids tb
      JOIN suppliers s ON s.id = tb.supplier_id
      WHERE tb.tender_id = ?
      ORDER BY tb.total_price ASC
    `).all(t.id);
  }
  res.json({ tenders });
});

procurementRouter.post('/tenders', requireAuth, requireRole('inventory_manager', 'workshop_manager'), (req, res) => {
  const { requisition_id, title, technical_specifications, submission_deadline, supplier_ids = [] } = req.body;
  const reqRow = db.prepare('SELECT * FROM purchase_requisitions WHERE id = ?').get(Number(requisition_id));
  if (!reqRow) return res.status(404).json({ error: 'Requisition not found' });
  if (!['authorized', 'tendering'].includes(reqRow.status)) {
    return res.status(400).json({ error: 'Requisition must be authorized by Workshop Manager before creating a call for tenders.' });
  }

  const tenderNumber = nextCode('TND-2026', 'tenders', 'tender_number');
  const tRes = db.prepare(`
    INSERT INTO tenders (tender_number, requisition_id, title, technical_specifications, submission_deadline, created_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(tenderNumber, reqRow.id, title || reqRow.item_description, technical_specifications || reqRow.item_description, submission_deadline, req.user.id);
  const tenderId = tRes.lastInsertRowid;

  const invStmt = db.prepare('INSERT OR IGNORE INTO tender_invited_suppliers (tender_id, supplier_id) VALUES (?, ?)');
  for (const sid of supplier_ids) invStmt.run(tenderId, Number(sid));

  db.prepare(`UPDATE purchase_requisitions SET status = 'tendering' WHERE id = ?`).run(reqRow.id);
  logAudit({
    entityType: 'tender',
    entityId: tenderId,
    action: 'TENDER_CREATED',
    summary: `Call for tenders ${tenderNumber} launched for ${reqRow.requisition_number} (${supplier_ids.length} suppliers invited).`,
    user: req.user
  });
  res.status(201).json({ tender: db.prepare('SELECT * FROM tenders WHERE id = ?').get(tenderId) });
});

procurementRouter.post('/tenders/:id/bids', requireAuth, requireRole('inventory_manager', 'workshop_manager'), (req, res) => {
  const tenderId = Number(req.params.id);
  const tender = db.prepare(`
    SELECT t.*, pr.quantity_needed FROM tenders t JOIN purchase_requisitions pr ON pr.id = t.requisition_id WHERE t.id = ?
  `).get(tenderId);
  if (!tender) return res.status(404).json({ error: 'Tender not found' });

  const { supplier_id, proposed_unit_price, delivery_time_days, warranty_months = 12, technical_compliance_notes = '', received_date, validity_until } = req.body;
  if (!supplier_id || !proposed_unit_price || !delivery_time_days || !validity_until) {
    return res.status(400).json({ error: 'supplier_id, proposed_unit_price, delivery_time_days, and validity_until are required' });
  }

  // Auto-invite if not yet in invited list
  db.prepare('INSERT OR IGNORE INTO tender_invited_suppliers (tender_id, supplier_id) VALUES (?, ?)').run(tenderId, Number(supplier_id));

  const totalPrice = Number((Number(proposed_unit_price) * Number(tender.quantity_needed)).toFixed(2));
  const bRes = db.prepare(`
    INSERT INTO tender_bids (tender_id, supplier_id, proposed_unit_price, total_price, delivery_time_days, warranty_months, technical_compliance_notes, received_date, validity_until)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    tenderId,
    Number(supplier_id),
    Number(proposed_unit_price),
    totalPrice,
    Number(delivery_time_days),
    Number(warranty_months),
    technical_compliance_notes,
    received_date || new Date().toISOString().slice(0, 10),
    validity_until
  );

  db.prepare(`UPDATE tenders SET status = 'evaluating' WHERE id = ? AND status = 'open'`).run(tenderId);
  res.status(201).json({ bid: db.prepare('SELECT * FROM tender_bids WHERE id = ?').get(bRes.lastInsertRowid) });
});

// Award Tender Bid & Create Purchase Order (Workshop Manager authorizes purchase)
procurementRouter.post('/tenders/:id/award', requireAuth, requireRole('workshop_manager'), (req, res) => {
  const tenderId = Number(req.params.id);
  const { bid_id, expected_delivery_date } = req.body;
  const tender = db.prepare(`
    SELECT t.*, pr.quantity_needed, pr.item_description, pr.inventory_item_id
    FROM tenders t JOIN purchase_requisitions pr ON pr.id = t.requisition_id
    WHERE t.id = ?
  `).get(tenderId);
  if (!tender) return res.status(404).json({ error: 'Tender not found' });

  const bid = db.prepare('SELECT * FROM tender_bids WHERE id = ? AND tender_id = ?').get(Number(bid_id), tenderId);
  if (!bid) return res.status(404).json({ error: 'Bid not found for this tender' });

  db.prepare(`UPDATE tender_bids SET status = CASE WHEN id = ? THEN 'selected' ELSE 'rejected' END WHERE tender_id = ?`).run(bid.id, tenderId);
  db.prepare(`UPDATE tenders SET status = 'awarded', awarded_bid_id = ? WHERE id = ?`).run(bid.id, tenderId);
  db.prepare(`UPDATE purchase_requisitions SET status = 'ordered' WHERE id = ?`).run(tender.requisition_id);

  const poNumber = nextCode('PO-2026', 'purchase_orders', 'po_number');
  const orderDate = new Date().toISOString().slice(0, 10);
  const expDate = expected_delivery_date || new Date(Date.now() + bid.delivery_time_days * 86400000).toISOString().slice(0, 10);

  const poRes = db.prepare(`
    INSERT INTO purchase_orders (po_number, requisition_id, tender_bid_id, supplier_id, order_date, expected_delivery_date, total_amount, status, authorized_by, created_by, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'ordered', ?, ?, ?)
  `).run(poNumber, tender.requisition_id, bid.id, bid.supplier_id, orderDate, expDate, bid.total_price, req.user.id, req.user.id, `Awarded from ${tender.tender_number}`);
  const poId = poRes.lastInsertRowid;

  let partRef = 'TND-ITEM';
  if (tender.inventory_item_id) {
    const inv = db.prepare('SELECT manufacturer_ref FROM inventory_items WHERE id = ?').get(tender.inventory_item_id);
    if (inv) partRef = inv.manufacturer_ref;
  }
  db.prepare(`
    INSERT INTO purchase_order_items (purchase_order_id, inventory_item_id, part_ref, description, quantity_ordered, unit_price)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(poId, tender.inventory_item_id, partRef, tender.item_description, tender.quantity_needed, bid.proposed_unit_price);

  logAudit({
    entityType: 'purchase_order',
    entityId: poId,
    action: 'TENDER_AWARDED_PO_CREATED',
    summary: `Tender ${tender.tender_number} awarded to supplier #${bid.supplier_id}; created ${poNumber} ($${bid.total_price}).`,
    user: req.user
  });
  createNotification({
    targetRole: 'inventory_manager',
    title: `PO Issued: ${poNumber}`,
    message: `Tender ${tender.tender_number} awarded. ${poNumber} is ready for delivery tracking.`,
    type: 'success'
  });

  res.status(201).json({ purchaseOrder: db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(poId) });
});

// Direct Purchase Order from Authorized Requisition (no tender required)
procurementRouter.post('/purchase-orders', requireAuth, requireRole('workshop_manager', 'inventory_manager'), (req, res) => {
  const { requisition_id = null, supplier_id, expected_delivery_date, items = [], notes = '' } = req.body;
  if (!supplier_id || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'supplier_id and items are required' });
  }
  if (requisition_id) {
    const r = db.prepare('SELECT * FROM purchase_requisitions WHERE id = ?').get(Number(requisition_id));
    if (!r || r.status !== 'authorized') {
      return res.status(400).json({ error: 'Requisition must be authorized by Workshop Manager before ordering.' });
    }
    db.prepare(`UPDATE purchase_requisitions SET status = 'ordered' WHERE id = ?`).run(r.id);
  }

  const totalAmount = Number(items.reduce((s, it) => s + Number(it.quantity_ordered) * Number(it.unit_price), 0).toFixed(2));
  const poNumber = nextCode('PO-2026', 'purchase_orders', 'po_number');
  const poRes = db.prepare(`
    INSERT INTO purchase_orders (po_number, requisition_id, supplier_id, order_date, expected_delivery_date, total_amount, status, authorized_by, created_by, notes)
    VALUES (?, ?, ?, ?, ?, ?, 'ordered', ?, ?, ?)
  `).run(poNumber, requisition_id ? Number(requisition_id) : null, Number(supplier_id), new Date().toISOString().slice(0, 10), expected_delivery_date || new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10), totalAmount, req.user.id, req.user.id, notes);

  const poId = poRes.lastInsertRowid;
  const stmt = db.prepare(`
    INSERT INTO purchase_order_items (purchase_order_id, inventory_item_id, part_ref, description, quantity_ordered, unit_price)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const it of items) {
    stmt.run(poId, it.inventory_item_id ? Number(it.inventory_item_id) : null, it.part_ref || 'N/A', it.description, Number(it.quantity_ordered), Number(it.unit_price));
  }
  res.status(201).json({ purchaseOrder: db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(poId) });
});

procurementRouter.get('/purchase-orders', requireAuth, (_req, res) => {
  const orders = db.prepare(`
    SELECT po.*, s.name AS supplier_name, s.supplier_code, u.full_name AS authorized_by_name
    FROM purchase_orders po
    JOIN suppliers s ON s.id = po.supplier_id
    LEFT JOIN users u ON u.id = po.authorized_by
    ORDER BY po.id DESC
  `).all();
  for (const po of orders) {
    po.items = db.prepare(`
      SELECT poi.*, ii.code AS inventory_code
      FROM purchase_order_items poi
      LEFT JOIN inventory_items ii ON ii.id = poi.inventory_item_id
      WHERE poi.purchase_order_id = ?
    `).all(po.id);
    po.receipts = db.prepare('SELECT * FROM goods_receipts WHERE purchase_order_id = ? ORDER BY id DESC').all(po.id);
  }
  res.json({ purchaseOrders: orders });
});

procurementRouter.put('/purchase-orders/:id/status', requireAuth, requireRole('inventory_manager', 'workshop_manager'), (req, res) => {
  const id = Number(req.params.id);
  const { status } = req.body;
  db.prepare('UPDATE purchase_orders SET status = ? WHERE id = ?').run(status, id);
  res.json({ purchaseOrder: db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id) });
});

// Goods Receipt & Conformity Inspection (STRICT: Non-approved items are blocked from available stock & generate NCR)
procurementRouter.post('/purchase-orders/:id/receive', requireAuth, requireRole('inventory_manager', 'workshop_manager'), (req, res) => {
  const poId = Number(req.params.id);
  const po = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(poId);
  if (!po) return res.status(404).json({ error: 'Purchase order not found' });

  const { supplier_doc_ref, receipt_date, notes = '', items = [] } = req.body;
  if (!supplier_doc_ref || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'supplier_doc_ref and inspected items are required' });
  }

  let hasAnyApproved = false;
  let hasAnyNonCompliant = false;

  for (const item of items) {
    if (Number(item.quantity_approved) > 0 && item.conformity_approved) hasAnyApproved = true;
    if (Number(item.quantity_non_compliant) > 0 || !item.conformity_approved) hasAnyNonCompliant = true;
  }

  const overallStatus = hasAnyNonCompliant ? (hasAnyApproved ? 'partial_ncr' : 'rejected_ncr') : 'approved';
  const grnNumber = nextCode('GRN-2026', 'goods_receipts', 'receipt_number');

  const grRes = db.prepare(`
    INSERT INTO goods_receipts (receipt_number, purchase_order_id, received_by, receipt_date, supplier_doc_ref, overall_status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(grnNumber, poId, req.user.id, receipt_date || new Date().toISOString().slice(0, 10), supplier_doc_ref, overallStatus, notes);
  const grId = grRes.lastInsertRowid;

  const createdNCRs = [];

  for (const item of items) {
    const poItem = db.prepare('SELECT * FROM purchase_order_items WHERE id = ? AND purchase_order_id = ?').get(Number(item.po_item_id), poId);
    if (!poItem) continue;

    const qtyDelivered = Number(item.quantity_delivered);
    const conformityApproved = Boolean(item.conformity_approved);
    // Strict safety rule: if conformity is NOT approved, 0 units can enter stock!
    const qtyApproved = conformityApproved ? Number(item.quantity_approved) : 0;
    const qtyNonCompliant = conformityApproved ? Number(item.quantity_non_compliant || 0) : qtyDelivered;

    db.prepare(`
      INSERT INTO goods_receipt_items (
        goods_receipt_id, po_item_id, quantity_delivered, quantity_approved, quantity_non_compliant,
        part_ref_verified, physical_condition, batch_number, expiry_date, conformity_cert_verified, conformity_approved, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      grId, poItem.id, qtyDelivered, qtyApproved, qtyNonCompliant,
      item.part_ref_verified ? 1 : 0, item.physical_condition || 'good',
      item.batch_number || '', item.expiry_date || null,
      item.conformity_cert_verified ? 1 : 0, conformityApproved ? 1 : 0, item.notes || ''
    );

    db.prepare(`
      UPDATE purchase_order_items
      SET quantity_received_approved = quantity_received_approved + ?,
          quantity_rejected = quantity_rejected + ?
      WHERE id = ?
    `).run(qtyApproved, qtyNonCompliant, poItem.id);

    // ONLY add approved compliant quantities to available stock
    if (qtyApproved > 0 && poItem.inventory_item_id) {
      db.prepare(`
        UPDATE inventory_items
        SET available_quantity = available_quantity + ?,
            batch_number = CASE WHEN ? != '' THEN ? ELSE batch_number END,
            expiry_date = COALESCE(?, expiry_date),
            updated_at = datetime('now')
        WHERE id = ?
      `).run(qtyApproved, item.batch_number || '', item.batch_number || '', item.expiry_date || null, poItem.inventory_item_id);

      db.prepare(`
        INSERT INTO stock_movements (inventory_item_id, movement_type, quantity, movement_date, reason, purchase_order_id, batch_number, performed_by, notes)
        VALUES (?, 'incoming', ?, ?, ?, ?, ?, ?, ?)
      `).run(
        poItem.inventory_item_id, qtyApproved, receipt_date || new Date().toISOString().slice(0, 10),
        `Conformity-approved receipt ${grnNumber} (${po.po_number})`, poId, item.batch_number || '', req.user.id,
        `Doc ref: ${supplier_doc_ref}`
      );
    }

    // Isolate non-compliant items in a Non-Conformity Report
    if (qtyNonCompliant > 0) {
      const ncrNumber = nextCode('NCR-2026', 'non_conformity_reports', 'ncr_number');
      const ncrRes = db.prepare(`
        INSERT INTO non_conformity_reports (
          ncr_number, goods_receipt_id, po_item_id, supplier_id, defect_description,
          quantity_affected, evidence_notes, disposition, status, reported_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'isolated_quarantine', 'open', ?)
      `).run(
        ncrNumber, grId, poItem.id, po.supplier_id,
        item.defect_description || `Failed receiving conformity check (${item.physical_condition || 'non-compliant'}, CoC: ${item.conformity_cert_verified ? 'verified' : 'missing'}).`,
        qtyNonCompliant,
        item.evidence_notes || item.notes || '',
        req.user.id
      );
      createdNCRs.push(db.prepare('SELECT * FROM non_conformity_reports WHERE id = ?').get(ncrRes.lastInsertRowid));
    }
  }

  // Update PO status
  const poTotals = db.prepare(`
    SELECT SUM(quantity_ordered) AS ordered, SUM(quantity_received_approved) AS approved
    FROM purchase_order_items WHERE purchase_order_id = ?
  `).get(poId);
  const newPoStatus = poTotals.approved >= poTotals.ordered ? 'received' : (poTotals.approved > 0 ? 'partially_received' : po.status);
  db.prepare('UPDATE purchase_orders SET status = ? WHERE id = ?').run(newPoStatus, poId);

  logAudit({
    entityType: 'goods_receipt',
    entityId: grId,
    action: 'GOODS_RECEIPT_INSPECTION',
    summary: `Processed ${grnNumber} for ${po.po_number}: status=${overallStatus}. Non-compliant items blocked from stock (${createdNCRs.length} NCR).`,
    user: req.user
  });

  if (createdNCRs.length > 0) {
    createNotification({
      targetRole: 'workshop_manager',
      title: `Non-Conformity Raised: ${createdNCRs.map((n) => n.ncr_number).join(', ')}`,
      message: `${po.po_number} delivery had non-compliant items quarantined from inventory.`,
      type: 'alert'
    });
  }

  res.status(201).json({
    goodsReceipt: db.prepare('SELECT * FROM goods_receipts WHERE id = ?').get(grId),
    ncrs: createdNCRs
  });
});

// Non-Conformity Reports list, evidence upload & return tracking
procurementRouter.get('/ncrs', requireAuth, (_req, res) => {
  const ncrs = db.prepare(`
    SELECT n.*, gr.receipt_number, po.po_number, s.name AS supplier_name,
      poi.part_ref, poi.description AS part_description, u.full_name AS reported_by_name
    FROM non_conformity_reports n
    JOIN goods_receipts gr ON gr.id = n.goods_receipt_id
    JOIN purchase_order_items poi ON poi.id = n.po_item_id
    JOIN purchase_orders po ON po.id = poi.purchase_order_id
    JOIN suppliers s ON s.id = n.supplier_id
    LEFT JOIN users u ON u.id = n.reported_by
    ORDER BY n.id DESC
  `).all();
  res.json({ ncrs });
});

procurementRouter.put('/ncrs/:id', requireAuth, requireRole('inventory_manager', 'workshop_manager'), upload.single('evidence_file'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM non_conformity_reports WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'NCR not found' });

  const { disposition, status, return_date, return_tracking_ref, evidence_notes } = req.body;
  const evidencePath = req.file ? `/uploads/${path.basename(req.file.path)}` : existing.evidence_file_path;

  db.prepare(`
    UPDATE non_conformity_reports
    SET disposition = ?, status = ?, return_date = ?, return_tracking_ref = ?, evidence_notes = ?, evidence_file_path = ?
    WHERE id = ?
  `).run(
    disposition ?? existing.disposition,
    status ?? existing.status,
    return_date !== undefined ? return_date : existing.return_date,
    return_tracking_ref !== undefined ? return_tracking_ref : existing.return_tracking_ref,
    evidence_notes !== undefined ? evidence_notes : existing.evidence_notes,
    evidencePath,
    id
  );

  logAudit({
    entityType: 'ncr',
    entityId: id,
    action: 'NCR_UPDATED',
    summary: `Updated ${existing.ncr_number}: disposition=${disposition ?? existing.disposition}, status=${status ?? existing.status}.`,
    user: req.user
  });
  res.json({ ncr: db.prepare('SELECT * FROM non_conformity_reports WHERE id = ?').get(id) });
});
