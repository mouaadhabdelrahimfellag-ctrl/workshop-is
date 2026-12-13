import { Router } from 'express';
import { db, nextCode, logAudit, createNotification } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';

export const inventoryRouter = Router();

// List inventory items with auto-computed flags (low_stock, expired, expiring_soon, total_value)
inventoryRouter.get('/inventory', requireAuth, (req, res) => {
  const { category, filter, q = '' } = req.query;
  const term = `%${q.trim()}%`;
  let sql = `
    SELECT * FROM inventory_items
    WHERE (code LIKE ? OR description LIKE ? OR brand LIKE ? OR manufacturer_ref LIKE ? OR storage_location LIKE ?)
  `;
  const params = [term, term, term, term, term];
  if (category) {
    sql += ' AND category = ?';
    params.push(category);
  }
  sql += ' ORDER BY code ASC';

  const now = new Date();
  const soonCutoff = new Date(now.getTime() + 45 * 86400000).toISOString().slice(0, 10);
  const todayStr = now.toISOString().slice(0, 10);

  let items = db.prepare(sql).all(...params).map((item) => {
    const stockValue = Number((item.available_quantity * item.purchase_price).toFixed(2));
    const isLowStock = item.available_quantity <= item.minimum_stock_level;
    const isExpired = Boolean(item.expiry_date && item.expiry_date < todayStr);
    const isExpiringSoon = Boolean(item.expiry_date && !isExpired && item.expiry_date <= soonCutoff);
    return {
      ...item,
      stock_value: stockValue,
      is_low_stock: isLowStock,
      is_expired: isExpired,
      is_expiring_soon: isExpiringSoon
    };
  });

  if (filter === 'low_stock') items = items.filter((i) => i.is_low_stock);
  else if (filter === 'expiring') items = items.filter((i) => i.is_expired || i.is_expiring_soon);

  const summary = {
    total_items: items.length,
    total_inventory_value: Number(items.reduce((acc, it) => acc + it.stock_value, 0).toFixed(2)),
    low_stock_count: items.filter((i) => i.is_low_stock).length,
    expired_count: items.filter((i) => i.is_expired).length,
    expiring_soon_count: items.filter((i) => i.is_expiring_soon).length
  };

  res.json({ items, summary });
});

inventoryRouter.post('/inventory', requireAuth, requireRole('inventory_manager', 'workshop_manager'), (req, res) => {
  const {
    description,
    category = 'spare_part',
    brand,
    manufacturer_ref,
    country_of_origin,
    storage_location,
    available_quantity = 0,
    minimum_stock_level = 0,
    unit = 'pcs',
    purchase_price = 0,
    selling_price = 0,
    expiry_date = null,
    batch_number = '',
    warranty_period_months = 0
  } = req.body;

  if (!description || !brand || !manufacturer_ref || !country_of_origin || !storage_location) {
    return res.status(400).json({ error: 'description, brand, manufacturer_ref, country_of_origin, and storage_location are required' });
  }

  const prefix = category === 'consumable' ? 'CON' : category === 'tool' ? 'TOL' : 'PRT';
  const code = req.body.code || nextCode(prefix, 'inventory_items', 'code');

  const result = db.prepare(`
    INSERT INTO inventory_items (
      code, description, category, brand, manufacturer_ref, country_of_origin, storage_location,
      available_quantity, minimum_stock_level, unit, purchase_price, selling_price,
      expiry_date, batch_number, warranty_period_months
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    code, description.trim(), category, brand.trim(), manufacturer_ref.trim(),
    country_of_origin.trim(), storage_location.trim(), Number(available_quantity),
    Number(minimum_stock_level), unit, Number(purchase_price), Number(selling_price),
    expiry_date || null, batch_number, Number(warranty_period_months)
  );

  const item = db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(result.lastInsertRowid);
  if (Number(available_quantity) > 0) {
    db.prepare(`
      INSERT INTO stock_movements (inventory_item_id, movement_type, quantity, movement_date, reason, batch_number, performed_by, notes)
      VALUES (?, 'incoming', ?, ?, 'Initial stock registration', ?, ?, 'Created item with opening balance')
    `).run(item.id, Number(available_quantity), new Date().toISOString().slice(0, 10), batch_number, req.user.id);
  }

  logAudit({
    entityType: 'inventory_item',
    entityId: item.id,
    action: 'CREATE',
    summary: `Added inventory item ${item.code} (${item.description})`,
    newValues: item,
    user: req.user
  });
  res.status(201).json({ item });
});

inventoryRouter.put('/inventory/:id', requireAuth, requireRole('inventory_manager', 'workshop_manager'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Inventory item not found' });

  const fields = [
    'description', 'category', 'brand', 'manufacturer_ref', 'country_of_origin',
    'storage_location', 'minimum_stock_level', 'unit', 'purchase_price', 'selling_price',
    'expiry_date', 'batch_number', 'warranty_period_months'
  ];
  const updatedValues = {};
  for (const f of fields) {
    updatedValues[f] = req.body[f] !== undefined ? req.body[f] : existing[f];
  }

  db.prepare(`
    UPDATE inventory_items
    SET description = ?, category = ?, brand = ?, manufacturer_ref = ?, country_of_origin = ?,
        storage_location = ?, minimum_stock_level = ?, unit = ?, purchase_price = ?, selling_price = ?,
        expiry_date = ?, batch_number = ?, warranty_period_months = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    updatedValues.description, updatedValues.category, updatedValues.brand, updatedValues.manufacturer_ref,
    updatedValues.country_of_origin, updatedValues.storage_location, Number(updatedValues.minimum_stock_level),
    updatedValues.unit, Number(updatedValues.purchase_price), Number(updatedValues.selling_price),
    updatedValues.expiry_date || null, updatedValues.batch_number, Number(updatedValues.warranty_period_months), id
  );

  res.json({ item: db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(id) });
});

// Stock movements list + manual adjustment/outgoing
inventoryRouter.get('/stock-movements', requireAuth, (req, res) => {
  const { item_id, repair_file_id } = req.query;
  let sql = `
    SELECT sm.*, ii.code AS item_code, ii.description AS item_description, ii.unit,
      rf.reference_number AS repair_ref, u.full_name AS performed_by_name
    FROM stock_movements sm
    JOIN inventory_items ii ON ii.id = sm.inventory_item_id
    LEFT JOIN repair_files rf ON rf.id = sm.repair_file_id
    LEFT JOIN users u ON u.id = sm.performed_by
    WHERE 1=1
  `;
  const params = [];
  if (item_id) {
    sql += ' AND sm.inventory_item_id = ?';
    params.push(Number(item_id));
  }
  if (repair_file_id) {
    sql += ' AND sm.repair_file_id = ?';
    params.push(Number(repair_file_id));
  }
  sql += ' ORDER BY sm.id DESC LIMIT 200';
  res.json({ movements: db.prepare(sql).all(...params) });
});

inventoryRouter.post('/stock-movements', requireAuth, requireRole('inventory_manager', 'workshop_manager'), (req, res) => {
  const { inventory_item_id, movement_type, quantity, reason, repair_file_id = null, batch_number = '', notes = '' } = req.body;
  const item = db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(Number(inventory_item_id));
  if (!item) return res.status(404).json({ error: 'Inventory item not found' });

  const qty = Number(quantity);
  if (!qty || qty <= 0 || !reason) {
    return res.status(400).json({ error: 'Positive quantity and reason are required' });
  }
  if (movement_type === 'outgoing' && item.available_quantity < qty) {
    return res.status(400).json({ error: `Insufficient stock: ${item.available_quantity} ${item.unit} available.` });
  }

  const delta = movement_type === 'outgoing' ? -qty : qty;
  db.prepare(`UPDATE inventory_items SET available_quantity = available_quantity + ?, updated_at = datetime('now') WHERE id = ?`).run(delta, item.id);

  const movRes = db.prepare(`
    INSERT INTO stock_movements (inventory_item_id, movement_type, quantity, movement_date, reason, repair_file_id, batch_number, performed_by, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    item.id, movement_type, qty, new Date().toISOString().slice(0, 10),
    reason, repair_file_id ? Number(repair_file_id) : null, batch_number || item.batch_number, req.user.id, notes
  );

  logAudit({
    entityType: 'stock_movement',
    entityId: movRes.lastInsertRowid,
    repairFileId: repair_file_id ? Number(repair_file_id) : null,
    action: `STOCK_${movement_type.toUpperCase()}`,
    summary: `${movement_type} ${qty} ${item.unit} of ${item.code} (${reason})`,
    user: req.user
  });

  res.status(201).json({ movement: db.prepare('SELECT * FROM stock_movements WHERE id = ?').get(movRes.lastInsertRowid) });
});

// Mechanic Part Requests
inventoryRouter.get('/part-requests', requireAuth, (req, res) => {
  const requests = db.prepare(`
    SELECT pr.*, rf.reference_number AS repair_ref, v.make, v.model, v.registration_or_serial,
      u.full_name AS mechanic_name, h.full_name AS handled_by_name,
      ii.code AS part_code, ii.available_quantity, ii.unit, ii.purchase_price
    FROM part_requests pr
    JOIN repair_files rf ON rf.id = pr.repair_file_id
    JOIN vehicles v ON v.id = rf.vehicle_id
    JOIN users u ON u.id = pr.mechanic_id
    LEFT JOIN users h ON h.id = pr.handled_by
    LEFT JOIN inventory_items ii ON ii.id = pr.inventory_item_id
    ORDER BY pr.id DESC
  `).all();
  res.json({ partRequests: requests });
});

inventoryRouter.post('/part-requests', requireAuth, requireRole('mechanic', 'workshop_manager'), (req, res) => {
  const { repair_file_id, inventory_item_id = null, requested_part_name, quantity_requested, urgency = 'normal', notes = '' } = req.body;
  if (!repair_file_id || !quantity_requested) {
    return res.status(400).json({ error: 'repair_file_id and quantity_requested are required' });
  }
  let partName = requested_part_name;
  if (inventory_item_id) {
    const item = db.prepare('SELECT description FROM inventory_items WHERE id = ?').get(Number(inventory_item_id));
    if (item && !partName) partName = item.description;
  }
  if (!partName) return res.status(400).json({ error: 'requested_part_name or valid inventory_item_id is required' });

  const reqNo = nextCode('PRQ-2026', 'part_requests', 'request_number');
  const r = db.prepare(`
    INSERT INTO part_requests (request_number, repair_file_id, mechanic_id, inventory_item_id, requested_part_name, quantity_requested, urgency, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(reqNo, Number(repair_file_id), req.user.id, inventory_item_id ? Number(inventory_item_id) : null, partName, Number(quantity_requested), urgency, notes);

  const pr = db.prepare('SELECT * FROM part_requests WHERE id = ?').get(r.lastInsertRowid);
  logAudit({
    entityType: 'part_request',
    entityId: pr.id,
    repairFileId: pr.repair_file_id,
    action: 'PART_REQUESTED',
    summary: `Mechanic requested ${pr.quantity_requested}x ${pr.requested_part_name} (${pr.request_number})`,
    user: req.user
  });
  createNotification({
    targetRole: 'inventory_manager',
    repairFileId: pr.repair_file_id,
    title: `Part Request: ${pr.request_number}`,
    message: `${req.user.full_name} requested ${pr.quantity_requested}x ${pr.requested_part_name}.`,
    type: urgency === 'urgent' ? 'alert' : 'info'
  });

  res.status(201).json({ partRequest: pr });
});

// Inventory Manager fulfills a part request (issues from stock OR converts to purchase requisition)
inventoryRouter.post('/part-requests/:id/handle', requireAuth, requireRole('inventory_manager', 'workshop_manager'), (req, res) => {
  const id = Number(req.params.id);
  const { action, estimated_unit_cost = 0, requires_tender = false, justification = '' } = req.body; // 'issue' | 'requisition' | 'reject'
  const pr = db.prepare('SELECT * FROM part_requests WHERE id = ?').get(id);
  if (!pr) return res.status(404).json({ error: 'Part request not found' });

  if (action === 'issue') {
    if (!pr.inventory_item_id) {
      return res.status(400).json({ error: 'Cannot issue directly: no inventory item linked. Prepare a purchase requisition instead.' });
    }
    const item = db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(pr.inventory_item_id);
    if (!item || item.available_quantity < pr.quantity_requested) {
      return res.status(400).json({ error: `Insufficient stock (${item ? item.available_quantity : 0} available). Prepare a purchase requisition instead.` });
    }
    db.prepare(`UPDATE inventory_items SET available_quantity = available_quantity - ?, updated_at = datetime('now') WHERE id = ?`).run(pr.quantity_requested, item.id);
    db.prepare(`
      INSERT INTO stock_movements (inventory_item_id, movement_type, quantity, movement_date, reason, repair_file_id, batch_number, performed_by, notes)
      VALUES (?, 'outgoing', ?, ?, ?, ?, ?, ?, ?)
    `).run(item.id, pr.quantity_requested, new Date().toISOString().slice(0, 10), `Issued for ${pr.request_number}`, pr.repair_file_id, item.batch_number, req.user.id, `Fulfilled mechanic request`);

    db.prepare(`UPDATE part_requests SET status = 'issued', quantity_issued = ?, handled_by = ?, handled_at = datetime('now') WHERE id = ?`).run(pr.quantity_requested, req.user.id, id);

    logAudit({
      entityType: 'part_request',
      entityId: id,
      repairFileId: pr.repair_file_id,
      action: 'PART_ISSUED',
      summary: `Issued ${pr.quantity_requested}x ${item.code} for ${pr.request_number}.`,
      user: req.user
    });
    createNotification({
      userId: pr.mechanic_id,
      repairFileId: pr.repair_file_id,
      title: `Parts Issued: ${pr.request_number}`,
      message: `${pr.quantity_requested}x ${pr.requested_part_name} issued from inventory.`,
      type: 'success'
    });
    return res.json({ partRequest: db.prepare('SELECT * FROM part_requests WHERE id = ?').get(id) });
  }

  if (action === 'requisition') {
    const reqNum = nextCode('REQ-2026', 'purchase_requisitions', 'requisition_number');
    const r = db.prepare(`
      INSERT INTO purchase_requisitions (
        requisition_number, part_request_id, inventory_item_id, item_description,
        quantity_needed, estimated_unit_cost, justification, requires_tender, prepared_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      reqNum,
      pr.id,
      pr.inventory_item_id,
      pr.requested_part_name,
      pr.quantity_requested,
      Number(estimated_unit_cost),
      justification || `Required for mechanic request ${pr.request_number}`,
      requires_tender ? 1 : 0,
      req.user.id
    );
    db.prepare(`UPDATE part_requests SET status = 'out_of_stock_requisitioned', handled_by = ?, handled_at = datetime('now') WHERE id = ?`).run(req.user.id, id);

    createNotification({
      targetRole: 'workshop_manager',
      repairFileId: pr.repair_file_id,
      title: `Purchase Requisition: ${reqNum}`,
      message: `${reqNum} prepared for ${pr.quantity_requested}x ${pr.requested_part_name}; awaits authorization.`,
      type: 'info'
    });

    return res.json({
      partRequest: db.prepare('SELECT * FROM part_requests WHERE id = ?').get(id),
      requisition: db.prepare('SELECT * FROM purchase_requisitions WHERE id = ?').get(r.lastInsertRowid)
    });
  }

  db.prepare(`UPDATE part_requests SET status = 'rejected', handled_by = ?, handled_at = datetime('now') WHERE id = ?`).run(req.user.id, id);
  res.json({ partRequest: db.prepare('SELECT * FROM part_requests WHERE id = ?').get(id) });
});
