import React, { useEffect, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import {
  Car, DollarSign, Package, Clock, RotateCcw, Wrench, AlertTriangle, CheckCircle2, ArrowUpRight, Calendar
} from 'lucide-react';
import { api } from '../api';
import { User, RepairFile, InventoryItem, PartRequest, PurchaseRequisition } from '../types';
import { StatusBadge, fmtCurrency } from '../components/Badge';

export function DashboardPage({
  user,
  onNavigate,
  onOpenRepair
}: {
  user: User;
  onNavigate: (tab: string) => void;
  onOpenRepair: (id: number) => void;
}) {
  const [startDate, setStartDate] = useState('2026-01-01');
  const [endDate, setEndDate] = useState('2026-12-31');
  const [overview, setOverview] = useState<any>(null);
  const [repairs, setRepairs] = useState<RepairFile[]>([]);
  const [resources, setResources] = useState<{ mechanics: any[]; bays: any[] }>({ mechanics: [], bays: [] });
  const [invSummary, setInvSummary] = useState<any>(null);
  const [partRequests, setPartRequests] = useState<PartRequest[]>([]);
  const [requisitions, setRequisitions] = useState<PurchaseRequisition[]>([]);

  async function load() {
    try {
      const [ov, rf, resData] = await Promise.all([
        api(`/analytics/overview?start_date=${startDate}&end_date=${endDate}`),
        api<{ repairs: RepairFile[] }>('/repairs'),
        api<{ mechanics: any[]; bays: any[] }>('/resources')
      ]);
      setOverview(ov);
      setRepairs(rf.repairs);
      setResources(resData);

      if (user.role === 'inventory_manager' || user.role === 'workshop_manager') {
        const [inv, pr, reqs] = await Promise.all([
          api('/inventory'),
          api('/part-requests'),
          api('/requisitions')
        ]);
        setInvSummary(inv.summary);
        setPartRequests(pr.partRequests);
        setRequisitions(reqs.requisitions);
      } else if (user.role === 'mechanic') {
        const pr = await api('/part-requests');
        setPartRequests(pr.partRequests);
      }
    } catch (e) {
      console.error(e);
    }
  }

  useEffect(() => {
    load();
  }, [startDate, endDate, user.id]);

  // Customer Portal Dashboard
  if (user.role === 'customer') {
    const quotedFiles = repairs.filter((r) => r.latest_quote_status === 'sent_to_customer');
    const readyFiles = repairs.filter((r) => r.status === 'ready_for_pickup');
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">Welcome back, {user.full_name}</h1>
            <p className="text-sm text-slate-400">Monitor your vehicles, inspect repair progress, review quotations, and track invoices.</p>
          </div>
          <button
            onClick={() => onNavigate('repairs')}
            className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm cursor-pointer"
          >
            + Submit New Vehicle Intake
          </button>
        </div>

        {readyFiles.length > 0 && (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-400" />
              <div>
                <div className="font-semibold text-emerald-300">Vehicle Ready for Pickup!</div>
                <div className="text-sm text-emerald-200/80">
                  {readyFiles.map((r) => `${r.reference_number} (${r.make} ${r.model})`).join(', ')} passed final inspection.
                </div>
              </div>
            </div>
            <button onClick={() => onOpenRepair(readyFiles[0].id)} className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-xs cursor-pointer">
              View Repair File
            </button>
          </div>
        )}

        {quotedFiles.length > 0 && (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-6 h-6 text-amber-400" />
              <div>
                <div className="font-semibold text-amber-300">Quotation Awaiting Your Decision</div>
                <div className="text-sm text-amber-200/80">
                  {quotedFiles.length} repair file(s) have a proposed quotation ready for your approval or rejection.
                </div>
              </div>
            </div>
            <button onClick={() => onOpenRepair(quotedFiles[0].id)} className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs cursor-pointer">
              Review Quote
            </button>
          </div>
        )}

        <div className="grid sm:grid-cols-3 gap-4">
          <StatCard icon={<Wrench className="w-5 h-5 text-sky-400" />} label="Total Repair Files" value={String(repairs.length)} />
          <StatCard icon={<Clock className="w-5 h-5 text-amber-400" />} label="Active in Workshop" value={String(repairs.filter((r) => !['completed', 'cancelled'].includes(r.status)).length)} />
          <StatCard icon={<CheckCircle2 className="w-5 h-5 text-emerald-400" />} label="Completed Repairs" value={String(repairs.filter((r) => r.status === 'completed').length)} />
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <h2 className="text-lg font-semibold text-white mb-4">Your Repair Files</h2>
          <div className="space-y-3">
            {repairs.map((r) => (
              <div key={r.id} onClick={() => onOpenRepair(r.id)} className="p-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-amber-500/40 flex flex-wrap items-center justify-between gap-4 cursor-pointer transition-colors">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-semibold text-amber-400">{r.reference_number}</span>
                    <StatusBadge value={r.status} />
                  </div>
                  <div className="text-sm font-medium text-white mt-1">{r.make} {r.model} ({r.registration_or_serial})</div>
                  <div className="text-xs text-slate-400 mt-0.5">{r.reported_symptoms}</div>
                </div>
                <div className="text-right">
                  {r.latest_quote_amount ? <div className="text-sm font-semibold text-white">{fmtCurrency(r.latest_quote_amount)}</div> : null}
                  <div className="text-xs text-slate-500">Arrived {r.arrival_date}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Mechanic Dashboard
  if (user.role === 'mechanic') {
    const myJobs = repairs.filter((r) => r.assigned_mechanic_id === user.id && !['completed', 'cancelled'].includes(r.status));
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Mechanic Workbench — {user.full_name}</h1>
            <p className="text-sm text-slate-400">Specialty: {user.specialty || 'General Heavy & Auto'}</p>
          </div>
          <button onClick={() => onNavigate('repairs')} className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm cursor-pointer">
            View All Repair Files
          </button>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <StatCard icon={<Wrench className="w-5 h-5 text-sky-400" />} label="My Assigned Active Jobs" value={String(myJobs.length)} />
          <StatCard icon={<AlertTriangle className="w-5 h-5 text-purple-400" />} label="Awaiting Final Inspection" value={String(myJobs.filter((j) => j.status === 'inspection_pending').length)} />
          <StatCard icon={<Package className="w-5 h-5 text-amber-400" />} label="Pending Part Requests" value={String(partRequests.filter((p) => p.status === 'pending').length)} />
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <h2 className="text-lg font-semibold text-white mb-4">Assigned Jobs Queue</h2>
          <div className="space-y-3">
            {myJobs.length === 0 && <p className="text-sm text-slate-400">No active jobs assigned.</p>}
            {myJobs.map((r) => (
              <div key={r.id} onClick={() => onOpenRepair(r.id)} className="p-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-amber-500/40 flex flex-wrap items-center justify-between gap-4 cursor-pointer">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-semibold text-amber-400">{r.reference_number}</span>
                    <StatusBadge value={r.status} />
                    <StatusBadge value={r.priority} />
                  </div>
                  <div className="text-sm font-medium text-white mt-1">
                    {r.make} {r.model} — <span className="text-slate-400">{r.registration_or_serial}</span>
                  </div>
                  <div className="text-xs text-slate-400 mt-1">
                    Bay: {r.bay_name || 'Unassigned'} • Logged: {r.total_hours_logged || 0}h
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400">
                  Open Job <ArrowUpRight className="w-4 h-4" />
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Inventory Manager Dashboard
  if (user.role === 'inventory_manager') {
    const pendingPR = partRequests.filter((p) => p.status === 'pending');
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Inventory & Procurement Control</h1>
            <p className="text-sm text-slate-400">Monitor stock valuation, shortages, expiry dates, mechanic requests, tenders, and conformity inspections.</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => onNavigate('inventory')} className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-medium cursor-pointer">
              Inventory Catalog
            </button>
            <button onClick={() => onNavigate('procurement')} className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-semibold cursor-pointer">
              Procurement & NCRs
            </button>
          </div>
        </div>

        {invSummary && (
          <div className="grid sm:grid-cols-4 gap-4">
            <StatCard icon={<DollarSign className="w-5 h-5 text-emerald-400" />} label="Total Inventory Value" value={fmtCurrency(invSummary.total_inventory_value)} />
            <StatCard icon={<AlertTriangle className="w-5 h-5 text-amber-400" />} label="Low Stock Alerts" value={String(invSummary.low_stock_count)} />
            <StatCard icon={<Calendar className="w-5 h-5 text-rose-400" />} label="Expired / Expiring Soon" value={`${invSummary.expired_count} / ${invSummary.expiring_soon_count}`} />
            <StatCard icon={<Package className="w-5 h-5 text-sky-400" />} label="Pending Part Requests" value={String(pendingPR.length)} />
          </div>
        )}

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <h2 className="text-lg font-semibold text-white mb-4">Pending Mechanic Part Requests</h2>
          {pendingPR.length === 0 ? (
            <p className="text-sm text-slate-400">All mechanic part requests have been handled.</p>
          ) : (
            <div className="space-y-3">
              {pendingPR.map((pr) => (
                <div key={pr.id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-amber-400 font-semibold">{pr.request_number}</span>
                      <StatusBadge value={pr.urgency} />
                      <span className="text-xs text-slate-400">for {pr.repair_ref}</span>
                    </div>
                    <div className="text-sm font-medium text-white mt-1">{pr.quantity_requested}x {pr.requested_part_name}</div>
                    <div className="text-xs text-slate-400">Requested by {pr.mechanic_name} • {pr.notes}</div>
                  </div>
                  <button onClick={() => onNavigate('inventory')} className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs cursor-pointer">
                    Handle in Inventory
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Workshop Manager Executive KPI & Analytics Dashboard
  const kpis = overview?.kpis;
  const pendingManagerQuotes = repairs.filter((r) => r.status === 'awaiting_manager_approval');
  const pendingAuthReqs = requisitions.filter((r) => r.status === 'pending_authorization');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Workshop Executive Dashboard</h1>
          <p className="text-sm text-slate-400">Real-time operational KPIs, monthly revenue vs. expenses, and bottleneck approvals.</p>
        </div>
        <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2">
          <Calendar className="w-4 h-4 text-slate-400" />
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="bg-transparent text-xs text-white focus:outline-none" />
          <span className="text-slate-500 text-xs">to</span>
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="bg-transparent text-xs text-white focus:outline-none" />
        </div>
      </div>

      {/* Actionable Approval Alerts */}
      {(pendingManagerQuotes.length > 0 || pendingAuthReqs.length > 0) && (
        <div className="grid md:grid-cols-2 gap-4">
          {pendingManagerQuotes.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between">
              <div>
                <div className="text-sm font-semibold text-amber-300">{pendingManagerQuotes.length} Quotation(s) Exceed Approval Threshold</div>
                <div className="text-xs text-amber-200/75 mt-0.5">
                  {pendingManagerQuotes.map((r) => r.reference_number).join(', ')} awaiting your authorization.
                </div>
              </div>
              <button onClick={() => onOpenRepair(pendingManagerQuotes[0].id)} className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs cursor-pointer">
                Review
              </button>
            </div>
          )}
          {pendingAuthReqs.length > 0 && (
            <div className="p-4 rounded-xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-between">
              <div>
                <div className="text-sm font-semibold text-sky-300">{pendingAuthReqs.length} Purchase Requisition(s) Pending</div>
                <div className="text-xs text-sky-200/75 mt-0.5">Authorize before procurement or tendering can start.</div>
              </div>
              <button onClick={() => onNavigate('procurement')} className="px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 font-semibold text-xs cursor-pointer">
                Authorize
              </button>
            </div>
          )}
        </div>
      )}

      {/* KPI Cards */}
      {kpis && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <StatCard icon={<Car className="w-5 h-5 text-emerald-400" />} label="Vehicles Repaired" value={String(kpis.vehicles_repaired)} sub={`${kpis.active_repairs} active in shop`} />
          <StatCard icon={<DollarSign className="w-5 h-5 text-amber-400" />} label="Net Revenue" value={fmtCurrency(kpis.revenue_generated)} sub={`${fmtCurrency(kpis.outstanding_balance)} receivable`} />
          <StatCard icon={<Package className="w-5 h-5 text-sky-400" />} label="Parts Consumed Cost" value={fmtCurrency(kpis.parts_consumed_cost)} sub={`PO spend: ${fmtCurrency(kpis.procurement_spend)}`} />
          <StatCard icon={<Clock className="w-5 h-5 text-indigo-400" />} label="Avg Turnaround" value={`${kpis.avg_turnaround_hours} h`} sub="Arrival to tech closure" />
          <StatCard icon={<RotateCcw className="w-5 h-5 text-rose-400" />} label="Similar-Fault Return Rate" value={`${kpis.return_fault_rate_pct}%`} sub={`${kpis.repeat_fault_count} repeat fault case(s)`} />
        </div>
      )}

      {/* Charts + Bay/Staff Availability */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <h2 className="text-lg font-semibold text-white mb-1">Monthly Performance: Revenue vs. Expenses</h2>
          <p className="text-xs text-slate-400 mb-4">Comparing monthly invoiced revenue, parts consumed cost, and procurement spend.</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={overview?.monthlyComparison || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="month" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '0.75rem', color: '#f8fafc' }}
                />
                <Legend />
                <Bar dataKey="revenue" name="Revenue ($)" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                <Bar dataKey="parts_cost" name="Parts Consumed ($)" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                <Bar dataKey="procurement_cost" name="Procurement POs ($)" fill="#818cf8" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-white mb-3">Workshop Bays & Rigs</h2>
            <div className="space-y-2.5">
              {resources.bays.map((b) => (
                <div key={b.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-white">{b.name}</div>
                    <div className="text-[11px] text-slate-400">{b.capacity_tons}T • {b.current_repair_ref ? `Active: ${b.current_repair_ref}` : 'Open'}</div>
                  </div>
                  <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${b.current_repair_ref ? 'bg-amber-500/15 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                    {b.current_repair_ref ? 'Occupied' : 'Available'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-2">Mechanics Workload</h3>
            <div className="space-y-2">
              {resources.mechanics.map((m) => (
                <div key={m.id} className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div>
                    <div className="font-medium text-white">{m.full_name}</div>
                    <div className="text-slate-400">{m.specialty}</div>
                  </div>
                  <span className="font-mono text-amber-400 font-semibold">{m.active_jobs} jobs</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Most Costly Repair Operations */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
        <h2 className="text-lg font-semibold text-white mb-4">Most Costly Repair Operations</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="text-xs text-slate-400 border-b border-slate-800">
                <th className="pb-3 font-medium">Reference</th>
                <th className="pb-3 font-medium">Vehicle / Equipment</th>
                <th className="pb-3 font-medium">Category</th>
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 font-medium text-right">Labor Cost</th>
                <th className="pb-3 font-medium text-right">Parts Cost</th>
                <th className="pb-3 font-medium text-right">Quoted Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {(overview?.costlyRepairs || []).map((r: any) => (
                <tr key={r.id} onClick={() => onOpenRepair(r.id)} className="hover:bg-slate-800/40 cursor-pointer">
                  <td className="py-3 font-mono text-amber-400 font-semibold">{r.reference_number}</td>
                  <td className="py-3 text-white">{r.make} {r.model} <span className="text-xs text-slate-400">({r.registration_or_serial})</span></td>
                  <td className="py-3 text-slate-300">{r.fault_category}</td>
                  <td className="py-3"><StatusBadge value={r.status} /></td>
                  <td className="py-3 text-right text-slate-300">{fmtCurrency(r.labor_cost)}</td>
                  <td className="py-3 text-right text-slate-300">{fmtCurrency(r.parts_cost)}</td>
                  <td className="py-3 text-right font-semibold text-white">{fmtCurrency(Math.max(r.quoted_total, r.total_operational_cost))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub?: string }) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-medium text-slate-400">{label}</span>
        <div className="p-2 rounded-lg bg-slate-950 border border-slate-800">{icon}</div>
      </div>
      <div className="text-2xl font-bold text-white">{value}</div>
      {sub && <div className="text-xs text-slate-500 mt-1">{sub}</div>}
    </div>
  );
}
