import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const testDbPath = path.join(__dirname, 'data', 'test_workshop.db');
for (const ext of ['', '-wal', '-shm']) {
  if (fs.existsSync(testDbPath + ext)) fs.unlinkSync(testDbPath + ext);
}
process.env.DB_PATH = testDbPath;

const { app } = await import('./index.js');

const server = app.listen(0);
const { port } = server.address();
const baseUrl = `http://localhost:${port}/api`;

async function req(method, url, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${url}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json();
  return { status: res.status, data };
}

let managerToken, mechToken, invToken, custToken;

test('1. Auth & Stakeholder Login', async () => {
  const m = await req('POST', '/auth/login', { email: 'manager@heavytorque.io', password: 'Workshop2026!' });
  assert.equal(m.status, 200);
  managerToken = m.data.token;

  const mech = await req('POST', '/auth/login', { email: 'karim@heavytorque.io', password: 'Workshop2026!' });
  assert.equal(mech.status, 200);
  mechToken = mech.data.token;

  const inv = await req('POST', '/auth/login', { email: 'inventory@heavytorque.io', password: 'Workshop2026!' });
  assert.equal(inv.status, 200);
  invToken = inv.data.token;

  const cust = await req('POST', '/auth/login', { email: 'marc.bouchard@terrassement-bouchard.fr', password: 'Workshop2026!' });
  assert.equal(cust.status, 200);
  custToken = cust.data.token;
});

test('2. Quote threshold governance & Customer acceptance flow', async () => {
  // Create intake for customer's vehicle #1
  const rfRes = await req('POST', '/repairs', {
    vehicle_id: 1,
    reported_symptoms: 'Boom cylinder slow leak',
    requested_repairs: 'Reseal boom cylinder',
    fault_category: 'Hydraulics',
    priority: 'urgent'
  }, custToken);
  assert.equal(rfRes.status, 201);
  const rfId = rfRes.data.repair.id;

  // Mechanic creates quote > $2500 threshold -> must require manager approval
  const qRes = await req('POST', `/repairs/${rfId}/quotations`, {
    labor_hours: 20,
    labor_rate: 100,
    parts_estimate: 1000,
    tax_rate: 18
  }, mechToken);
  assert.equal(qRes.status, 201);
  assert.equal(qRes.data.quotation.status, 'pending_manager_approval');
  const qId = qRes.data.quotation.id;

  // Customer cannot accept before manager approves
  const prematureAccept = await req('POST', `/quotations/${qId}/customer-decision`, { decision: 'accept' }, custToken);
  assert.equal(prematureAccept.status, 400);

  // Mechanic cannot manager-approve
  const forbiddenApprove = await req('POST', `/quotations/${qId}/manager-decision`, { decision: 'approve' }, mechToken);
  assert.equal(forbiddenApprove.status, 403);

  // Manager approves -> status becomes sent_to_customer -> customer accepts
  const mgrApprove = await req('POST', `/quotations/${qId}/manager-decision`, { decision: 'approve' }, managerToken);
  assert.equal(mgrApprove.status, 200);
  assert.equal(mgrApprove.data.quotation.status, 'sent_to_customer');

  const custAccept = await req('POST', `/quotations/${qId}/customer-decision`, { decision: 'accept' }, custToken);
  assert.equal(custAccept.status, 200);
  assert.equal(custAccept.data.quotation.status, 'accepted');
});

test('3. Technical closure strictly blocked until passing final inspection', async () => {
  const rfRes = await req('POST', '/repairs', {
    vehicle_id: 2,
    reported_symptoms: 'Transmission slip in 3rd gear',
    requested_repairs: 'Inspect pressure & clutch pack',
    fault_category: 'Transmission'
  }, managerToken);
  const rfId = rfRes.data.repair.id;

  // Blocked with no ops
  const closeNoOps = await req('POST', `/repairs/${rfId}/technical-close`, {}, mechToken);
  assert.equal(closeNoOps.status, 400);

  // Log completed operation
  const opRes = await req('POST', `/repairs/${rfId}/operations`, {
    start_date: '2026-11-28 08:00',
    end_date: '2026-11-28 12:00',
    working_time_hours: 4,
    operations_performed: 'Replaced solenoid valve and pressure tested clutch pack.',
    test_results: 'All gears shift smoothly at 18 bar.',
    status: 'completed'
  }, mechToken);
  assert.equal(opRes.status, 201);

  // Still blocked without final inspection
  const closeNoInsp = await req('POST', `/repairs/${rfId}/technical-close`, {}, mechToken);
  assert.equal(closeNoInsp.status, 400);

  // Document passing final inspection
  const inspRes = await req('POST', `/repairs/${rfId}/inspections`, {
    checklist: [{ item: 'Road test passed', passed: true }],
    complies_with_specs: true,
    remaining_defects: 'None',
    overall_result: 'passed'
  }, mechToken);
  assert.equal(inspRes.status, 201);

  // Now technical closure succeeds!
  const closeOk = await req('POST', `/repairs/${rfId}/technical-close`, {}, mechToken);
  assert.equal(closeOk.status, 200);
  assert.equal(closeOk.data.repair.status, 'ready_for_pickup');
});

test('4. Procurement conformity check blocks non-compliant stock & raises NCR', async () => {
  const beforeInv = await req('GET', '/inventory?q=PRT-0001', null, invToken);
  const startQty = beforeInv.data.items[0].available_quantity;

  // Create requisition -> manager authorizes -> issue PO for 4 units of PRT-0001 (id=1)
  const reqRes = await req('POST', '/requisitions', {
    inventory_item_id: 1,
    item_description: 'Main Hydraulic Piston Pump Seal Kit',
    quantity_needed: 4,
    estimated_unit_cost: 420,
    justification: 'Restock critical seals',
    requires_tender: false
  }, invToken);
  assert.equal(reqRes.status, 201);
  const reqId = reqRes.data.requisition.id;

  const authRes = await req('POST', `/requisitions/${reqId}/authorize`, { decision: 'authorize' }, managerToken);
  assert.equal(authRes.status, 200);

  const poRes = await req('POST', '/purchase-orders', {
    requisition_id: reqId,
    supplier_id: 1,
    items: [{ inventory_item_id: 1, part_ref: 'CAT-295-9421', description: 'Seal Kit', quantity_ordered: 4, unit_price: 420 }]
  }, invToken);
  assert.equal(poRes.status, 201);
  const poId = poRes.data.purchaseOrder.id;

  const poList = await req('GET', '/purchase-orders', null, invToken);
  const createdPo = poList.data.purchaseOrders.find((p) => p.id === poId);
  const poItemId = createdPo.items[0].id;

  // Receive 4 delivered: 2 approved, 2 non-compliant -> only 2 should enter available stock!
  const rxRes = await req('POST', `/purchase-orders/${poId}/receive`, {
    supplier_doc_ref: 'BL-TEST-99',
    items: [{
      po_item_id: poItemId,
      quantity_delivered: 4,
      quantity_approved: 2,
      quantity_non_compliant: 2,
      part_ref_verified: true,
      physical_condition: 'damaged',
      conformity_cert_verified: true,
      conformity_approved: true,
      defect_description: '2 kits had torn O-rings'
    }]
  }, invToken);
  assert.equal(rxRes.status, 201);
  assert.equal(rxRes.data.ncrs.length, 1);

  const afterInv = await req('GET', '/inventory?q=PRT-0001', null, invToken);
  assert.equal(afterInv.data.items[0].available_quantity, startQty + 2);
});

test('5. Invoicing, Payments, Credit Notes & Analytics KPIs', async () => {
  const invRes = await req('POST', '/invoices', {
    repair_file_id: 3,
    items: [
      { item_type: 'labor', description: 'Hydraulic Repair', quantity: 10, unit_price: 95 },
      { item_type: 'part', description: 'Hose 4SH', quantity: 2, unit_price: 195 }
    ],
    discount_amount: 40,
    tax_rate: 18
  }, managerToken);
  assert.equal(invRes.status, 201);
  const invId = invRes.data.invoice.id;
  // (950 + 390 - 40) * 1.18 = 1300 * 1.18 = 1534
  assert.equal(invRes.data.invoice.total_amount, 1534);

  const payRes = await req('POST', `/invoices/${invId}/payments`, { amount: 1000, payment_method: 'card' }, managerToken);
  assert.equal(payRes.status, 201);
  assert.equal(payRes.data.invoice.balance_due, 534);

  const cnRes = await req('POST', `/invoices/${invId}/credit-notes`, { amount: 134, reason: 'Warranty discount' }, managerToken);
  assert.equal(cnRes.status, 201);
  assert.equal(cnRes.data.invoice.balance_due, 400);

  const kpiRes = await req('GET', '/analytics/overview?start_date=2026-01-01&end_date=2026-12-31', null, managerToken);
  assert.equal(kpiRes.status, 200);
  assert.ok(kpiRes.data.kpis.revenue_generated > 0);
  assert.ok(kpiRes.data.monthlyComparison.length >= 1);
});

test.after(() => {
  server.close();
  for (const ext of ['', '-wal', '-shm']) {
    if (fs.existsSync(testDbPath + ext)) fs.unlinkSync(testDbPath + ext);
  }
});
