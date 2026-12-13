import { Router } from 'express';
import { db, nextCode, logAudit } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';

export const customersRouter = Router();

// List customers (staff sees all; customer sees own record)
customersRouter.get('/customers', requireAuth, (req, res) => {
  const { q = '' } = req.query;
  if (req.user.role === 'customer') {
    const cust = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.user.customer_id);
    return res.json({ customers: cust ? [cust] : [] });
  }
  const term = `%${q.trim()}%`;
  const customers = db.prepare(`
    SELECT c.*,
      (SELECT COUNT(*) FROM vehicles v WHERE v.customer_id = c.id) AS vehicle_count,
      (SELECT COUNT(*) FROM repair_files rf WHERE rf.customer_id = c.id) AS repair_count
    FROM customers c
    WHERE c.customer_code LIKE ? OR c.first_name LIKE ? OR c.last_name LIKE ? OR c.company_name LIKE ? OR c.email LIKE ? OR c.phone LIKE ?
    ORDER BY c.id DESC
  `).all(term, term, term, term, term, term);
  res.json({ customers });
});

customersRouter.get('/customers/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (req.user.role === 'customer' && req.user.customer_id !== id) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  if (!customer) return res.status(404).json({ error: 'Customer not found' });
  const vehicles = db.prepare('SELECT * FROM vehicles WHERE customer_id = ? ORDER BY id DESC').all(id);
  const repairs = db.prepare(`
    SELECT rf.*, v.registration_or_serial, v.make, v.model
    FROM repair_files rf
    JOIN vehicles v ON v.id = rf.vehicle_id
    WHERE rf.customer_id = ?
    ORDER BY rf.id DESC
  `).all(id);
  res.json({ customer, vehicles, repairs });
});

customersRouter.post('/customers', requireAuth, requireRole('workshop_manager', 'mechanic', 'inventory_manager'), (req, res) => {
  const { last_name, first_name, company_name = '', address, phone, email } = req.body;
  if (!last_name || !first_name || !address || !phone || !email) {
    return res.status(400).json({ error: 'last_name, first_name, address, phone, and email are required' });
  }
  const code = nextCode('CUST', 'customers', 'customer_code');
  const result = db.prepare(`
    INSERT INTO customers (customer_code, last_name, first_name, company_name, address, phone, email)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(code, last_name.trim(), first_name.trim(), company_name.trim(), address.trim(), phone.trim(), email.trim().toLowerCase());
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(result.lastInsertRowid);
  logAudit({
    entityType: 'customer',
    entityId: customer.id,
    action: 'CREATE',
    summary: `Created customer ${customer.customer_code} (${customer.first_name} ${customer.last_name})`,
    newValues: customer,
    user: req.user
  });
  res.status(201).json({ customer });
});

customersRouter.put('/customers/:id', requireAuth, requireRole('workshop_manager', 'customer'), (req, res) => {
  const id = Number(req.params.id);
  if (req.user.role === 'customer' && req.user.customer_id !== id) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const existing = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Customer not found' });
  const { last_name, first_name, company_name, address, phone, email } = req.body;
  db.prepare(`
    UPDATE customers
    SET last_name = ?, first_name = ?, company_name = ?, address = ?, phone = ?, email = ?
    WHERE id = ?
  `).run(
    last_name ?? existing.last_name,
    first_name ?? existing.first_name,
    company_name ?? existing.company_name,
    address ?? existing.address,
    phone ?? existing.phone,
    email ?? existing.email,
    id
  );
  const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  res.json({ customer: updated });
});

// Vehicles & Heavy Equipment
customersRouter.get('/vehicles', requireAuth, (req, res) => {
  const { q = '', customer_id } = req.query;
  const term = `%${q.trim()}%`;
  let sql = `
    SELECT v.*, c.first_name, c.last_name, c.company_name, c.customer_code,
      (SELECT COUNT(*) FROM repair_files rf WHERE rf.vehicle_id = v.id) AS repair_count
    FROM vehicles v
    JOIN customers c ON c.id = v.customer_id
    WHERE (v.registration_or_serial LIKE ? OR v.make LIKE ? OR v.model LIKE ? OR c.last_name LIKE ? OR c.company_name LIKE ?)
  `;
  const params = [term, term, term, term, term];
  if (req.user.role === 'customer') {
    sql += ' AND v.customer_id = ?';
    params.push(req.user.customer_id);
  } else if (customer_id) {
    sql += ' AND v.customer_id = ?';
    params.push(Number(customer_id));
  }
  sql += ' ORDER BY v.id DESC';
  const vehicles = db.prepare(sql).all(...params);
  res.json({ vehicles });
});

customersRouter.post('/vehicles', requireAuth, (req, res) => {
  const {
    customer_id,
    category = 'motor_vehicle',
    registration_or_serial,
    make,
    model,
    year,
    usage_value = 0,
    usage_unit = 'km',
    fuel_type,
    technical_specs = ''
  } = req.body;

  const targetCustomerId = req.user.role === 'customer' ? req.user.customer_id : Number(customer_id);
  if (!targetCustomerId || !registration_or_serial || !make || !model || !year || !fuel_type) {
    return res.status(400).json({ error: 'customer_id, registration_or_serial, make, model, year, and fuel_type are required' });
  }
  const dup = db.prepare('SELECT id FROM vehicles WHERE registration_or_serial = ?').get(registration_or_serial.trim());
  if (dup) {
    return res.status(409).json({ error: 'Registration or serial number already exists' });
  }
  const result = db.prepare(`
    INSERT INTO vehicles (customer_id, category, registration_or_serial, make, model, year, usage_value, usage_unit, fuel_type, technical_specs)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    targetCustomerId,
    category,
    registration_or_serial.trim().toUpperCase(),
    make.trim(),
    model.trim(),
    Number(year),
    Number(usage_value),
    usage_unit,
    fuel_type.trim(),
    technical_specs
  );
  const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(result.lastInsertRowid);
  logAudit({
    entityType: 'vehicle',
    entityId: vehicle.id,
    action: 'CREATE',
    summary: `Registered ${vehicle.category} ${vehicle.make} ${vehicle.model} (${vehicle.registration_or_serial})`,
    newValues: vehicle,
    user: req.user
  });
  res.status(201).json({ vehicle });
});

customersRouter.get('/vehicles/:id/history', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const vehicle = db.prepare(`
    SELECT v.*, c.first_name, c.last_name, c.company_name, c.customer_code, c.phone, c.email
    FROM vehicles v JOIN customers c ON c.id = v.customer_id
    WHERE v.id = ?
  `).get(id);
  if (!vehicle) return res.status(404).json({ error: 'Vehicle not found' });
  if (req.user.role === 'customer' && vehicle.customer_id !== req.user.customer_id) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const repairs = db.prepare(`
    SELECT rf.*, u.full_name AS mechanic_name,
      (SELECT COALESCE(SUM(ro.working_time_hours), 0) FROM repair_operations ro WHERE ro.repair_file_id = rf.id) AS total_hours,
      (SELECT i.total_amount FROM invoices i WHERE i.repair_file_id = rf.id ORDER BY i.id DESC LIMIT 1) AS invoiced_amount
    FROM repair_files rf
    LEFT JOIN users u ON u.id = rf.assigned_mechanic_id
    WHERE rf.vehicle_id = ?
    ORDER BY rf.arrival_date DESC, rf.id DESC
  `).all(id);
  res.json({ vehicle, repairs });
});
