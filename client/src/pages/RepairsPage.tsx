import React, { useEffect, useState } from 'react';
import {
  Plus, Search, Wrench, FileText, Calendar, CheckSquare, ShieldAlert,
  Upload, ClipboardCheck, Send, Check, XCircle, History, PackagePlus
} from 'lucide-react';
import { api } from '../api';
import { RepairFile, Vehicle, User, InventoryItem } from '../types';
import { Modal, StatusBadge, fmtCurrency } from '../components/Badge';

const DEFAULT_CHECKLIST = [
  'Repairs match work order & technical specifications',
  'Safety & critical fastener torque verification completed',
  'Fluid levels, seals & pressure leak check passed',
  'Road / heavy-load operational test passed',
  'Diagnostic fault codes cleared & verified'
];

export function RepairsPage({
  user,
  selectedRepairId,
  onSelectRepair
}: {
  user: User;
  selectedRepairId: number | null;
  onSelectRepair: (id: number | null) => void;
}) {
  const [repairs, setRepairs] = useState<RepairFile[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);
  const [error, setError] = useState('');

  const [intake, setIntake] = useState({
    vehicle_id: '',
    arrival_date: new Date().toISOString().slice(0, 10),
    fault_category: 'Hydraulics',
    priority: 'normal',
    mileage_or_hours_at_arrival: '',
    apparent_condition: '',
    reported_symptoms: '',
    requested_repairs: ''
  });

  async function loadRepairs() {
    try {
      const qParams = new URLSearchParams();
      if (search) qParams.set('q', search);
      if (statusFilter) qParams.set('status', statusFilter);
      const [rRes, vRes] = await Promise.all([
        api<{ repairs: RepairFile[] }>(`/repairs?${qParams.toString()}`),
        api<{ vehicles: Vehicle[] }>('/vehicles')
      ]);
      setRepairs(rRes.repairs);
      setVehicles(vRes.vehicles);
    } catch (e: any) {
      setError(e.message);
    }
  }

  useEffect(() => {
    loadRepairs();
  }, [search, statusFilter, user.id]);

  async function submitIntake(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const res = await api<{ repair: RepairFile }>('/repairs', {
        method: 'POST',
        body: JSON.stringify({
          ...intake,
          vehicle_id: Number(intake.vehicle_id),
          mileage_or_hours_at_arrival: Number(intake.mileage_or_hours_at_arrival || 0)
        })
      });
      setShowNewModal(false);
      setIntake({
        vehicle_id: '', arrival_date: new Date().toISOString().slice(0, 10),
        fault_category: 'Hydraulics', priority: 'normal', mileage_or_hours_at_arrival: '',
        apparent_condition: '', reported_symptoms: '', requested_repairs: ''
      });
      await loadRepairs();
      onSelectRepair(res.repair.id);
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Repair Files & Workshop Pipeline</h1>
          <p className="text-sm text-slate-400">Track vehicles from arrival intake through diagnostics, quotations, repairs, final inspection, and return.</p>
        </div>
        <button
          onClick={() => setShowNewModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" /> New Vehicle Intake
        </button>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">{error}</div>}

      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reference, plate/serial, customer..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white"
        >
          <option value="">All Statuses</option>
          <option value="intake">Intake</option>
          <option value="diagnostic">Diagnostic</option>
          <option value="awaiting_manager_approval">Awaiting Manager Approval</option>
          <option value="quoted">Quoted</option>
          <option value="in_progress">In Progress</option>
          <option value="inspection_pending">Inspection Pending</option>
          <option value="ready_for_pickup">Ready for Pickup</option>
          <option value="completed">Completed</option>
        </select>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-950 text-xs text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-5 py-3.5">Reference</th>
                <th className="px-5 py-3.5">Vehicle / Equipment</th>
                <th className="px-5 py-3.5">Customer</th>
                <th className="px-5 py-3.5">Category & Priority</th>
                <th className="px-5 py-3.5">Mechanic / Bay</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Quote / Hours</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {repairs.map((r) => (
                <tr key={r.id} onClick={() => onSelectRepair(r.id)} className="hover:bg-slate-800/40 cursor-pointer transition-colors">
                  <td className="px-5 py-3.5">
                    <div className="font-mono font-semibold text-amber-400">{r.reference_number}</div>
                    <div className="text-[11px] text-slate-500">{r.arrival_date}</div>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="font-medium text-white">{r.make} {r.model}</div>
                    <div className="text-xs font-mono text-slate-400">{r.registration_or_serial}</div>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-300">
                    {r.company_name || `${r.first_name} ${r.last_name}`}
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="text-xs text-slate-200 mb-1">{r.fault_category}</div>
                    <StatusBadge value={r.priority} />
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-300">
                    <div>{r.mechanic_name || <span className="text-slate-500">Unassigned</span>}</div>
                    <div className="text-slate-500">{r.bay_name || 'No bay'}</div>
                  </td>
                  <td className="px-5 py-3.5"><StatusBadge value={r.status} /></td>
                  <td className="px-5 py-3.5 text-right text-xs">
                    {r.latest_quote_amount ? <div className="font-semibold text-white">{fmtCurrency(r.latest_quote_amount)}</div> : <span className="text-slate-500">No quote</span>}
                    <div className="text-slate-400">{r.total_hours_logged || 0}h logged</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Vehicle Intake Modal */}
      <Modal open={showNewModal} onClose={() => setShowNewModal(false)} title="Create Repair File (Vehicle Intake)">
        <form onSubmit={submitIntake} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Vehicle / Equipment *</label>
              <select required value={intake.vehicle_id} onChange={(e) => setIntake({ ...intake, vehicle_id: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white">
                <option value="">Select vehicle...</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>{v.registration_or_serial} — {v.make} {v.model}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Arrival Date *</label>
              <input type="date" required value={intake.arrival_date} onChange={(e) => setIntake({ ...intake, arrival_date: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white" />
            </div>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Fault Category</label>
              <select value={intake.fault_category} onChange={(e) => setIntake({ ...intake, fault_category: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white">
                <option value="Hydraulics">Hydraulics</option>
                <option value="Engine">Engine</option>
                <option value="Transmission">Transmission</option>
                <option value="Brakes">Brakes</option>
                <option value="Electrical">Electrical</option>
                <option value="Undercarriage">Undercarriage</option>
                <option value="Preventive Maintenance">Preventive Maintenance</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Priority</label>
              <select value={intake.priority} onChange={(e) => setIntake({ ...intake, priority: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white">
                <option value="normal">Normal</option>
                <option value="urgent">Urgent</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Current Mileage / Hours</label>
              <input type="number" value={intake.mileage_or_hours_at_arrival} onChange={(e) => setIntake({ ...intake, mileage_or_hours_at_arrival: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white" />
            </div>
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Apparent Condition at Arrival</label>
            <input value={intake.apparent_condition} onChange={(e) => setIntake({ ...intake, apparent_condition: e.target.value })} placeholder="Exterior condition, leaks, warning lights..." className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white" />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Reported Faults & Symptoms *</label>
            <textarea required rows={2} value={intake.reported_symptoms} onChange={(e) => setIntake({ ...intake, reported_symptoms: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white" />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Requested Repairs *</label>
            <textarea required rows={2} value={intake.requested_repairs} onChange={(e) => setIntake({ ...intake, requested_repairs: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowNewModal(false)} className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-sm cursor-pointer">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm cursor-pointer">Create Repair File</button>
          </div>
        </form>
      </Modal>

      {/* Comprehensive Repair File Detail Modal */}
      {selectedRepairId !== null && (
        <RepairDetailModal
          repairId={selectedRepairId}
          user={user}
          onClose={() => { onSelectRepair(null); loadRepairs(); }}
        />
      )}
    </div>
  );
}

function RepairDetailModal({
  repairId,
  user,
  onClose
}: {
  repairId: number;
  user: User;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'operations' | 'quotations' | 'inspection' | 'audit'>('overview');
  const [resources, setResources] = useState<{ mechanics: any[]; bays: any[] }>({ mechanics: [], bays: [] });
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [threshold, setThreshold] = useState(2500);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Sub-forms
  const [sched, setSched] = useState({ assigned_mechanic_id: '', bay_id: '', scheduled_start: '', scheduled_end: '', priority: 'normal' });
  const [diag, setDiag] = useState({ diagnostic_notes: '', diagnostic_fault_codes: '', estimated_hours: '0', fault_category: 'Hydraulics' });
  const [opForm, setOpForm] = useState({
    start_date: new Date().toISOString().slice(0, 16).replace('T', ' '),
    end_date: new Date().toISOString().slice(0, 16).replace('T', ' '),
    working_time_hours: '2',
    operations_performed: '',
    test_results: '',
    difficulties_encountered: '',
    status: 'completed'
  });
  const [partReqForm, setPartReqForm] = useState({ inventory_item_id: '', requested_part_name: '', quantity_requested: '1', urgency: 'normal', notes: '' });
  const [quoteForm, setQuoteForm] = useState({
    labor_hours: '6', labor_rate: '95', parts_estimate: '400', other_charges: '100',
    discount_amount: '0', tax_rate: '18', valid_until: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10), notes: ''
  });
  const [checklist, setChecklist] = useState(DEFAULT_CHECKLIST.map((item) => ({ item, passed: true })));
  const [inspForm, setInspForm] = useState({ complies_with_specs: true, remaining_defects: 'None', overall_result: 'passed', notes: '' });
  const [uploadType, setUploadType] = useState<'photo' | 'document'>('photo');
  const [uploadDesc, setUploadDesc] = useState('');

  async function load() {
    try {
      const [d, resData, invData, setData] = await Promise.all([
        api(`/repairs/${repairId}`),
        api<{ mechanics: any[]; bays: any[] }>('/resources'),
        api<{ items: InventoryItem[] }>('/inventory'),
        api<{ settings: Record<string, string> }>('/settings')
      ]);
      setDetail(d);
      setResources(resData);
      setInventory(invData.items);
      setThreshold(Number(setData.settings.quote_approval_threshold || 2500));

      const r = d.repair;
      setSched({
        assigned_mechanic_id: r.assigned_mechanic_id ? String(r.assigned_mechanic_id) : '',
        bay_id: r.bay_id ? String(r.bay_id) : '',
        scheduled_start: r.scheduled_start || '',
        scheduled_end: r.scheduled_end || '',
        priority: r.priority
      });
      setDiag({
        diagnostic_notes: r.diagnostic_notes || '',
        diagnostic_fault_codes: r.diagnostic_fault_codes || '',
        estimated_hours: String(r.estimated_hours || 0),
        fault_category: r.fault_category || 'General'
      });
    } catch (e: any) {
      setMsg({ type: 'err', text: e.message });
    }
  }

  useEffect(() => {
    load();
  }, [repairId]);

  async function handleAction(fn: () => Promise<any>, successMsg: string) {
    setMsg(null);
    try {
      await fn();
      setMsg({ type: 'ok', text: successMsg });
      await load();
    } catch (e: any) {
      setMsg({ type: 'err', text: e.message });
    }
  }

  async function uploadFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('attachment_type', uploadType);
    fd.append('description', uploadDesc);
    await handleAction(
      () => api(`/repairs/${repairId}/attachments`, { method: 'POST', body: fd }),
      `Uploaded ${file.name}`
    );
    setUploadDesc('');
  }

  if (!detail) {
    return (
      <Modal open={true} onClose={onClose} title="Loading Repair File..." maxWidth="max-w-5xl">
        <div className="py-12 text-center text-slate-400 text-sm">Loading repair details...</div>
      </Modal>
    );
  }

  const r: RepairFile = detail.repair;
  const isStaff = user.role !== 'customer';
  const canTechWork = user.role === 'mechanic' || user.role === 'workshop_manager';
  const estQuoteTotal = Number(
    (
      Math.max(0, Number(quoteForm.labor_hours) * Number(quoteForm.labor_rate) + Number(quoteForm.parts_estimate) + Number(quoteForm.other_charges) - Number(quoteForm.discount_amount)) *
      (1 + Number(quoteForm.tax_rate) / 100)
    ).toFixed(2)
  );

  return (
    <Modal open={true} onClose={onClose} title={`${r.reference_number} — ${r.make} ${r.model} (${r.registration_or_serial})`} maxWidth="max-w-5xl">
      <div className="space-y-5">
        {/* Header Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-950 border border-slate-800">
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge value={r.status} />
            <StatusBadge value={r.priority} />
            <span className="text-xs text-slate-400">
              Customer: <strong className="text-white">{r.company_name || `${r.first_name} ${r.last_name}`}</strong>
            </span>
            <span className="text-xs text-slate-400">
              Mechanic: <strong className="text-white">{r.mechanic_name || 'Unassigned'}</strong>
            </span>
          </div>
          {user.role === 'customer' && !['completed', 'cancelled'].includes(r.status) && (
            <button
              onClick={() => handleAction(() => api(`/repairs/${r.id}/request-quotation`, { method: 'POST' }), 'Quotation request sent to workshop.')}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs cursor-pointer"
            >
              Request Quotation
            </button>
          )}
        </div>

        {msg && (
          <div className={`p-3 rounded-xl text-sm border ${msg.type === 'ok' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-rose-500/10 border-rose-500/30 text-rose-300'}`}>
            {msg.text}
          </div>
        )}

        {/* Sub-navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
          {[
            { id: 'overview', label: 'Intake, Schedule & Files', icon: FileText },
            { id: 'operations', label: 'Diagnostics, Ops & Parts', icon: Wrench },
            { id: 'quotations', label: `Quotations (${detail.quotations.length})`, icon: Send },
            { id: 'inspection', label: 'Final Inspection & Closure', icon: ClipboardCheck },
            ...(isStaff ? [{ id: 'audit', label: `Audit Trail (${detail.auditLogs.length})`, icon: History }] : [])
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as any)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                activeTab === t.id ? 'bg-amber-500 text-slate-950 font-semibold' : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              <t.icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: Overview, Schedule & Attachments */}
        {activeTab === 'overview' && (
          <div className="grid lg:grid-cols-2 gap-5">
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
                <div className="text-sm font-semibold text-white mb-2">Intake Report</div>
                <div><span className="text-slate-500">Arrival Date:</span> <span className="text-slate-200">{r.arrival_date}</span></div>
                <div><span className="text-slate-500">Usage at Arrival:</span> <span className="text-slate-200">{r.mileage_or_hours_at_arrival} {r.usage_unit}</span></div>
                <div><span className="text-slate-500">Apparent Condition:</span> <span className="text-slate-200">{r.apparent_condition || 'Not noted'}</span></div>
                <div><span className="text-slate-500 block mt-1">Reported Symptoms:</span><p className="text-slate-200 mt-0.5">{r.reported_symptoms}</p></div>
                <div><span className="text-slate-500 block mt-1">Requested Repairs:</span><p className="text-slate-200 mt-0.5">{r.requested_repairs}</p></div>
              </div>

              {/* Attachments */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="text-sm font-semibold text-white">Photographs & Provided Documents</div>
                <div className="flex flex-wrap gap-2 items-center">
                  <select value={uploadType} onChange={(e) => setUploadType(e.target.value as any)} className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white">
                    <option value="photo">Photo</option>
                    <option value="document">Document</option>
                  </select>
                  <input value={uploadDesc} onChange={(e) => setUploadDesc(e.target.value)} placeholder="Caption / note..." className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white" />
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-white cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> Upload
                    <input type="file" className="hidden" onChange={uploadFile} />
                  </label>
                </div>
                {detail.attachments.length === 0 ? (
                  <p className="text-xs text-slate-500">No files attached yet.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {detail.attachments.map((att: any) => (
                      <a key={att.id} href={att.file_path} target="_blank" rel="noreferrer" className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-amber-500/40 text-xs block">
                        <div className="font-medium text-amber-400 truncate">{att.file_name}</div>
                        <div className="text-[11px] text-slate-400 capitalize">{att.attachment_type} {att.description ? `• ${att.description}` : ''}</div>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Workshop Manager Scheduling */}
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Calendar className="w-4 h-4 text-amber-400" /> Scheduling & Resource Assignment
              </div>
              {user.role === 'workshop_manager' ? (
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="text-slate-400 block mb-1">Assign Mechanic</label>
                    <select value={sched.assigned_mechanic_id} onChange={(e) => setSched({ ...sched, assigned_mechanic_id: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-white">
                      <option value="">-- Unassigned --</option>
                      {resources.mechanics.map((m) => (
                        <option key={m.id} value={m.id}>{m.full_name} ({m.specialty} — {m.active_jobs} active)</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Assign Workshop Bay / Equipment</label>
                    <select value={sched.bay_id} onChange={(e) => setSched({ ...sched, bay_id: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-white">
                      <option value="">-- No Bay --</option>
                      {resources.bays.map((b) => (
                        <option key={b.id} value={b.id}>{b.name} ({b.capacity_tons}T)</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-slate-400 block mb-1">Scheduled Start</label>
                      <input type="datetime-local" value={sched.scheduled_start} onChange={(e) => setSched({ ...sched, scheduled_start: e.target.value })} className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                    </div>
                    <div>
                      <label className="text-slate-400 block mb-1">Scheduled End</label>
                      <input type="datetime-local" value={sched.scheduled_end} onChange={(e) => setSched({ ...sched, scheduled_end: e.target.value })} className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                    </div>
                  </div>
                  <button
                    onClick={() => handleAction(() => api(`/repairs/${r.id}/schedule`, {
                      method: 'PUT',
                      body: JSON.stringify({
                        assigned_mechanic_id: sched.assigned_mechanic_id ? Number(sched.assigned_mechanic_id) : null,
                        bay_id: sched.bay_id ? Number(sched.bay_id) : null,
                        scheduled_start: sched.scheduled_start || null,
                        scheduled_end: sched.scheduled_end || null,
                        priority: sched.priority
                      })
                    }), 'Schedule and assignments updated.')}
                    className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold cursor-pointer"
                  >
                    Save Schedule & Check Conflicts
                  </button>
                </div>
              ) : (
                <div className="space-y-2 text-xs text-slate-300">
                  <div><span className="text-slate-500">Assigned Mechanic:</span> {r.mechanic_name || 'Pending assignment'}</div>
                  <div><span className="text-slate-500">Workshop Bay:</span> {r.bay_name || 'Pending bay assignment'}</div>
                  <div><span className="text-slate-500">Window:</span> {r.scheduled_start || 'TBD'} → {r.scheduled_end || 'TBD'}</div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: Diagnostics, Operations & Part Requests */}
        {activeTab === 'operations' && (
          <div className="space-y-5">
            {/* Diagnostics */}
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
              <div className="text-sm font-semibold text-white">Technical Diagnostics</div>
              {canTechWork ? (
                <div className="grid sm:grid-cols-3 gap-3 text-xs">
                  <div className="sm:col-span-2">
                    <label className="text-slate-400 block mb-1">Diagnostic Findings</label>
                    <textarea rows={2} value={diag.diagnostic_notes} onChange={(e) => setDiag({ ...diag, diagnostic_notes: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                  </div>
                  <div className="space-y-2">
                    <div>
                      <label className="text-slate-400 block mb-1">Fault Codes</label>
                      <input value={diag.diagnostic_fault_codes} onChange={(e) => setDiag({ ...diag, diagnostic_fault_codes: e.target.value })} placeholder="P0046, HYD-01..." className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                    </div>
                    <div>
                      <label className="text-slate-400 block mb-1">Estimated Hours</label>
                      <input type="number" step="0.5" value={diag.estimated_hours} onChange={(e) => setDiag({ ...diag, estimated_hours: e.target.value })} className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                    </div>
                  </div>
                  <div className="sm:col-span-3 flex justify-end">
                    <button
                      onClick={() => handleAction(() => api(`/repairs/${r.id}/diagnostic`, {
                        method: 'PUT',
                        body: JSON.stringify(diag)
                      }), 'Technical diagnostics saved.')}
                      className="px-4 py-1.5 rounded-lg bg-sky-500 text-slate-950 font-semibold cursor-pointer"
                    >
                      Save Diagnostic Report
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-300 space-y-1">
                  <div><strong>Findings:</strong> {r.diagnostic_notes || 'Pending inspection'}</div>
                  <div><strong>Fault Codes:</strong> {r.diagnostic_fault_codes || 'None'} • <strong>Est. Labor:</strong> {r.estimated_hours || 0}h</div>
                </div>
              )}
            </div>

            {/* Repair Operations */}
            <div className="grid lg:grid-cols-2 gap-5">
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="text-sm font-semibold text-white">Operations Performed ({detail.operations.length})</div>
                <div className="space-y-2.5 max-h-64 overflow-y-auto">
                  {detail.operations.map((op: any) => (
                    <div key={op.id} className="p-3 rounded-lg bg-slate-900 border border-slate-800 text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="font-semibold text-amber-400">{op.mechanic_name} • {op.working_time_hours}h</span>
                        <StatusBadge value={op.status} />
                      </div>
                      <div className="text-slate-200">{op.operations_performed}</div>
                      {op.test_results && <div className="text-emerald-300">Tests: {op.test_results}</div>}
                      {op.difficulties_encountered && <div className="text-amber-300/80">Difficulties: {op.difficulties_encountered}</div>}
                      <div className="text-[11px] text-slate-500">{op.start_date} → {op.end_date || 'ongoing'}</div>
                    </div>
                  ))}
                </div>

                {canTechWork && (
                  <div className="pt-3 border-t border-slate-800 space-y-2 text-xs">
                    <div className="font-semibold text-slate-300">Log New Repair Operation</div>
                    <div className="grid grid-cols-3 gap-2">
                      <input value={opForm.start_date} onChange={(e) => setOpForm({ ...opForm, start_date: e.target.value })} placeholder="Start YYYY-MM-DD HH:MM" className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                      <input value={opForm.end_date} onChange={(e) => setOpForm({ ...opForm, end_date: e.target.value })} placeholder="End YYYY-MM-DD HH:MM" className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                      <input type="number" step="0.5" value={opForm.working_time_hours} onChange={(e) => setOpForm({ ...opForm, working_time_hours: e.target.value })} placeholder="Hours" className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                    </div>
                    <textarea rows={2} value={opForm.operations_performed} onChange={(e) => setOpForm({ ...opForm, operations_performed: e.target.value })} placeholder="Operations carried out..." className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                    <div className="grid grid-cols-2 gap-2">
                      <input value={opForm.test_results} onChange={(e) => setOpForm({ ...opForm, test_results: e.target.value })} placeholder="Test results..." className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                      <input value={opForm.difficulties_encountered} onChange={(e) => setOpForm({ ...opForm, difficulties_encountered: e.target.value })} placeholder="Difficulties encountered..." className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                    </div>
                    <div className="flex justify-between items-center">
                      <select value={opForm.status} onChange={(e) => setOpForm({ ...opForm, status: e.target.value })} className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white">
                        <option value="completed">Completed</option>
                        <option value="in_progress">In Progress</option>
                      </select>
                      <button
                        onClick={() => handleAction(async () => {
                          await api(`/repairs/${r.id}/operations`, { method: 'POST', body: JSON.stringify(opForm) });
                          setOpForm({ ...opForm, operations_performed: '', test_results: '', difficulties_encountered: '' });
                        }, 'Repair operation recorded.')}
                        className="px-3.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold cursor-pointer"
                      >
                        + Log Operation
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Spare Parts Used & Mechanic Part Requests */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="text-sm font-semibold text-white">Parts Issued & Part Requests</div>
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {detail.partsUsed.map((pu: any) => (
                    <div key={pu.id} className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-xs flex justify-between">
                      <span className="text-slate-200">{pu.quantity} {pu.unit} × {pu.code} ({pu.description})</span>
                      <span className="text-emerald-400 font-semibold">{fmtCurrency(pu.quantity * (pu.selling_price || pu.purchase_price))}</span>
                    </div>
                  ))}
                  {detail.partRequests.map((pr: any) => (
                    <div key={pr.id} className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800 text-xs flex items-center justify-between">
                      <div>
                        <span className="font-mono text-amber-400">{pr.request_number}</span>: {pr.quantity_requested}x {pr.requested_part_name}
                      </div>
                      <StatusBadge value={pr.status} />
                    </div>
                  ))}
                </div>

                {canTechWork && (
                  <div className="pt-3 border-t border-slate-800 space-y-2 text-xs">
                    <div className="font-semibold text-slate-300 flex items-center gap-1.5">
                      <PackagePlus className="w-3.5 h-3.5 text-sky-400" /> Request Additional Part from Inventory
                    </div>
                    <select
                      value={partReqForm.inventory_item_id}
                      onChange={(e) => {
                        const sel = inventory.find((i) => String(i.id) === e.target.value);
                        setPartReqForm({ ...partReqForm, inventory_item_id: e.target.value, requested_part_name: sel ? sel.description : partReqForm.requested_part_name });
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                    >
                      <option value="">-- Custom / Unlisted Part --</option>
                      {inventory.map((i) => (
                        <option key={i.id} value={i.id}>{i.code} — {i.description} ({i.available_quantity} in stock)</option>
                      ))}
                    </select>
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        value={partReqForm.requested_part_name}
                        onChange={(e) => setPartReqForm({ ...partReqForm, requested_part_name: e.target.value })}
                        placeholder="Part name *"
                        className="col-span-2 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                      />
                      <input
                        type="number"
                        min="1"
                        value={partReqForm.quantity_requested}
                        onChange={(e) => setPartReqForm({ ...partReqForm, quantity_requested: e.target.value })}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                      />
                    </div>
                    <div className="flex justify-between gap-2">
                      <select value={partReqForm.urgency} onChange={(e) => setPartReqForm({ ...partReqForm, urgency: e.target.value })} className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white">
                        <option value="normal">Normal Urgency</option>
                        <option value="urgent">Urgent</option>
                      </select>
                      <button
                        onClick={() => handleAction(async () => {
                          await api('/part-requests', {
                            method: 'POST',
                            body: JSON.stringify({
                              repair_file_id: r.id,
                              inventory_item_id: partReqForm.inventory_item_id ? Number(partReqForm.inventory_item_id) : null,
                              requested_part_name: partReqForm.requested_part_name,
                              quantity_requested: Number(partReqForm.quantity_requested),
                              urgency: partReqForm.urgency,
                              notes: partReqForm.notes
                            })
                          });
                          setPartReqForm({ inventory_item_id: '', requested_part_name: '', quantity_requested: '1', urgency: 'normal', notes: '' });
                        }, 'Part request submitted to Inventory Manager.')}
                        className="px-3.5 py-1.5 rounded-lg bg-sky-500 text-slate-950 font-semibold cursor-pointer"
                      >
                        Submit Part Request
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Quotations */}
        {activeTab === 'quotations' && (
          <div className="space-y-5">
            {detail.quotations.map((q: any) => (
              <div key={q.id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-bold text-amber-400">{q.quote_number}</span>
                    <StatusBadge value={q.status} />
                    {q.requires_manager_approval ? (
                      <span className="text-[11px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                        Exceeds ${threshold} threshold
                      </span>
                    ) : null}
                  </div>
                  <div className="text-lg font-bold text-white">{fmtCurrency(q.total_amount)}</div>
                </div>
                <div className="text-xs text-slate-400">
                  Labor: {q.labor_hours}h @ {fmtCurrency(q.labor_rate)}/h • Parts: {fmtCurrency(q.parts_estimate)} • Other: {fmtCurrency(q.other_charges)} • Discount: {fmtCurrency(q.discount_amount)} • Tax: {q.tax_rate}% • Valid until {q.valid_until}
                </div>
                {q.notes && <div className="text-xs text-slate-300">{q.notes}</div>}

                {/* Manager Approval Buttons */}
                {user.role === 'workshop_manager' && q.status === 'pending_manager_approval' && (
                  <div className="flex gap-2 pt-2">
                    <button
                      onClick={() => handleAction(() => api(`/quotations/${q.id}/manager-decision`, { method: 'POST', body: JSON.stringify({ decision: 'approve' }) }), 'Quotation approved and sent to customer.')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-xs cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Manager Approve & Send to Customer
                    </button>
                    <button
                      onClick={() => handleAction(() => api(`/quotations/${q.id}/manager-decision`, { method: 'POST', body: JSON.stringify({ decision: 'reject', notes: 'Revision requested' }) }), 'Quotation rejected.')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/40 text-xs cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>
                )}

                {/* Customer Accept / Reject Buttons */}
                {q.status === 'sent_to_customer' && (user.role === 'customer' || user.role === 'workshop_manager') && (
                  <div className="flex gap-2 pt-2">
                    <button
                      onClick={() => handleAction(() => api(`/quotations/${q.id}/customer-decision`, { method: 'POST', body: JSON.stringify({ decision: 'accept' }) }), 'Quotation accepted. Work authorized.')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-xs cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Accept Quotation
                    </button>
                    <button
                      onClick={() => handleAction(() => api(`/quotations/${q.id}/customer-decision`, { method: 'POST', body: JSON.stringify({ decision: 'reject', rejection_reason: 'Customer declined proposed pricing' }) }), 'Quotation rejected.')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/40 text-xs cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject Quotation
                    </button>
                  </div>
                )}
              </div>
            ))}

            {canTechWork && (
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">Create New Quotation</span>
                  <span className={`font-semibold ${estQuoteTotal > threshold ? 'text-amber-400' : 'text-emerald-400'}`}>
                    Est. Total: {fmtCurrency(estQuoteTotal)} {estQuoteTotal > threshold ? `(Requires Manager Approval > $${threshold})` : ''}
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  <div>
                    <label className="text-slate-400 block mb-1">Labor Hours</label>
                    <input type="number" value={quoteForm.labor_hours} onChange={(e) => setQuoteForm({ ...quoteForm, labor_hours: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Rate ($/h)</label>
                    <input type="number" value={quoteForm.labor_rate} onChange={(e) => setQuoteForm({ ...quoteForm, labor_rate: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Parts ($)</label>
                    <input type="number" value={quoteForm.parts_estimate} onChange={(e) => setQuoteForm({ ...quoteForm, parts_estimate: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Other ($)</label>
                    <input type="number" value={quoteForm.other_charges} onChange={(e) => setQuoteForm({ ...quoteForm, other_charges: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Discount ($)</label>
                    <input type="number" value={quoteForm.discount_amount} onChange={(e) => setQuoteForm({ ...quoteForm, discount_amount: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Tax (%)</label>
                    <input type="number" value={quoteForm.tax_rate} onChange={(e) => setQuoteForm({ ...quoteForm, tax_rate: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                  </div>
                </div>
                <div className="flex gap-2">
                  <input value={quoteForm.notes} onChange={(e) => setQuoteForm({ ...quoteForm, notes: e.target.value })} placeholder="Scope & technical remarks..." className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                  <button
                    onClick={() => handleAction(() => api(`/repairs/${r.id}/quotations`, {
                      method: 'POST',
                      body: JSON.stringify(quoteForm)
                    }), 'Quotation generated.')}
                    className="px-4 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold cursor-pointer"
                  >
                    Generate Quotation
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: Final Inspection & Technical Closure */}
        {activeTab === 'inspection' && (
          <div className="space-y-5">
            {detail.inspections.map((insp: any) => {
              const items = JSON.parse(insp.checklist_json || '[]');
              return (
                <div key={insp.id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">Inspection by {insp.inspector_name} on {insp.inspection_date}</span>
                    <StatusBadge value={insp.overall_result} />
                  </div>
                  <div className="grid sm:grid-cols-2 gap-1.5 pt-1">
                    {items.map((c: any, idx: number) => (
                      <div key={idx} className="flex items-center gap-2 text-slate-300">
                        <CheckSquare className={`w-3.5 h-3.5 ${c.passed ? 'text-emerald-400' : 'text-rose-400'}`} /> {c.item}
                      </div>
                    ))}
                  </div>
                  <div className="text-slate-400 pt-1">
                    Remaining Defects: <span className="text-slate-200">{insp.remaining_defects || 'None'}</span> • {insp.notes}
                  </div>
                </div>
              );
            })}

            {canTechWork && (
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">Document Final Technical Inspection</span>
                  <div className="flex gap-2">
                    {r.status !== 'ready_for_pickup' && r.status !== 'completed' && (
                      <button
                        onClick={() => handleAction(() => api(`/repairs/${r.id}/technical-close`, { method: 'POST' }), 'Technical closure approved! Customer notified.')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold cursor-pointer"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" /> Close Technically (Ready for Pickup)
                      </button>
                    )}
                    {r.status === 'ready_for_pickup' && (
                      <button
                        onClick={() => handleAction(() => api(`/repairs/${r.id}/return-vehicle`, { method: 'POST' }), 'Vehicle marked as returned to owner.')}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold cursor-pointer"
                      >
                        Mark Vehicle Returned to Customer
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  {checklist.map((c, idx) => (
                    <label key={idx} className="flex items-center gap-2.5 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={c.passed}
                        onChange={(e) => setChecklist(checklist.map((item, i) => i === idx ? { ...item, passed: e.target.checked } : item))}
                        className="rounded accent-amber-500"
                      />
                      {c.item}
                    </label>
                  ))}
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-slate-400 block mb-1">Remaining Defects</label>
                    <input value={inspForm.remaining_defects} onChange={(e) => setInspForm({ ...inspForm, remaining_defects: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Overall Result</label>
                    <select value={inspForm.overall_result} onChange={(e) => setInspForm({ ...inspForm, overall_result: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white">
                      <option value="passed">Passed — Complies with Specs</option>
                      <option value="failed">Failed — Requires Rework</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Inspector Notes</label>
                    <input value={inspForm.notes} onChange={(e) => setInspForm({ ...inspForm, notes: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    onClick={() => handleAction(() => api(`/repairs/${r.id}/inspections`, {
                      method: 'POST',
                      body: JSON.stringify({
                        checklist,
                        complies_with_specs: inspForm.overall_result === 'passed',
                        remaining_defects: inspForm.remaining_defects,
                        overall_result: inspForm.overall_result,
                        notes: inspForm.notes
                      })
                    }), 'Final inspection recorded.')}
                    className="px-4 py-1.5 rounded-lg bg-sky-500 text-slate-950 font-semibold cursor-pointer"
                  >
                    Record Final Inspection
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: Audit Trail */}
        {activeTab === 'audit' && (
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {detail.auditLogs.map((log: any) => (
              <div key={log.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs flex items-start justify-between gap-4">
                <div>
                  <span className="font-mono text-amber-400 font-semibold">{log.action}</span>
                  <p className="text-slate-200 mt-0.5">{log.summary}</p>
                </div>
                <div className="text-right shrink-0 text-slate-500">
                  <div>{log.user_name} ({log.user_role})</div>
                  <div>{log.created_at}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
