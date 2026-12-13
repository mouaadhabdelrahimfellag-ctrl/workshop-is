import bcrypt from 'bcryptjs';
import { db, initSchema } from './db.js';

export function seedDatabase(force = false) {
  initSchema();

  const existingUsers = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (existingUsers.count > 0 && !force) {
    return;
  }

  // Settings
  const settings = [
    ['workshop_name', 'HeavyTorque Automotive & Equipment Workshop'],
    ['quote_approval_threshold', '2500'],
    ['default_tax_rate', '18'],
    ['default_labor_rate', '95'],
    ['return_fault_window_days', '90']
  ];
  const insertSetting = db.prepare('INSERT OR REPLACE INTO workshop_settings (key, value) VALUES (?, ?)');
  for (const [k, v] of settings) insertSetting.run(k, v);

  // Customers
  const insertCust = db.prepare(`
    INSERT INTO customers (customer_code, last_name, first_name, company_name, address, phone, email)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const c1 = insertCust.run('CUST-0001', 'Bouchard', 'Marc', 'Terrassement Bouchard SARL', '42 Route Industrielle, Lyon', '+33 6 12 45 78 90', 'marc.bouchard@terrassement-bouchard.fr').lastInsertRowid;
  const c2 = insertCust.run('CUST-0002', 'Haddad', 'Samira', 'TransLogix Freight', '18 Avenue du Port, Marseille', '+33 6 88 32 10 44', 'fleet@translogix.fr').lastInsertRowid;
  const c3 = insertCust.run('CUST-0003', 'Kowalski', 'Thomas', '', '7 Rue des Lilas, Villeurbanne', '+33 6 41 90 22 15', 't.kowalski@mail.com').lastInsertRowid;
  const c4 = insertCust.run('CUST-0004', 'Morel', 'Claire', 'Carrières du Rhône SA', '105 Chemin des Mines, Saint-Étienne', '+33 4 77 55 12 80', 'c.morel@carrieres-rhone.fr').lastInsertRowid;

  // Users
  const passHash = bcrypt.hashSync('Workshop2026!', 8);
  const insertUser = db.prepare(`
    INSERT INTO users (email, password_hash, full_name, role, specialty, hourly_rate, customer_id, phone)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const uManager = insertUser.run('manager@heavytorque.io', passHash, 'Elena Vance', 'workshop_manager', 'Operations & Heavy Fleet', 110, null, '+33 6 00 11 22 01').lastInsertRowid;
  const uMech1 = insertUser.run('karim@heavytorque.io', passHash, 'Karim Benali', 'mechanic', 'Heavy Diesel & Hydraulics', 95, null, '+33 6 00 11 22 02').lastInsertRowid;
  const uMech2 = insertUser.run('lucas@heavytorque.io', passHash, 'Lucas Meyer', 'mechanic', 'Powertrain & Diagnostics', 90, null, '+33 6 00 11 22 03').lastInsertRowid;
  const uInv = insertUser.run('inventory@heavytorque.io', passHash, 'Nadia Sterling', 'inventory_manager', 'Parts & Procurement', 80, null, '+33 6 00 11 22 04').lastInsertRowid;
  insertUser.run('marc.bouchard@terrassement-bouchard.fr', passHash, 'Marc Bouchard', 'customer', '', 0, c1, '+33 6 12 45 78 90');
  insertUser.run('fleet@translogix.fr', passHash, 'Samira Haddad', 'customer', '', 0, c2, '+33 6 88 32 10 44');
  insertUser.run('t.kowalski@mail.com', passHash, 'Thomas Kowalski', 'customer', '', 0, c3, '+33 6 41 90 22 15');

  // Bays & Equipment
  const insertBay = db.prepare('INSERT INTO bays_equipment (name, bay_type, capacity_tons, status) VALUES (?, ?, ?, ?)');
  const b1 = insertBay.run('Bay 1 - Heavy Excavator Pit', 'Heavy Equipment Pit & Overhead Crane', 45, 'occupied').lastInsertRowid;
  const b2 = insertBay.run('Bay 2 - Hydraulic Test Rig', 'High-Pressure Hydraulic Bench', 30, 'occupied').lastInsertRowid;
  const b3 = insertBay.run('Bay 3 - Commercial Truck Lift', '4-Post Heavy Duty Lift', 20, 'available').lastInsertRowid;
  const b4 = insertBay.run('Bay 4 - Light Vehicle & Diagnostics', '2-Post Lift + ECU Scanner', 5, 'available').lastInsertRowid;

  // Vehicles
  const insertVeh = db.prepare(`
    INSERT INTO vehicles (customer_id, category, registration_or_serial, make, model, year, usage_value, usage_unit, fuel_type, technical_specs)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const v1 = insertVeh.run(c1, 'heavy_equipment', 'CAT-320D-99412', 'Caterpillar', '320D Hydraulic Excavator', 2019, 6420, 'hours', 'Diesel', '20T Operating Weight | Cat C6.4 ACERT 110kW | 280L Hydraulic Tank').lastInsertRowid;
  const v2 = insertVeh.run(c1, 'heavy_equipment', 'VOL-L120H-5510', 'Volvo', 'L120H Wheel Loader', 2021, 3150, 'hours', 'Diesel', '21.6T | D8J Stage V 203kW | Z-bar Linkage').lastInsertRowid;
  const v3 = insertVeh.run(c2, 'motor_vehicle', 'GH-442-TX', 'Mercedes-Benz', 'Actros 1845 LS', 2020, 342800, 'km', 'Diesel', '4x2 Tractor | OM471 12.8L 330kW | PowerShift 3').lastInsertRowid;
  const v4 = insertVeh.run(c3, 'motor_vehicle', 'FR-819-KL', 'Toyota', 'Hilux Invincible 2.8D', 2022, 74500, 'km', 'Diesel', '4WD Double Cab | 1GD-FTV 150kW | 6-Speed Auto').lastInsertRowid;
  const v5 = insertVeh.run(c4, 'heavy_equipment', 'KOM-HD465-772', 'Komatsu', 'HD465-8 Rigid Dump Truck', 2020, 8890, 'hours', 'Diesel', '55T Payload | SAA6D170E-7 578kW | Wet Multiple-Disc Brakes').lastInsertRowid;

  // Inventory Items
  const insertInv = db.prepare(`
    INSERT INTO inventory_items (code, description, category, brand, manufacturer_ref, country_of_origin, storage_location, available_quantity, minimum_stock_level, unit, purchase_price, selling_price, expiry_date, batch_number, warranty_period_months)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const i1 = insertInv.run('PRT-0001', 'Main Hydraulic Piston Pump Seal Kit', 'spare_part', 'Caterpillar', 'CAT-295-9421', 'USA', 'Aisle A-01 / Bin 4', 4, 2, 'kit', 420, 590, null, 'B-CAT-2601', 12).lastInsertRowid;
  const i2 = insertInv.run('PRT-0002', 'High-Pressure Hydraulic Hose 1.25" 4SH (2m)', 'spare_part', 'Parker', 'PK-4SH20-200', 'Germany', 'Rack H-03', 12, 5, 'pcs', 135, 195, null, 'B-PK-992', 24).lastInsertRowid;
  const i3 = insertInv.run('CON-0001', 'ISO VG 46 Anti-Wear Hydraulic Oil (20L Drum)', 'consumable', 'TotalEnergies', 'TOT-AZOLLA-ZS46', 'France', 'Fluid Bay F-01', 18, 8, 'drum', 92, 140, '2027-06-30', 'LOT-TOT-441', 0).lastInsertRowid;
  const i4 = insertInv.run('CON-0002', 'Heavy-Duty Diesel Injector Cleaner Additive', 'consumable', 'Liqui Moly', 'LM-20450', 'Germany', 'Fluid Bay F-04', 6, 10, 'bottle', 18, 29, '2026-12-10', 'LOT-LM-882', 0).lastInsertRowid; // Approaching expiry & Low stock!
  const i5 = insertInv.run('CON-0003', 'Silicone Gasket Sealant High-Temp 310ml', 'consumable', 'Loctite', 'LOC-SI5980', 'Ireland', 'Shelf C-02', 3, 5, 'tube', 14, 24, '2026-10-15', 'LOT-LOC-110', 0).lastInsertRowid; // Expired & Low stock!
  const i6 = insertInv.run('PRT-0003', 'Actros OM471 Turbocharger Actuator Assembly', 'spare_part', 'BorgWarner', 'BW-5329988', 'Germany', 'Aisle B-02 / Bin 1', 1, 2, 'pcs', 890, 1250, null, 'B-BW-773', 24).lastInsertRowid; // Low stock!
  const i7 = insertInv.run('PRT-0004', 'Brake Caliper Rebuild Kit Front Axle', 'spare_part', 'Knorr-Bremse', 'KB-II39784F', 'Germany', 'Aisle B-04 / Bin 3', 6, 3, 'kit', 165, 240, null, 'B-KB-301', 18).lastInsertRowid;
  const i8 = insertInv.run('TOL-0001', 'Digital Hydraulic Pressure Gauge Kit 0-600 Bar', 'tool', 'WIKA', 'WK-DG10-600', 'Switzerland', 'Tool Crib T-02', 3, 1, 'set', 480, 0, null, 'SN-WK-009', 36).lastInsertRowid;

  // Suppliers
  const insertSup = db.prepare(`
    INSERT INTO suppliers (supplier_code, name, contact_person, email, phone, address, country, specialties, rating)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const s1 = insertSup.run('SUP-0001', 'EuroHeavy Parts GmbH', 'Stefan Weber', 'orders@euroheavyparts.de', '+49 711 884200', 'Industriestr. 88, Stuttgart', 'Germany', 'Caterpillar, Komatsu, Hydraulics', 4.8).lastInsertRowid;
  const s2 = insertSup.run('SUP-0002', 'Rhône Diesel & Turbo SAS', 'Amélie Laurent', 'contact@rhonediesel.fr', '+33 4 72 19 45 00', 'ZAC du Chêne, Lyon', 'France', 'Mercedes-Benz, Bosch, BorgWarner', 4.6).lastInsertRowid;
  const s3 = insertSup.run('SUP-0003', 'GlobalTrack Equipment Supply', 'Marco Rossi', 'sales@globaltrack.it', '+39 02 9912440', 'Via Milano 210, Milan', 'Italy', 'Undercarriage, Seals, Pumps', 4.3).lastInsertRowid;

  // Repair Files across realistic stages
  const insertRF = db.prepare(`
    INSERT INTO repair_files (
      reference_number, vehicle_id, customer_id, assigned_mechanic_id, arrival_date,
      reported_symptoms, requested_repairs, fault_category, apparent_condition, mileage_or_hours_at_arrival,
      priority, status, diagnostic_notes, diagnostic_fault_codes, estimated_hours,
      scheduled_start, scheduled_end, bay_id, technical_closed_at, technical_closed_by, returned_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // RF 1: Completed & Returned (historical in Oct 2026)
  const rf1 = insertRF.run(
    'RF-2026-0001', v1, c1, uMech1, '2026-10-04',
    'Severe hydraulic pressure drop on boom cylinder; oil mist near main control valve.',
    'Diagnose pressure loss, replace worn seals and ruptured high-pressure hose, flush hydraulic circuit.',
    'Hydraulics', 'Muddy undercarriage, visible hydraulic oil residue on main pump bay.', 6340,
    'urgent', 'completed',
    'Main pump output tested at 185 bar vs 340 bar nominal. Cracked 4SH hose & worn piston seal.',
    'HYD-P042, CAT-191-03', 14,
    '2026-10-05T08:00', '2026-10-07T17:00', b1,
    '2026-10-07T16:30:00Z', uMech1, '2026-10-08T10:00:00Z'
  ).lastInsertRowid;

  // RF 2: Completed (same vehicle returning with similar fault? Wait: let's make RF 5 a return fault on v1 or v3 for analytics!)
  const rf2 = insertRF.run(
    'RF-2026-0002', v3, c2, uMech2, '2026-10-18',
    'Check engine light + loss of boost pressure on highway climbs.',
    'Full ECU diagnostic, inspect turbocharger actuator and boost piping.',
    'Engine', 'Clean exterior, warning lamp active on dashboard.', 339200,
    'normal', 'completed',
    'Faulty VGT actuator sticking at 40% travel. Replaced actuator and recalibrated.',
    'P0046, SPN-641', 8,
    '2026-10-19T08:30', '2026-10-20T17:00', b3,
    '2026-10-20T16:15:00Z', uMech2, '2026-10-21T09:00:00Z'
  ).lastInsertRowid;

  // RF 3: Currently in_progress (in Bay 1)
  const rf3 = insertRF.run(
    'RF-2026-0003', v1, c1, uMech1, '2026-11-24',
    'Intermittent hydraulic pressure drop again on boom lift under heavy load.',
    'Inspect main pump relief valve and boom circuit seals.',
    'Hydraulics', 'Recent repair area dry; slight weeping at relief block.', 6420,
    'critical', 'in_progress',
    'Secondary relief cartridge scoring detected. Pressure fluctuates 260-330 bar under 80% load.',
    'HYD-P044', 10,
    '2026-11-26T08:00', '2026-11-29T18:00', b1,
    null, null, null
  ).lastInsertRowid;

  // RF 4: Awaiting Manager Approval (quote > $2500!)
  const rf4 = insertRF.run(
    'RF-2026-0004', v5, c4, uMech1, '2026-11-25',
    'Rear wet-disc brake overheating on downhill haulage and transmission warning.',
    'Overhaul rear brake cooling circuit, inspect retarder valves and replace worn hydraulic lines.',
    'Brakes', 'Heavy dust buildup, rear axle hub temperature 140°C.', 8890,
    'urgent', 'awaiting_manager_approval',
    'Blocked brake cooling filter + collapsed return hose + caliper seal damage.',
    'KOM-BRK-09', 24,
    '2026-11-29T08:00', '2026-12-02T17:00', b2,
    null, null, null
  ).lastInsertRowid;

  // RF 5: Inspection Pending (mechanic finished ops, ready for final inspection!)
  const rf5 = insertRF.run(
    'RF-2026-0005', v4, c3, uMech2, '2026-11-26',
    'Front brake vibration at 90 km/h and 75,000 km scheduled maintenance.',
    'Replace front brake caliper kits, machine rotors, oil & filter service.',
    'Brakes', 'Minor scratch on front bumper, tire tread 6mm.', 74500,
    'normal', 'inspection_pending',
    'Left front caliper piston seized unevenly. Replaced both front caliper rebuild kits.',
    'ABS-C1201', 5,
    '2026-11-27T09:00', '2026-11-28T15:00', b4,
    null, null, null
  ).lastInsertRowid;

  // RF 6: Intake (newly arrived)
  const rf6 = insertRF.run(
    'RF-2026-0006', v2, c1, null, '2026-11-28',
    'Loader bucket tilt cylinder drifts down over 15 minutes when parked.',
    'Diagnostic on tilt cylinder seals and spool valve.',
    'Hydraulics', 'Good overall condition, bucket teeth 60% worn.', 3150,
    'normal', 'intake',
    '', '', 0,
    null, null, null,
    null, null, null
  ).lastInsertRowid;

  // Quotations
  const insertQuote = db.prepare(`
    INSERT INTO quotations (
      quote_number, repair_file_id, labor_hours, labor_rate, parts_estimate, other_charges,
      discount_amount, tax_rate, total_amount, valid_until, notes, status,
      requires_manager_approval, manager_approved_by, manager_approved_at, customer_responded_at, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertQItem = db.prepare(`
    INSERT INTO quotation_items (quotation_id, item_type, description, inventory_item_id, quantity, unit_price, total_price)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  // Quote 1 (RF1 - Accepted)
  const q1 = insertQuote.run(
    'QT-2026-0001', rf1, 14, 95, 1120, 150, 0, 18, 3068, '2026-10-15',
    'Includes hydraulic pump disassembly, seal kit, 2x 4SH hoses, and 40L ISO VG 46 oil flush.',
    'accepted', 1, uManager, '2026-10-04T15:00:00Z', '2026-10-05T07:30:00Z', uMech1
  ).lastInsertRowid;
  insertQItem.run(q1, 'labor', 'Heavy Hydraulic Disassembly & Pressure Calibration', null, 14, 95, 1330);
  insertQItem.run(q1, 'part', 'Main Hydraulic Piston Pump Seal Kit', i1, 1, 590, 590);
  insertQItem.run(q1, 'part', 'High-Pressure Hydraulic Hose 1.25" 4SH (2m)', i2, 2, 195, 390);
  insertQItem.run(q1, 'part', 'ISO VG 46 Anti-Wear Hydraulic Oil (20L Drum)', i3, 1, 140, 140);
  insertQItem.run(q1, 'service', 'Environmental Oil Flush & Bench Pressure Test', null, 1, 150, 150);

  // Quote 2 (RF2 - Accepted)
  const q2 = insertQuote.run(
    'QT-2026-0002', rf2, 8, 90, 1250, 85, 50, 18, 2365.90, '2026-10-30',
    'Turbocharger VGT actuator replacement and road test.',
    'accepted', 0, null, null, '2026-10-18T17:00:00Z', uMech2
  ).lastInsertRowid;
  insertQItem.run(q2, 'labor', 'Turbo Diagnostic, Actuator Swap & ECU Calibration', null, 8, 90, 720);
  insertQItem.run(q2, 'part', 'Actros OM471 Turbocharger Actuator Assembly', i6, 1, 1250, 1250);
  insertQItem.run(q2, 'service', 'ECU Star Diagnostic Session', null, 1, 85, 85);

  // Quote 3 (RF3 - Accepted)
  const q3 = insertQuote.run(
    'QT-2026-0003', rf3, 10, 95, 390, 90, 0, 18, 1687.40, '2026-12-10',
    'Relief valve overhaul & line replacement.',
    'accepted', 0, null, null, '2026-11-25T11:00:00Z', uMech1
  ).lastInsertRowid;
  insertQItem.run(q3, 'labor', 'Hydraulic Relief Block Overhaul', null, 10, 95, 950);
  insertQItem.run(q3, 'part', 'High-Pressure Hydraulic Hose 1.25" 4SH (2m)', i2, 2, 195, 390);
  insertQItem.run(q3, 'service', 'Load Bank Pressure Verification', null, 1, 90, 90);

  // Quote 4 (RF4 - Exceeds $2500 threshold -> pending_manager_approval)
  const q4 = insertQuote.run(
    'QT-2026-0004', rf4, 24, 95, 1680, 320, 0, 18, 5050.40, '2026-12-15',
    'Full rear wet-disc brake cooling overhaul & retarder valve service. Exceeds $2,500 authorization threshold.',
    'pending_manager_approval', 1, null, null, null, uMech1
  ).lastInsertRowid;
  insertQItem.run(q4, 'labor', 'Heavy Dump Truck Rear Axle & Retarder Overhaul', null, 24, 95, 2280);
  insertQItem.run(q4, 'part', 'Brake Caliper & Seal Overhaul Kits + Hoses', i7, 4, 240, 960);
  insertQItem.run(q4, 'part', 'Hydraulic Cooling Lines & ISO VG 46 Oil', i3, 3, 240, 720);
  insertQItem.run(q4, 'service', 'Thermal Imaging & Slope Load Brake Test', null, 1, 320, 320);

  // Quote 5 (RF5 - Accepted)
  const q5 = insertQuote.run(
    'QT-2026-0005', rf5, 5, 90, 480, 60, 0, 18, 1168.20, '2026-12-05',
    'Front brake caliper rebuild and 75,000 km inspection.',
    'accepted', 0, null, null, '2026-11-26T18:00:00Z', uMech2
  ).lastInsertRowid;

  // Repair Operations
  const insertOp = db.prepare(`
    INSERT INTO repair_operations (repair_file_id, mechanic_id, start_date, end_date, working_time_hours, operations_performed, test_results, difficulties_encountered, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertOp.run(rf1, uMech1, '2026-10-05 08:30', '2026-10-07 15:30', 14, 'Removed main piston pump, replaced seals, installed 2 new 4SH hoses, flushed 20L hydraulic fluid.', 'Sustained 340 bar at 2000 RPM with zero leaks.', 'Seized flange bolts required induction heating.', 'completed');
  insertOp.run(rf2, uMech2, '2026-10-19 08:30', '2026-10-20 15:00', 8, 'Removed faulty BorgWarner VGT actuator, installed new unit, updated ECU calibration.', 'Boost pressure nominal (2.4 bar peak), fault codes cleared.', 'Limited clearance near exhaust manifold shield.', 'completed');
  insertOp.run(rf3, uMech1, '2026-11-26 08:30', null, 6.5, 'Disassembled relief block, cleaned scored seat, awaiting replacement hydraulic cartridge.', 'Bench pressure holding at 310 bar; awaiting final load test.', 'Cartridge locknut stripped; machined custom extractor.', 'in_progress');
  insertOp.run(rf5, uMech2, '2026-11-27 09:00', '2026-11-28 13:30', 5, 'Rebuilt both front brake calipers with Knorr-Bremse kits, bled ABS system, performed 75k service.', 'Brake balance within 2% left/right; zero vibration at 100 km/h.', 'None.', 'completed');

  // Final Inspections (for RF1, RF2)
  const insertInsp = db.prepare(`
    INSERT INTO final_inspections (repair_file_id, inspector_id, inspection_date, checklist_json, complies_with_specs, remaining_defects, overall_result, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const defaultChecklist = JSON.stringify([
    { item: 'Repairs match work order & technical specs', passed: true },
    { item: 'Safety & torque verification completed', passed: true },
    { item: 'Fluid levels & leak check passed', passed: true },
    { item: 'Road / load operational test passed', passed: true },
    { item: 'Diagnostic fault codes cleared', passed: true }
  ]);
  insertInsp.run(rf1, uMech1, '2026-10-07', defaultChecklist, 1, 'None', 'passed', 'Machine tested under full bucket load for 45 mins.');
  insertInsp.run(rf2, uMech2, '2026-10-20', defaultChecklist, 1, 'None', 'passed', 'Highway test run 35 km completed smoothly.');

  // Stock Movements (outgoing for RF1, RF2, RF5)
  const insertMov = db.prepare(`
    INSERT INTO stock_movements (inventory_item_id, movement_type, quantity, movement_date, reason, repair_file_id, batch_number, performed_by, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertMov.run(i1, 'outgoing', 1, '2026-10-06', 'Issued for repair RF-2026-0001', rf1, 'B-CAT-2601', uInv, 'Issued to Karim Benali');
  insertMov.run(i2, 'outgoing', 2, '2026-10-06', 'Issued for repair RF-2026-0001', rf1, 'B-PK-992', uInv, 'Issued to Karim Benali');
  insertMov.run(i3, 'outgoing', 1, '2026-10-06', 'Hydraulic flush RF-2026-0001', rf1, 'LOT-TOT-441', uInv, 'Issued to Karim Benali');
  insertMov.run(i6, 'outgoing', 1, '2026-10-19', 'Issued for repair RF-2026-0002', rf2, 'B-BW-773', uInv, 'Issued to Lucas Meyer');
  insertMov.run(i7, 'outgoing', 2, '2026-11-27', 'Issued for repair RF-2026-0005', rf5, 'B-KB-301', uInv, 'Issued to Lucas Meyer');

  // Part Requests
  const insertPR = db.prepare(`
    INSERT INTO part_requests (request_number, repair_file_id, mechanic_id, inventory_item_id, requested_part_name, quantity_requested, quantity_issued, urgency, status, notes, handled_by, handled_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const pr1 = insertPR.run('PRQ-2026-0001', rf3, uMech1, null, 'CAT 320D Main Relief Valve Cartridge 340 Bar', 1, 0, 'urgent', 'out_of_stock_requisitioned', 'Not stocked in warehouse; critical for RF-2026-0003 completion.', uInv, '2026-11-26T14:00:00Z').lastInsertRowid;
  insertPR.run('PRQ-2026-0002', rf3, uMech1, i2, 'High-Pressure Hydraulic Hose 1.25" 4SH (2m)', 2, 0, 'normal', 'pending', 'Backup hoses for boom manifold.', null, null);

  // Purchase Requisitions
  const insertReq = db.prepare(`
    INSERT INTO purchase_requisitions (requisition_number, part_request_id, inventory_item_id, item_description, quantity_needed, estimated_unit_cost, justification, requires_tender, status, prepared_by, authorized_by, authorized_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const req1 = insertReq.run('REQ-2026-0001', pr1, null, 'CAT 320D Main Relief Valve Cartridge 340 Bar (OEM/Equivalent)', 2, 780, '1 unit for RF-2026-0003 + 1 safety stock.', 1, 'tendering', uInv, uManager, '2026-11-26T15:30:00Z').lastInsertRowid;
  const req2 = insertReq.run('REQ-2026-0002', null, i6, 'Actros OM471 Turbocharger Actuator Assembly (Restock)', 3, 890, 'Stock below minimum level (1 remaining vs 2 min).', 0, 'pending_authorization', uInv, null, null).lastInsertRowid;

  // Tender + Invited Suppliers + Bids for REQ-2026-0001
  const insertTender = db.prepare(`
    INSERT INTO tenders (tender_number, requisition_id, title, technical_specifications, submission_deadline, status, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const t1 = insertTender.run(
    'TND-2026-0001', req1, 'CAT 320D Main Relief Valve Cartridge (340 Bar)',
    'Must meet CAT 295-9430 pressure curve, 340 bar rated, ISO 9001 certificate of conformity required.',
    '2026-12-03', 'evaluating', uInv
  ).lastInsertRowid;

  const insertInvSup = db.prepare('INSERT INTO tender_invited_suppliers (tender_id, supplier_id) VALUES (?, ?)');
  insertInvSup.run(t1, s1);
  insertInvSup.run(t1, s3);

  const insertBid = db.prepare(`
    INSERT INTO tender_bids (tender_id, supplier_id, proposed_unit_price, total_price, delivery_time_days, warranty_months, technical_compliance_notes, received_date, validity_until, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertBid.run(t1, s1, 760, 1520, 3, 24, 'OEM Caterpillar sealed cartridge with CoC certificate.', '2026-11-27', '2026-12-20', 'submitted');
  insertBid.run(t1, s3, 640, 1280, 7, 12, 'Aftermarket Italian precision valve; CoC available on request.', '2026-11-27', '2026-12-15', 'submitted');

  // Historical Purchase Order + Goods Receipt with Non-Conformity Report
  const insertPO = db.prepare(`
    INSERT INTO purchase_orders (po_number, requisition_id, supplier_id, order_date, expected_delivery_date, total_amount, status, authorized_by, created_by, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const po1 = insertPO.run('PO-2026-0001', null, s2, '2026-11-18', '2026-11-25', 1780, 'partially_received', uManager, uInv, 'Restock turbo actuators + brake kits').lastInsertRowid;
  const po2 = insertPO.run('PO-2026-0002', null, s1, '2026-11-25', '2026-12-01', 1680, 'in_transit', uManager, uInv, 'Restock CAT seal kits & hoses').lastInsertRowid;

  const insertPOItem = db.prepare(`
    INSERT INTO purchase_order_items (purchase_order_id, inventory_item_id, part_ref, description, quantity_ordered, quantity_received_approved, quantity_rejected, unit_price)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const poi1 = insertPOItem.run(po1, i6, 'BW-5329988', 'Actros OM471 Turbocharger Actuator Assembly', 2, 1, 1, 890).lastInsertRowid;
  insertPOItem.run(po2, i1, 'CAT-295-9421', 'Main Hydraulic Piston Pump Seal Kit', 4, 0, 0, 420);

  // Goods Receipt & NCR for PO-2026-0001 (1 unit approved, 1 unit rejected & isolated!)
  const gr1 = db.prepare(`
    INSERT INTO goods_receipts (receipt_number, purchase_order_id, received_by, receipt_date, supplier_doc_ref, overall_status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run('GRN-2026-0001', po1, uInv, '2026-11-25', 'BL-RD-88341', 'partial_ncr', '1 of 2 actuators arrived with cracked connector housing and missing CoC.').lastInsertRowid;

  db.prepare(`
    INSERT INTO goods_receipt_items (goods_receipt_id, po_item_id, quantity_delivered, quantity_approved, quantity_non_compliant, part_ref_verified, physical_condition, batch_number, conformity_cert_verified, conformity_approved, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(gr1, poi1, 2, 1, 1, 1, 'damaged', 'B-BW-779', 0, 0, 'Unit #2 housing fractured during transit; isolated from stock.');

  db.prepare(`
    INSERT INTO non_conformity_reports (ncr_number, goods_receipt_id, po_item_id, supplier_id, defect_description, quantity_affected, evidence_notes, disposition, status, reported_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('NCR-2026-0001', gr1, poi1, s2, 'Cracked 5-pin electrical connector on actuator housing & missing certificate of conformity.', 1, 'Photographed fracture under inspection bench; quarantined in Bay Q-2.', 'isolated_quarantine', 'open', uInv);

  // Invoices, Payments & Credit Notes (for RF1 and RF2)
  const insertInvoice = db.prepare(`
    INSERT INTO invoices (invoice_number, repair_file_id, customer_id, quotation_id, issue_date, due_date, subtotal, discount_amount, tax_rate, tax_amount, total_amount, amount_paid, credit_note_total, balance_due, status, notes, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const inv1 = insertInvoice.run('INV-2026-0001', rf1, c1, q1, '2026-10-08', '2026-11-07', 2600, 0, 18, 468, 3068, 3068, 0, 0, 'paid', 'Paid in full via bank transfer.', uManager).lastInsertRowid;
  const inv2 = insertInvoice.run('INV-2026-0002', rf2, c2, q2, '2026-10-21', '2026-11-20', 2055, 50, 18, 360.90, 2365.90, 1500, 100, 765.90, 'partially_paid', 'Partial wire received; $100 credit note issued for diagnostic delay.', uManager).lastInsertRowid;

  const insertInvItem = db.prepare('INSERT INTO invoice_items (invoice_id, item_type, description, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?, ?)');
  insertInvItem.run(inv1, 'labor', 'Heavy Hydraulic Disassembly & Calibration (14h)', 14, 95, 1330);
  insertInvItem.run(inv1, 'part', 'Main Hydraulic Piston Pump Seal Kit', 1, 590, 590);
  insertInvItem.run(inv1, 'part', 'High-Pressure Hydraulic Hose 1.25" 4SH (2m)', 2, 195, 390);
  insertInvItem.run(inv1, 'part', 'ISO VG 46 Anti-Wear Hydraulic Oil (20L Drum)', 1, 140, 140);
  insertInvItem.run(inv1, 'service', 'Environmental Oil Flush & Bench Pressure Test', 1, 150, 150);

  insertInvItem.run(inv2, 'labor', 'Turbo Diagnostic, Actuator Swap & ECU Calibration (8h)', 8, 90, 720);
  insertInvItem.run(inv2, 'part', 'Actros OM471 Turbocharger Actuator Assembly', 1, 1250, 1250);
  insertInvItem.run(inv2, 'service', 'ECU Star Diagnostic Session', 1, 85, 85);

  db.prepare(`
    INSERT INTO payments (payment_number, invoice_id, payment_date, amount, payment_method, reference, recorded_by, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run('PAY-2026-0001', inv1, '2026-10-12', 3068, 'bank_transfer', 'VIR-BOUCHARD-1012', uManager, 'Settled in full');
  db.prepare(`
    INSERT INTO payments (payment_number, invoice_id, payment_date, amount, payment_method, reference, recorded_by, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run('PAY-2026-0002', inv2, '2026-10-25', 1500, 'bank_transfer', 'VIR-TLX-4490', uManager, 'First installment');

  db.prepare(`
    INSERT INTO credit_notes (credit_note_number, invoice_id, issue_date, amount, reason, issued_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run('CN-2026-0001', inv2, '2026-10-24', 100, 'Commercial goodwill gesture for 1-day diagnostic bay delay', uManager);

  // Audit Logs
  const insertAudit = db.prepare(`
    INSERT INTO audit_logs (entity_type, entity_id, repair_file_id, action, summary, user_id, user_name, user_role)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertAudit.run('repair_file', rf1, rf1, 'STATUS_CHANGE', 'Repair file RF-2026-0001 closed & vehicle returned to Marc Bouchard after passing final inspection.', uMech1, 'Karim Benali', 'mechanic');
  insertAudit.run('quotation', q4, rf4, 'APPROVAL_REQUIRED', 'Quotation QT-2026-0004 ($5,050.40) exceeds threshold ($2,500) — routed to Workshop Manager.', uMech1, 'Karim Benali', 'mechanic');
  insertAudit.run('ncr', 1, null, 'NON_CONFORMITY_ISOLATED', 'NCR-2026-0001 raised for PO-2026-0001: 1 damaged actuator quarantined, blocked from available stock.', uInv, 'Nadia Sterling', 'inventory_manager');

  // Notifications
  const insertNotif = db.prepare(`
    INSERT INTO notifications (customer_id, target_role, repair_file_id, title, message, type, is_read)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertNotif.run(c1, 'customer', rf1, 'Repairs Completed: RF-2026-0001', 'Your Caterpillar 320D Hydraulic Excavator has passed final inspection and is ready.', 'success', 1);
  insertNotif.run(null, 'workshop_manager', rf4, 'Quotation Requires Approval', 'QT-2026-0004 ($5,050.40) for Komatsu HD465-8 exceeds the $2,500 threshold.', 'warning', 0);
  insertNotif.run(null, 'inventory_manager', rf3, 'Urgent Part Request: PRQ-2026-0001', 'Karim Benali requested CAT 320D Main Relief Valve Cartridge for RF-2026-0003.', 'alert', 0);
  insertNotif.run(null, 'workshop_manager', null, 'Requisition Pending Authorization', 'REQ-2026-0002 (Actros Turbo Actuator Restock) awaits your authorization.', 'info', 0);
}

// Allow running directly via `node seed.js`
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  seedDatabase();
  console.log('Database seeded successfully.');
}
