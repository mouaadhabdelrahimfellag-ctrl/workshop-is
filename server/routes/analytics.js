import { Router } from 'express';
import { db, getSetting, logAudit } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';

export const analyticsRouter = Router();

// Workshop Manager KPIs & Financial/Operational Analytics
analyticsRouter.get('/analytics/overview', requireAuth, (req, res) => {
  const { start_date = '2026-01-01', end_date = '2026-12-31' } = req.query;

  // 1. Vehicles repaired in period (completed or ready_for_pickup)
  const repairedRow = db.prepare(`
    SELECT COUNT(*) AS cnt FROM repair_files
    WHERE status IN ('ready_for_pickup', 'completed')
      AND arrival_date BETWEEN ? AND ?
  `).get(start_date, end_date);

  const activeRepairsRow = db.prepare(`
    SELECT COUNT(*) AS cnt FROM repair_files WHERE status NOT IN ('completed', 'cancelled')
  `).get();

  // 2. Revenue generated in period (net of credit notes)
  const revRow = db.prepare(`
    SELECT COALESCE(SUM(total_amount - credit_note_total), 0) AS net_revenue,
           COALESCE(SUM(amount_paid), 0) AS cash_collected,
           COALESCE(SUM(balance_due), 0) AS outstanding_balance
    FROM invoices
    WHERE issue_date BETWEEN ? AND ?
  `).get(start_date, end_date);

  // 3. Cost of spare parts consumed in period
  const partsCostRow = db.prepare(`
    SELECT COALESCE(SUM(sm.quantity * ii.purchase_price), 0) AS parts_cost
    FROM stock_movements sm
    JOIN inventory_items ii ON ii.id = sm.inventory_item_id
    WHERE sm.movement_type = 'outgoing'
      AND sm.movement_date BETWEEN ? AND ?
  `).get(start_date, end_date);

  // Procurement spend in period
  const procSpendRow = db.prepare(`
    SELECT COALESCE(SUM(total_amount), 0) AS procurement_spend
    FROM purchase_orders
    WHERE order_date BETWEEN ? AND ?
  `).get(start_date, end_date);

  // 4. Average repair turnaround time (hours between arrival_date and technical_closed_at)
  const turnaroundRow = db.prepare(`
    SELECT AVG((julianday(COALESCE(technical_closed_at, returned_at)) - julianday(arrival_date)) * 24) AS avg_hours
    FROM repair_files
    WHERE technical_closed_at IS NOT NULL
      AND arrival_date BETWEEN ? AND ?
  `).get(start_date, end_date);

  // 5. Return rate with similar faults (within configured window days)
  const windowDays = Number(getSetting('return_fault_window_days', '90'));
  const allVehicleRepairs = db.prepare(`
    SELECT id, vehicle_id, fault_category, arrival_date
    FROM repair_files
    WHERE status != 'cancelled'
    ORDER BY vehicle_id, arrival_date ASC
  `).all();

  let repeatFaultCount = 0;
  const totalRepairsCount = allVehicleRepairs.length;
  for (let i = 1; i < allVehicleRepairs.length; i++) {
    const prev = allVehicleRepairs[i - 1];
    const curr = allVehicleRepairs[i];
    if (prev.vehicle_id === curr.vehicle_id && prev.fault_category === curr.fault_category) {
      const diffDays = (new Date(curr.arrival_date) - new Date(prev.arrival_date)) / 86400000;
      if (diffDays <= windowDays) repeatFaultCount++;
    }
  }
  const returnFaultRate = totalRepairsCount > 0 ? Number(((repeatFaultCount / totalRepairsCount) * 100).toFixed(1)) : 0;

  // 6. Monthly performance comparison (revenue vs parts cost vs labor cost)
  const monthlyMap = new Map();
  const invMonths = db.prepare(`
    SELECT strftime('%Y-%m', issue_date) AS month,
           SUM(total_amount - credit_note_total) AS revenue,
           COUNT(*) AS invoice_count
    FROM invoices
    WHERE issue_date BETWEEN ? AND ?
    GROUP BY month
  `).all(start_date, end_date);

  for (const r of invMonths) {
    monthlyMap.set(r.month, { month: r.month, revenue: Number(r.revenue.toFixed(2)), parts_cost: 0, procurement_cost: 0, repairs_count: 0 });
  }

  const partMonths = db.prepare(`
    SELECT strftime('%Y-%m', sm.movement_date) AS month,
           SUM(sm.quantity * ii.purchase_price) AS parts_cost
    FROM stock_movements sm
    JOIN inventory_items ii ON ii.id = sm.inventory_item_id
    WHERE sm.movement_type = 'outgoing' AND sm.movement_date BETWEEN ? AND ?
    GROUP BY month
  `).all(start_date, end_date);

  for (const r of partMonths) {
    const entry = monthlyMap.get(r.month) || { month: r.month, revenue: 0, parts_cost: 0, procurement_cost: 0, repairs_count: 0 };
    entry.parts_cost = Number(r.parts_cost.toFixed(2));
    monthlyMap.set(r.month, entry);
  }

  const poMonths = db.prepare(`
    SELECT strftime('%Y-%m', order_date) AS month, SUM(total_amount) AS proc_cost
    FROM purchase_orders WHERE order_date BETWEEN ? AND ? GROUP BY month
  `).all(start_date, end_date);
  for (const r of poMonths) {
    const entry = monthlyMap.get(r.month) || { month: r.month, revenue: 0, parts_cost: 0, procurement_cost: 0, repairs_count: 0 };
    entry.procurement_cost = Number(r.proc_cost.toFixed(2));
    monthlyMap.set(r.month, entry);
  }

  const rfMonths = db.prepare(`
    SELECT strftime('%Y-%m', arrival_date) AS month, COUNT(*) AS cnt
    FROM repair_files WHERE arrival_date BETWEEN ? AND ? GROUP BY month
  `).all(start_date, end_date);
  for (const r of rfMonths) {
    const entry = monthlyMap.get(r.month) || { month: r.month, revenue: 0, parts_cost: 0, procurement_cost: 0, repairs_count: 0 };
    entry.repairs_count = r.cnt;
    monthlyMap.set(r.month, entry);
  }

  const monthlyComparison = Array.from(monthlyMap.values()).sort((a, b) => a.month.localeCompare(b.month));

  // 7. Most costly repair operations (by parts cost + labor cost)
  const costlyRepairs = db.prepare(`
    SELECT rf.id, rf.reference_number, rf.fault_category, rf.status, rf.arrival_date,
      v.make, v.model, v.registration_or_serial,
      c.first_name || ' ' || c.last_name AS customer_name,
      COALESCE((SELECT SUM(ro.working_time_hours) FROM repair_operations ro WHERE ro.repair_file_id = rf.id), 0) AS labor_hours,
      COALESCE((SELECT SUM(ro.working_time_hours) * COALESCE(u.hourly_rate, 95) FROM repair_operations ro LEFT JOIN users u ON u.id = ro.mechanic_id WHERE ro.repair_file_id = rf.id), 0) AS labor_cost,
      COALESCE((SELECT SUM(sm.quantity * ii.purchase_price) FROM stock_movements sm JOIN inventory_items ii ON ii.id = sm.inventory_item_id WHERE sm.repair_file_id = rf.id AND sm.movement_type = 'outgoing'), 0) AS parts_cost,
      COALESCE((SELECT q.total_amount FROM quotations q WHERE q.repair_file_id = rf.id ORDER BY q.id DESC LIMIT 1), 0) AS quoted_total
    FROM repair_files rf
    JOIN vehicles v ON v.id = rf.vehicle_id
    JOIN customers c ON c.id = rf.customer_id
    WHERE rf.arrival_date BETWEEN ? AND ?
  `).all(start_date, end_date).map((row) => ({
    ...row,
    total_operational_cost: Number((row.labor_cost + row.parts_cost).toFixed(2))
  })).sort((a, b) => Math.max(b.total_operational_cost, b.quoted_total) - Math.max(a.total_operational_cost, a.quoted_total)).slice(0, 6);

  // Status breakdown
  const statusBreakdown = db.prepare(`
    SELECT status, COUNT(*) AS count FROM repair_files GROUP BY status
  `).all();

  res.json({
    kpis: {
      vehicles_repaired: repairedRow.cnt,
      active_repairs: activeRepairsRow.cnt,
      revenue_generated: Number(revRow.net_revenue.toFixed(2)),
      cash_collected: Number(revRow.cash_collected.toFixed(2)),
      outstanding_balance: Number(revRow.outstanding_balance.toFixed(2)),
      parts_consumed_cost: Number(partsCostRow.parts_cost.toFixed(2)),
      procurement_spend: Number(procSpendRow.procurement_spend.toFixed(2)),
      avg_turnaround_hours: turnaroundRow.avg_hours ? Number(turnaroundRow.avg_hours.toFixed(1)) : 0,
      repeat_fault_count: repeatFaultCount,
      return_fault_rate_pct: returnFaultRate
    },
    monthlyComparison,
    costlyRepairs,
    statusBreakdown
  });
});

// Workshop Scheduling Resources: Mechanics & Bays
analyticsRouter.get('/resources', requireAuth, (_req, res) => {
  const mechanics = db.prepare(`
    SELECT u.id, u.full_name, u.email, u.specialty, u.hourly_rate, u.phone,
      (SELECT COUNT(*) FROM repair_files rf WHERE rf.assigned_mechanic_id = u.id AND rf.status NOT IN ('completed', 'cancelled')) AS active_jobs
    FROM users u WHERE u.role = 'mechanic' ORDER BY u.full_name ASC
  `).all();
  const bays = db.prepare(`
    SELECT b.*,
      (SELECT rf.reference_number FROM repair_files rf WHERE rf.bay_id = b.id AND rf.status IN ('diagnostic', 'in_progress', 'inspection_pending') ORDER BY rf.id DESC LIMIT 1) AS current_repair_ref
    FROM bays_equipment b ORDER BY b.id ASC
  `).all();
  res.json({ mechanics, bays });
});

// Workshop Settings
analyticsRouter.get('/settings', requireAuth, (_req, res) => {
  const rows = db.prepare('SELECT key, value FROM workshop_settings').all();
  const settings = {};
  for (const r of rows) settings[r.key] = r.value;
  res.json({ settings });
});

analyticsRouter.put('/settings', requireAuth, requireRole('workshop_manager'), (req, res) => {
  const stmt = db.prepare('INSERT OR REPLACE INTO workshop_settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(req.body)) {
    stmt.run(k, String(v));
  }
  logAudit({
    entityType: 'settings',
    entityId: 1,
    action: 'SETTINGS_UPDATED',
    summary: `Updated workshop configuration settings.`,
    newValues: req.body,
    user: req.user
  });
  res.json({ ok: true });
});

// Notifications for current user / role
analyticsRouter.get('/notifications', requireAuth, (req, res) => {
  let rows;
  if (req.user.role === 'customer') {
    rows = db.prepare(`
      SELECT * FROM notifications
      WHERE customer_id = ? OR user_id = ?
      ORDER BY id DESC LIMIT 40
    `).all(req.user.customer_id, req.user.id);
  } else {
    rows = db.prepare(`
      SELECT * FROM notifications
      WHERE user_id = ? OR target_role = ?
      ORDER BY id DESC LIMIT 40
    `).all(req.user.id, req.user.role);
  }
  res.json({ notifications: rows, unreadCount: rows.filter((n) => !n.is_read).length });
});

analyticsRouter.post('/notifications/read-all', requireAuth, (req, res) => {
  if (req.user.role === 'customer') {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE customer_id = ? OR user_id = ?').run(req.user.customer_id, req.user.id);
  } else {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ? OR target_role = ?').run(req.user.id, req.user.role);
  }
  res.json({ ok: true });
});

// Audit Trail
analyticsRouter.get('/audit-logs', requireAuth, requireRole('workshop_manager', 'inventory_manager', 'mechanic'), (req, res) => {
  const { q = '', repair_file_id } = req.query;
  const term = `%${q.trim()}%`;
  let sql = `
    SELECT al.*, rf.reference_number AS repair_ref
    FROM audit_logs al
    LEFT JOIN repair_files rf ON rf.id = al.repair_file_id
    WHERE (al.summary LIKE ? OR al.action LIKE ? OR al.user_name LIKE ? OR COALESCE(rf.reference_number, '') LIKE ?)
  `;
  const params = [term, term, term, term];
  if (repair_file_id) {
    sql += ' AND al.repair_file_id = ?';
    params.push(Number(repair_file_id));
  }
  sql += ' ORDER BY al.id DESC LIMIT 150';
  res.json({ logs: db.prepare(sql).all(...params) });
});
