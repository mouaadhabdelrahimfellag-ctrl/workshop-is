export type UserRole = 'customer' | 'workshop_manager' | 'mechanic' | 'inventory_manager';

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  specialty?: string;
  hourly_rate?: number;
  customer_id?: number | null;
  phone?: string;
}

export interface Customer {
  id: number;
  customer_code: string;
  last_name: string;
  first_name: string;
  company_name: string;
  address: string;
  phone: string;
  email: string;
  vehicle_count?: number;
  repair_count?: number;
  created_at: string;
}

export interface Vehicle {
  id: number;
  customer_id: number;
  category: 'motor_vehicle' | 'heavy_equipment';
  registration_or_serial: string;
  make: string;
  model: string;
  year: number;
  usage_value: number;
  usage_unit: 'km' | 'hours';
  fuel_type: string;
  technical_specs: string;
  first_name?: string;
  last_name?: string;
  company_name?: string;
  customer_code?: string;
  repair_count?: number;
}

export interface RepairFile {
  id: number;
  reference_number: string;
  vehicle_id: number;
  customer_id: number;
  assigned_mechanic_id: number | null;
  arrival_date: string;
  reported_symptoms: string;
  requested_repairs: string;
  fault_category: string;
  apparent_condition: string;
  mileage_or_hours_at_arrival: number;
  priority: 'normal' | 'urgent' | 'critical';
  status: string;
  diagnostic_notes: string;
  diagnostic_fault_codes: string;
  estimated_hours: number;
  scheduled_start: string | null;
  scheduled_end: string | null;
  bay_id: number | null;
  technical_closed_at: string | null;
  returned_at: string | null;
  registration_or_serial?: string;
  make?: string;
  model?: string;
  year?: number;
  vehicle_category?: string;
  usage_unit?: string;
  fuel_type?: string;
  technical_specs?: string;
  customer_code?: string;
  first_name?: string;
  last_name?: string;
  company_name?: string;
  customer_phone?: string;
  customer_email?: string;
  customer_address?: string;
  mechanic_name?: string;
  mechanic_specialty?: string;
  mechanic_hourly_rate?: number;
  bay_name?: string;
  latest_quote_status?: string;
  latest_quote_amount?: number;
  passed_inspections_count?: number;
  total_hours_logged?: number;
}

export interface QuotationItem {
  id?: number;
  item_type: 'labor' | 'part' | 'service';
  description: string;
  inventory_item_id?: number | null;
  quantity: number;
  unit_price: number;
  total_price: number;
}

export interface Quotation {
  id: number;
  quote_number: string;
  repair_file_id: number;
  labor_hours: number;
  labor_rate: number;
  parts_estimate: number;
  other_charges: number;
  discount_amount: number;
  tax_rate: number;
  total_amount: number;
  valid_until: string;
  notes: string;
  status: string;
  requires_manager_approval: number;
  manager_approver_name?: string;
  manager_approved_at?: string;
  rejection_reason?: string;
  created_at: string;
  items?: QuotationItem[];
}

export interface InventoryItem {
  id: number;
  code: string;
  description: string;
  category: 'spare_part' | 'consumable' | 'tool';
  brand: string;
  manufacturer_ref: string;
  country_of_origin: string;
  storage_location: string;
  available_quantity: number;
  minimum_stock_level: number;
  unit: string;
  purchase_price: number;
  selling_price: number;
  expiry_date: string | null;
  batch_number: string;
  warranty_period_months: number;
  stock_value?: number;
  is_low_stock?: boolean;
  is_expired?: boolean;
  is_expiring_soon?: boolean;
}

export interface PartRequest {
  id: number;
  request_number: string;
  repair_file_id: number;
  repair_ref?: string;
  make?: string;
  model?: string;
  registration_or_serial?: string;
  mechanic_name?: string;
  inventory_item_id: number | null;
  part_code?: string;
  available_quantity?: number;
  unit?: string;
  requested_part_name: string;
  quantity_requested: number;
  quantity_issued: number;
  urgency: 'normal' | 'urgent';
  status: string;
  notes: string;
  created_at: string;
}

export interface Supplier {
  id: number;
  supplier_code: string;
  name: string;
  contact_person: string;
  email: string;
  phone: string;
  address: string;
  country: string;
  specialties: string;
  rating: number;
}

export interface PurchaseRequisition {
  id: number;
  requisition_number: string;
  part_request_id: number | null;
  part_request_number?: string;
  inventory_item_id: number | null;
  item_code?: string;
  item_description: string;
  quantity_needed: number;
  estimated_unit_cost: number;
  justification: string;
  requires_tender: number;
  status: string;
  prepared_by_name?: string;
  authorized_by_name?: string;
  rejection_reason?: string;
  created_at: string;
}

export interface TenderBid {
  id: number;
  tender_id: number;
  supplier_id: number;
  supplier_name?: string;
  supplier_code?: string;
  supplier_country?: string;
  supplier_rating?: number;
  proposed_unit_price: number;
  total_price: number;
  delivery_time_days: number;
  warranty_months: number;
  technical_compliance_notes: string;
  received_date: string;
  validity_until: string;
  status: string;
}

export interface Tender {
  id: number;
  tender_number: string;
  requisition_id: number;
  requisition_number?: string;
  item_description?: string;
  quantity_needed?: number;
  title: string;
  technical_specifications: string;
  submission_deadline: string;
  status: string;
  awarded_bid_id: number | null;
  invited_suppliers: Supplier[];
  bids: TenderBid[];
}

export interface PurchaseOrder {
  id: number;
  po_number: string;
  supplier_id: number;
  supplier_name: string;
  order_date: string;
  expected_delivery_date: string;
  total_amount: number;
  status: string;
  authorized_by_name?: string;
  notes: string;
  items: Array<{
    id: number;
    inventory_item_id: number | null;
    part_ref: string;
    description: string;
    quantity_ordered: number;
    quantity_received_approved: number;
    quantity_rejected: number;
    unit_price: number;
  }>;
  receipts?: Array<{
    id: number;
    receipt_number: string;
    receipt_date: string;
    supplier_doc_ref: string;
    overall_status: string;
  }>;
}

export interface NonConformityReport {
  id: number;
  ncr_number: string;
  receipt_number: string;
  po_number: string;
  supplier_name: string;
  part_ref: string;
  part_description: string;
  defect_description: string;
  quantity_affected: number;
  evidence_notes: string;
  evidence_file_path: string;
  disposition: string;
  return_date: string | null;
  return_tracking_ref: string;
  status: string;
  reported_by_name: string;
  created_at: string;
}

export interface Invoice {
  id: number;
  invoice_number: string;
  repair_file_id: number;
  repair_ref: string;
  make: string;
  model: string;
  registration_or_serial: string;
  customer_id: number;
  customer_code: string;
  first_name: string;
  last_name: string;
  company_name: string;
  customer_email: string;
  customer_phone: string;
  customer_address: string;
  issue_date: string;
  due_date: string;
  subtotal: number;
  discount_amount: number;
  tax_rate: number;
  tax_amount: number;
  total_amount: number;
  amount_paid: number;
  credit_note_total: number;
  balance_due: number;
  status: string;
  notes: string;
  items: Array<{
    id: number;
    item_type: string;
    description: string;
    quantity: number;
    unit_price: number;
    total_price: number;
  }>;
  payments: Array<{
    id: number;
    payment_number: string;
    payment_date: string;
    amount: number;
    payment_method: string;
    reference: string;
    notes: string;
  }>;
  credit_notes: Array<{
    id: number;
    credit_note_number: string;
    issue_date: string;
    amount: number;
    reason: string;
  }>;
}

export interface NotificationItem {
  id: number;
  repair_file_id: number | null;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'alert';
  is_read: number;
  created_at: string;
}
