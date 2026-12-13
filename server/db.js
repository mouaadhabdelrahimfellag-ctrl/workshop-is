import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, 'data');
const uploadsDir = path.join(__dirname, 'uploads');

fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(uploadsDir, { recursive: true });

const dbPath = process.env.DB_PATH || path.join(dataDir, 'workshop.db');
const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS workshop_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_code TEXT UNIQUE NOT NULL,
      last_name TEXT NOT NULL,
      first_name TEXT NOT NULL,
      company_name TEXT DEFAULT '',
      address TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('customer', 'workshop_manager', 'mechanic', 'inventory_manager')),
      specialty TEXT DEFAULT '',
      hourly_rate REAL DEFAULT 85.0,
      customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
      phone TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS vehicles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      category TEXT NOT NULL CHECK (category IN ('motor_vehicle', 'heavy_equipment')),
      registration_or_serial TEXT UNIQUE NOT NULL,
      make TEXT NOT NULL,
      model TEXT NOT NULL,
      year INTEGER NOT NULL,
      usage_value REAL NOT NULL DEFAULT 0,
      usage_unit TEXT NOT NULL CHECK (usage_unit IN ('km', 'hours')),
      fuel_type TEXT NOT NULL,
      technical_specs TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS bays_equipment (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      bay_type TEXT NOT NULL,
      capacity_tons REAL DEFAULT 5,
      status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'occupied', 'maintenance'))
    );

    CREATE TABLE IF NOT EXISTS repair_files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reference_number TEXT UNIQUE NOT NULL,
      vehicle_id INTEGER NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      assigned_mechanic_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      arrival_date TEXT NOT NULL,
      reported_symptoms TEXT NOT NULL,
      requested_repairs TEXT NOT NULL,
      fault_category TEXT NOT NULL DEFAULT 'General',
      apparent_condition TEXT DEFAULT '',
      mileage_or_hours_at_arrival REAL DEFAULT 0,
      priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'urgent', 'critical')),
      status TEXT NOT NULL DEFAULT 'intake' CHECK (status IN (
        'intake', 'diagnostic', 'quoted', 'awaiting_manager_approval',
        'quote_approved', 'quote_rejected', 'in_progress',
        'inspection_pending', 'ready_for_pickup', 'completed', 'cancelled'
      )),
      diagnostic_notes TEXT DEFAULT '',
      diagnostic_fault_codes TEXT DEFAULT '',
      estimated_hours REAL DEFAULT 0,
      scheduled_start TEXT DEFAULT NULL,
      scheduled_end TEXT DEFAULT NULL,
      bay_id INTEGER REFERENCES bays_equipment(id) ON DELETE SET NULL,
      technical_closed_at TEXT DEFAULT NULL,
      technical_closed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      returned_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS repair_attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      repair_file_id INTEGER NOT NULL REFERENCES repair_files(id) ON DELETE CASCADE,
      attachment_type TEXT NOT NULL CHECK (attachment_type IN ('photo', 'document', 'inspection_evidence')),
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      mime_type TEXT DEFAULT 'application/octet-stream',
      description TEXT DEFAULT '',
      uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS inventory_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('spare_part', 'consumable', 'tool')),
      brand TEXT NOT NULL,
      manufacturer_ref TEXT NOT NULL,
      country_of_origin TEXT NOT NULL,
      storage_location TEXT NOT NULL,
      available_quantity REAL NOT NULL DEFAULT 0,
      minimum_stock_level REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT 'pcs',
      purchase_price REAL NOT NULL DEFAULT 0,
      selling_price REAL NOT NULL DEFAULT 0,
      expiry_date TEXT DEFAULT NULL,
      batch_number TEXT DEFAULT '',
      warranty_period_months INTEGER DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS quotations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      quote_number TEXT UNIQUE NOT NULL,
      repair_file_id INTEGER NOT NULL REFERENCES repair_files(id) ON DELETE CASCADE,
      labor_hours REAL NOT NULL DEFAULT 0,
      labor_rate REAL NOT NULL DEFAULT 85,
      parts_estimate REAL NOT NULL DEFAULT 0,
      other_charges REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      tax_rate REAL NOT NULL DEFAULT 18,
      total_amount REAL NOT NULL DEFAULT 0,
      valid_until TEXT NOT NULL,
      notes TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN (
        'draft', 'pending_manager_approval', 'manager_approved',
        'sent_to_customer', 'accepted', 'rejected'
      )),
      requires_manager_approval INTEGER NOT NULL DEFAULT 0,
      manager_approved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      manager_approved_at TEXT DEFAULT NULL,
      customer_responded_at TEXT DEFAULT NULL,
      rejection_reason TEXT DEFAULT '',
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS quotation_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      quotation_id INTEGER NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
      item_type TEXT NOT NULL CHECK (item_type IN ('labor', 'part', 'service')),
      description TEXT NOT NULL,
      inventory_item_id INTEGER REFERENCES inventory_items(id) ON DELETE SET NULL,
      quantity REAL NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL DEFAULT 0,
      total_price REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS repair_operations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      repair_file_id INTEGER NOT NULL REFERENCES repair_files(id) ON DELETE CASCADE,
      mechanic_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      start_date TEXT NOT NULL,
      end_date TEXT DEFAULT NULL,
      working_time_hours REAL NOT NULL DEFAULT 0,
      operations_performed TEXT NOT NULL,
      test_results TEXT DEFAULT '',
      difficulties_encountered TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS final_inspections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      repair_file_id INTEGER NOT NULL REFERENCES repair_files(id) ON DELETE CASCADE,
      inspector_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      inspection_date TEXT NOT NULL,
      checklist_json TEXT NOT NULL,
      complies_with_specs INTEGER NOT NULL DEFAULT 0,
      remaining_defects TEXT DEFAULT '',
      overall_result TEXT NOT NULL CHECK (overall_result IN ('passed', 'failed')),
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      supplier_code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      contact_person TEXT DEFAULT '',
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT DEFAULT '',
      country TEXT DEFAULT '',
      specialties TEXT DEFAULT '',
      rating REAL DEFAULT 4.5,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS part_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_number TEXT UNIQUE NOT NULL,
      repair_file_id INTEGER NOT NULL REFERENCES repair_files(id) ON DELETE CASCADE,
      mechanic_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      inventory_item_id INTEGER REFERENCES inventory_items(id) ON DELETE SET NULL,
      requested_part_name TEXT NOT NULL,
      quantity_requested REAL NOT NULL,
      quantity_issued REAL NOT NULL DEFAULT 0,
      urgency TEXT NOT NULL DEFAULT 'normal' CHECK (urgency IN ('normal', 'urgent')),
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'issued', 'out_of_stock_requisitioned', 'rejected')),
      notes TEXT DEFAULT '',
      handled_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      handled_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS purchase_requisitions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requisition_number TEXT UNIQUE NOT NULL,
      part_request_id INTEGER REFERENCES part_requests(id) ON DELETE SET NULL,
      inventory_item_id INTEGER REFERENCES inventory_items(id) ON DELETE SET NULL,
      item_description TEXT NOT NULL,
      quantity_needed REAL NOT NULL,
      estimated_unit_cost REAL NOT NULL DEFAULT 0,
      justification TEXT NOT NULL,
      requires_tender INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending_authorization' CHECK (status IN (
        'pending_authorization', 'authorized', 'rejected', 'tendering', 'ordered', 'completed'
      )),
      prepared_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      authorized_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      authorized_at TEXT DEFAULT NULL,
      rejection_reason TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tenders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tender_number TEXT UNIQUE NOT NULL,
      requisition_id INTEGER NOT NULL REFERENCES purchase_requisitions(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      technical_specifications TEXT NOT NULL,
      submission_deadline TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'evaluating', 'awarded', 'cancelled')),
      awarded_bid_id INTEGER DEFAULT NULL,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tender_invited_suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tender_id INTEGER NOT NULL REFERENCES tenders(id) ON DELETE CASCADE,
      supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      invited_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(tender_id, supplier_id)
    );

    CREATE TABLE IF NOT EXISTS tender_bids (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tender_id INTEGER NOT NULL REFERENCES tenders(id) ON DELETE CASCADE,
      supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      proposed_unit_price REAL NOT NULL,
      total_price REAL NOT NULL,
      delivery_time_days INTEGER NOT NULL,
      warranty_months INTEGER NOT NULL DEFAULT 0,
      technical_compliance_notes TEXT DEFAULT '',
      received_date TEXT NOT NULL,
      validity_until TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'selected', 'rejected')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      po_number TEXT UNIQUE NOT NULL,
      requisition_id INTEGER REFERENCES purchase_requisitions(id) ON DELETE SET NULL,
      tender_bid_id INTEGER REFERENCES tender_bids(id) ON DELETE SET NULL,
      supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      order_date TEXT NOT NULL,
      expected_delivery_date TEXT NOT NULL,
      total_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ordered' CHECK (status IN ('ordered', 'in_transit', 'partially_received', 'received', 'closed')),
      authorized_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS purchase_order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      purchase_order_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
      inventory_item_id INTEGER REFERENCES inventory_items(id) ON DELETE SET NULL,
      part_ref TEXT NOT NULL,
      description TEXT NOT NULL,
      quantity_ordered REAL NOT NULL,
      quantity_received_approved REAL NOT NULL DEFAULT 0,
      quantity_rejected REAL NOT NULL DEFAULT 0,
      unit_price REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      inventory_item_id INTEGER NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
      movement_type TEXT NOT NULL CHECK (movement_type IN ('incoming', 'outgoing', 'adjustment')),
      quantity REAL NOT NULL,
      movement_date TEXT NOT NULL,
      reason TEXT NOT NULL,
      repair_file_id INTEGER REFERENCES repair_files(id) ON DELETE SET NULL,
      purchase_order_id INTEGER REFERENCES purchase_orders(id) ON DELETE SET NULL,
      batch_number TEXT DEFAULT '',
      performed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS goods_receipts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      receipt_number TEXT UNIQUE NOT NULL,
      purchase_order_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
      received_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      receipt_date TEXT NOT NULL,
      supplier_doc_ref TEXT NOT NULL,
      overall_status TEXT NOT NULL CHECK (overall_status IN ('approved', 'partial_ncr', 'rejected_ncr')),
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS goods_receipt_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      goods_receipt_id INTEGER NOT NULL REFERENCES goods_receipts(id) ON DELETE CASCADE,
      po_item_id INTEGER NOT NULL REFERENCES purchase_order_items(id) ON DELETE CASCADE,
      quantity_delivered REAL NOT NULL,
      quantity_approved REAL NOT NULL DEFAULT 0,
      quantity_non_compliant REAL NOT NULL DEFAULT 0,
      part_ref_verified INTEGER NOT NULL DEFAULT 1,
      physical_condition TEXT NOT NULL DEFAULT 'good' CHECK (physical_condition IN ('good', 'damaged', 'defective')),
      batch_number TEXT DEFAULT '',
      expiry_date TEXT DEFAULT NULL,
      conformity_cert_verified INTEGER NOT NULL DEFAULT 1,
      conformity_approved INTEGER NOT NULL DEFAULT 1,
      notes TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS non_conformity_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ncr_number TEXT UNIQUE NOT NULL,
      goods_receipt_id INTEGER NOT NULL REFERENCES goods_receipts(id) ON DELETE CASCADE,
      po_item_id INTEGER NOT NULL REFERENCES purchase_order_items(id) ON DELETE CASCADE,
      supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      defect_description TEXT NOT NULL,
      quantity_affected REAL NOT NULL,
      evidence_notes TEXT DEFAULT '',
      evidence_file_path TEXT DEFAULT '',
      disposition TEXT NOT NULL DEFAULT 'isolated_quarantine' CHECK (disposition IN ('isolated_quarantine', 'returned_to_supplier', 'replacement_requested')),
      return_date TEXT DEFAULT NULL,
      return_tracking_ref TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'returned', 'resolved')),
      reported_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_number TEXT UNIQUE NOT NULL,
      repair_file_id INTEGER NOT NULL REFERENCES repair_files(id) ON DELETE CASCADE,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      quotation_id INTEGER REFERENCES quotations(id) ON DELETE SET NULL,
      issue_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      subtotal REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      tax_rate REAL NOT NULL DEFAULT 18,
      tax_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      amount_paid REAL NOT NULL DEFAULT 0,
      credit_note_total REAL NOT NULL DEFAULT 0,
      balance_due REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('issued', 'partially_paid', 'paid', 'overdue', 'credited')),
      notes TEXT DEFAULT '',
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS invoice_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      item_type TEXT NOT NULL CHECK (item_type IN ('labor', 'part', 'service')),
      description TEXT NOT NULL,
      quantity REAL NOT NULL,
      unit_price REAL NOT NULL,
      total_price REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payment_number TEXT UNIQUE NOT NULL,
      invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      payment_date TEXT NOT NULL,
      amount REAL NOT NULL,
      payment_method TEXT NOT NULL CHECK (payment_method IN ('card', 'bank_transfer', 'cash', 'check')),
      reference TEXT DEFAULT '',
      recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS credit_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      credit_note_number TEXT UNIQUE NOT NULL,
      invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      issue_date TEXT NOT NULL,
      amount REAL NOT NULL,
      reason TEXT NOT NULL,
      issued_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_type TEXT NOT NULL,
      entity_id INTEGER NOT NULL,
      repair_file_id INTEGER REFERENCES repair_files(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      summary TEXT NOT NULL,
      old_values_json TEXT DEFAULT NULL,
      new_values_json TEXT DEFAULT NULL,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      user_name TEXT NOT NULL,
      user_role TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      customer_id INTEGER REFERENCES customers(id) ON DELETE CASCADE,
      target_role TEXT DEFAULT NULL,
      repair_file_id INTEGER REFERENCES repair_files(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'info' CHECK (type IN ('info', 'success', 'warning', 'alert')),
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

export function nextCode(prefix, table, column) {
  const row = db.prepare(`SELECT ${column} AS code FROM ${table} ORDER BY id DESC LIMIT 1`).get();
  if (!row || !row.code) {
    return `${prefix}-0001`;
  }
  const match = row.code.match(/(\d+)$/);
  const num = match ? parseInt(match[1], 10) + 1 : 1;
  return `${prefix}-${String(num).padStart(4, '0')}`;
}

export function getSetting(key, fallback = '') {
  const row = db.prepare('SELECT value FROM workshop_settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
}

export function logAudit({
  entityType,
  entityId,
  repairFileId = null,
  action,
  summary,
  oldValues = null,
  newValues = null,
  user
}) {
  db.prepare(`
    INSERT INTO audit_logs (entity_type, entity_id, repair_file_id, action, summary, old_values_json, new_values_json, user_id, user_name, user_role)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    entityType,
    entityId,
    repairFileId,
    action,
    summary,
    oldValues ? JSON.stringify(oldValues) : null,
    newValues ? JSON.stringify(newValues) : null,
    user?.id ?? null,
    user?.full_name ?? 'System',
    user?.role ?? 'system'
  );
}

export function createNotification({
  userId = null,
  customerId = null,
  targetRole = null,
  repairFileId = null,
  title,
  message,
  type = 'info'
}) {
  db.prepare(`
    INSERT INTO notifications (user_id, customer_id, target_role, repair_file_id, title, message, type)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(userId, customerId, targetRole, repairFileId, title, message, type);
}

export { db, uploadsDir };
