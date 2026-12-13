import React, { useEffect, useState } from 'react';
import {
  FileCheck, Gavel, ShoppingCart, ShieldAlert, Building2, Plus, Check, XCircle, Truck, Upload
} from 'lucide-react';
import { api } from '../api';
import {
  PurchaseRequisition, Tender, PurchaseOrder, NonConformityReport, Supplier, User
} from '../types';
import { Modal, StatusBadge, fmtCurrency } from '../components/Badge';

export function ProcurementPage({ user }: { user: User }) {
  const [tab, setTab] = useState<'requisitions' | 'tenders' | 'orders' | 'ncrs' | 'suppliers'>('requisitions');
  const [requisitions, setRequisitions] = useState<PurchaseRequisition[]>([]);
  const [tenders, setTenders] = useState<Tender[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [ncrs, setNcrs] = useState<NonConformityReport[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Modals
  const [showReqModal, setShowReqModal] = useState(false);
  const [newReq, setNewReq] = useState({ item_description: '', quantity_needed: '1', estimated_unit_cost: '0', justification: '', requires_tender: true });

  const [tenderReq, setTenderReq] = useState<PurchaseRequisition | null>(null);
  const [tenderForm, setTenderForm] = useState({ title: '', technical_specifications: '', submission_deadline: '2026-12-10', supplier_ids: [] as number[] });

  const [bidTender, setBidTender] = useState<Tender | null>(null);
  const [bidForm, setBidForm] = useState({ supplier_id: '', proposed_unit_price: '', delivery_time_days: '5', warranty_months: '12', technical_compliance_notes: '', validity_until: '2026-12-30' });

  const [directPoReq, setDirectPoReq] = useState<PurchaseRequisition | null>(null);
  const [directPoForm, setDirectPoForm] = useState({ supplier_id: '', unit_price: '0', expected_delivery_date: '2026-12-08', notes: '' });

  const [receivePo, setReceivePo] = useState<PurchaseOrder | null>(null);
  const [receiveDocRef, setReceiveDocRef] = useState('');
  const [receiveItems, setReceiveItems] = useState<any[]>([]);

  const [editNcr, setEditNcr] = useState<NonConformityReport | null>(null);
  const [ncrUpdate, setNcrUpdate] = useState({ disposition: 'returned_to_supplier', status: 'returned', return_date: new Date().toISOString().slice(0, 10), return_tracking_ref: '', evidence_notes: '' });
  const [ncrFile, setNcrFile] = useState<File | null>(null);

  const [showSupModal, setShowSupModal] = useState(false);
  const [supForm, setSupForm] = useState({ name: '', contact_person: '', email: '', phone: '', address: '', country: '', specialties: '' });

  async function load() {
    try {
      const [r1, r2, r3, r4, r5] = await Promise.all([
        api<{ requisitions: PurchaseRequisition[] }>('/requisitions'),
        api<{ tenders: Tender[] }>('/tenders'),
        api<{ purchaseOrders: PurchaseOrder[] }>('/purchase-orders'),
        api<{ ncrs: NonConformityReport[] }>('/ncrs'),
        api<{ suppliers: Supplier[] }>('/suppliers')
      ]);
      setRequisitions(r1.requisitions);
      setTenders(r2.tenders);
      setOrders(r3.purchaseOrders);
      setNcrs(r4.ncrs);
      setSuppliers(r5.suppliers);
    } catch (e: any) {
      setErr(e.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function runAction(fn: () => Promise<any>, okText: string) {
    setErr('');
    setMsg('');
    try {
      await fn();
      setMsg(okText);
      await load();
    } catch (e: any) {
      setErr(e.message);
    }
  }

  function openReceiveModal(po: PurchaseOrder) {
    setReceivePo(po);
    setReceiveDocRef(`BL-${po.po_number.slice(-4)}`);
    setReceiveItems(
      po.items.map((it) => {
        const remaining = Math.max(0, it.quantity_ordered - it.quantity_received_approved);
        return {
          po_item_id: it.id,
          description: it.description,
          part_ref: it.part_ref,
          quantity_ordered: it.quantity_ordered,
          quantity_delivered: remaining || it.quantity_ordered,
          quantity_approved: remaining || it.quantity_ordered,
          quantity_non_compliant: 0,
          part_ref_verified: true,
          physical_condition: 'good',
          batch_number: '',
          expiry_date: '',
          conformity_cert_verified: true,
          conformity_approved: true,
          defect_description: '',
          notes: ''
        };
      })
    );
  }

  const isManager = user.role === 'workshop_manager';
  const canProcure = user.role === 'inventory_manager' || isManager;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Procurement, Tendering & Conformity Control</h1>
          <p className="text-sm text-slate-400">Authorize requisitions, compare competitive tender bids, track PO deliveries, and isolate non-compliant receipts.</p>
        </div>
        {canProcure && (
          <button onClick={() => setShowReqModal(true)} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm cursor-pointer">
            <Plus className="w-4 h-4" /> New Purchase Requisition
          </button>
        )}
      </div>

      {msg && <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">{msg}</div>}
      {err && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">{err}</div>}

      <div className="flex flex-wrap gap-2 p-1 rounded-xl bg-slate-900 border border-slate-800 w-fit">
        {[
          { id: 'requisitions', label: `Requisitions (${requisitions.length})`, icon: FileCheck },
          { id: 'tenders', label: `Tenders & Bids (${tenders.length})`, icon: Gavel },
          { id: 'orders', label: `Purchase Orders (${orders.length})`, icon: ShoppingCart },
          { id: 'ncrs', label: `Non-Conformity Reports (${ncrs.filter((n) => n.status === 'open').length} open)`, icon: ShieldAlert },
          { id: 'suppliers', label: `Suppliers (${suppliers.length})`, icon: Building2 }
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${tab === t.id ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-400 hover:text-white'}`}
          >
            <t.icon className="w-3.5 h-3.5" /> {t.label}
          </button>
        ))}
      </div>

      {/* REQUISITIONS */}
      {tab === 'requisitions' && (
        <div className="space-y-3">
          {requisitions.map((req) => (
            <div key={req.id} className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono font-semibold text-amber-400">{req.requisition_number}</span>
                  <StatusBadge value={req.status} />
                  {req.requires_tender ? <span className="text-[11px] px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">Competitive Tender</span> : null}
                </div>
                <div className="text-sm font-medium text-white mt-1">{req.quantity_needed}x {req.item_description}</div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Est. Cost: {fmtCurrency(req.quantity_needed * req.estimated_unit_cost)} • Prepared by {req.prepared_by_name} • {req.justification}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {isManager && req.status === 'pending_authorization' && (
                  <>
                    <button onClick={() => runAction(() => api(`/requisitions/${req.id}/authorize`, { method: 'POST', body: JSON.stringify({ decision: 'authorize' }) }), 'Requisition authorized.')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-xs cursor-pointer">
                      <Check className="w-3.5 h-3.5" /> Authorize
                    </button>
                    <button onClick={() => runAction(() => api(`/requisitions/${req.id}/authorize`, { method: 'POST', body: JSON.stringify({ decision: 'reject', rejection_reason: 'Budget hold' }) }), 'Requisition rejected.')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/40 text-xs cursor-pointer">
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  </>
                )}
                {canProcure && req.status === 'authorized' && (
                  <>
                    <button
                      onClick={() => {
                        setTenderReq(req);
                        setTenderForm({ title: req.item_description, technical_specifications: req.justification, submission_deadline: '2026-12-10', supplier_ids: suppliers.map((s) => s.id) });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-indigo-500 text-white font-semibold text-xs cursor-pointer"
                    >
                      Launch Call for Tenders
                    </button>
                    <button
                      onClick={() => {
                        setDirectPoReq(req);
                        setDirectPoForm({ supplier_id: suppliers[0] ? String(suppliers[0].id) : '', unit_price: String(req.estimated_unit_cost), expected_delivery_date: '2026-12-08', notes: req.justification });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs cursor-pointer"
                    >
                      Issue Direct PO
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TENDERS & BID COMPARISON */}
      {tab === 'tenders' && (
        <div className="space-y-5">
          {tenders.map((t) => (
            <div key={t.id} className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-bold text-amber-400">{t.tender_number}</span>
                    <StatusBadge value={t.status} />
                    <span className="text-xs text-slate-400">Requisition: {t.requisition_number} ({t.quantity_needed} units)</span>
                  </div>
                  <h3 className="text-base font-semibold text-white mt-1">{t.title}</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Specs: {t.technical_specifications} • Deadline: {t.submission_deadline}</p>
                </div>
                {canProcure && t.status !== 'awarded' && (
                  <button
                    onClick={() => {
                      setBidTender(t);
                      setBidForm({ supplier_id: suppliers[0] ? String(suppliers[0].id) : '', proposed_unit_price: '', delivery_time_days: '5', warranty_months: '12', technical_compliance_notes: '', validity_until: '2026-12-30' });
                    }}
                    className="px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 font-semibold text-xs cursor-pointer"
                  >
                    + Record Supplier Bid
                  </button>
                )}
              </div>

              <div className="text-xs text-slate-400">
                Invited Suppliers: {t.invited_suppliers.map((s) => s.name).join(', ') || 'None'}
              </div>

              {/* Bid Comparison Table */}
              {t.bids.length === 0 ? (
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-500">No supplier bids received yet.</div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-800">
                  <table className="w-full text-xs text-left bg-slate-950">
                    <thead className="text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="px-4 py-2.5">Supplier</th>
                        <th className="px-4 py-2.5 text-right">Unit / Total Price</th>
                        <th className="px-4 py-2.5 text-center">Delivery</th>
                        <th className="px-4 py-2.5 text-center">Warranty</th>
                        <th className="px-4 py-2.5">Technical Notes</th>
                        <th className="px-4 py-2.5">Received / Valid</th>
                        <th className="px-4 py-2.5">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {t.bids.map((b) => (
                        <tr key={b.id} className={b.status === 'selected' ? 'bg-emerald-500/10' : ''}>
                          <td className="px-4 py-3 font-medium text-white">
                            {b.supplier_name}
                            <div className="text-[11px] text-slate-400">{b.supplier_country} • ★ {b.supplier_rating}</div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="font-bold text-amber-400">{fmtCurrency(b.total_price)}</div>
                            <div className="text-slate-400">{fmtCurrency(b.proposed_unit_price)} / unit</div>
                          </td>
                          <td className="px-4 py-3 text-center text-slate-200">{b.delivery_time_days} days</td>
                          <td className="px-4 py-3 text-center text-slate-200">{b.warranty_months} mos</td>
                          <td className="px-4 py-3 text-slate-300 max-w-xs">{b.technical_compliance_notes}</td>
                          <td className="px-4 py-3 text-slate-400">
                            <div>Rx: {b.received_date}</div>
                            <div>Exp: {b.validity_until}</div>
                          </td>
                          <td className="px-4 py-3">
                            {b.status !== 'submitted' ? (
                              <StatusBadge value={b.status} />
                            ) : isManager && t.status !== 'awarded' ? (
                              <button
                                onClick={() => runAction(() => api(`/tenders/${t.id}/award`, { method: 'POST', body: JSON.stringify({ bid_id: b.id }) }), `Bid selected and Purchase Order created!`)}
                                className="px-3 py-1 rounded-lg bg-emerald-500 text-slate-950 font-semibold cursor-pointer"
                              >
                                Select & Authorize PO
                              </button>
                            ) : (
                              <StatusBadge value={b.status} />
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* PURCHASE ORDERS & RECEIVING */}
      {tab === 'orders' && (
        <div className="space-y-4">
          {orders.map((po) => (
            <div key={po.id} className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-bold text-amber-400">{po.po_number}</span>
                    <StatusBadge value={po.status} />
                    <span className="text-xs text-slate-300 font-medium">{po.supplier_name}</span>
                  </div>
                  <div className="text-xs text-slate-400 mt-1">
                    Ordered: {po.order_date} • Expected Delivery: {po.expected_delivery_date} • Authorized by: {po.authorized_by_name || 'Manager'}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-lg font-bold text-white">{fmtCurrency(po.total_amount)}</div>
                  {canProcure && po.status !== 'received' && po.status !== 'closed' && (
                    <button
                      onClick={() => openReceiveModal(po)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-xs cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5" /> Receive & Inspect Delivery
                    </button>
                  )}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-2 text-xs">
                {po.items.map((it) => (
                  <div key={it.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex justify-between">
                    <div>
                      <div className="font-medium text-white">{it.description}</div>
                      <div className="text-slate-400">Ref: {it.part_ref} • Ordered: {it.quantity_ordered}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-emerald-400">Approved: {it.quantity_received_approved}</div>
                      {it.quantity_rejected > 0 && <div className="text-rose-400">Rejected (NCR): {it.quantity_rejected}</div>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* NON-CONFORMITY REPORTS */}
      {tab === 'ncrs' && (
        <div className="space-y-3">
          {ncrs.map((n) => (
            <div key={n.id} className="p-4 rounded-2xl bg-slate-900 border border-rose-500/30 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono font-bold text-rose-400">{n.ncr_number}</span>
                  <StatusBadge value={n.status} />
                  <StatusBadge value={n.disposition} />
                  <span className="text-xs text-slate-400">{n.po_number} / {n.receipt_number} • {n.supplier_name}</span>
                </div>
                <div className="text-sm font-semibold text-white">{n.quantity_affected}x {n.part_description} ({n.part_ref})</div>
                <div className="text-xs text-rose-200/80">Defect: {n.defect_description}</div>
                <div className="text-xs text-slate-400">
                  Evidence: {n.evidence_notes || 'None'}
                  {n.evidence_file_path && (
                    <a href={n.evidence_file_path} target="_blank" rel="noreferrer" className="ml-2 text-amber-400 underline">View Evidence File</a>
                  )}
                  {n.return_tracking_ref && <span className="ml-2 text-sky-300">• Return Ref: {n.return_tracking_ref} ({n.return_date})</span>}
                </div>
              </div>
              {canProcure && (
                <button
                  onClick={() => {
                    setEditNcr(n);
                    setNcrUpdate({
                      disposition: n.disposition,
                      status: n.status,
                      return_date: n.return_date || new Date().toISOString().slice(0, 10),
                      return_tracking_ref: n.return_tracking_ref || '',
                      evidence_notes: n.evidence_notes || ''
                    });
                    setNcrFile(null);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-white cursor-pointer"
                >
                  Update Return / Evidence
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* SUPPLIERS */}
      {tab === 'suppliers' && (
        <div className="space-y-4">
          {canProcure && (
            <div className="flex justify-end">
              <button onClick={() => setShowSupModal(true)} className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-white font-medium cursor-pointer">
                + Register Supplier
              </button>
            </div>
          )}
          <div className="grid md:grid-cols-3 gap-4">
            {suppliers.map((s) => (
              <div key={s.id} className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2 text-xs">
                <div className="flex justify-between items-center">
                  <span className="font-mono text-amber-400 font-semibold">{s.supplier_code}</span>
                  <span className="text-amber-300">★ {s.rating}</span>
                </div>
                <div className="text-sm font-semibold text-white">{s.name}</div>
                <div className="text-slate-400">{s.specialties}</div>
                <div className="text-slate-300 pt-1">{s.contact_person} • {s.phone}</div>
                <div className="text-slate-400">{s.email} • {s.country}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modals */}
      <Modal open={showReqModal} onClose={() => setShowReqModal(false)} title="Prepare Purchase Requisition">
        <div className="space-y-3 text-xs">
          <div>
            <label className="text-slate-400 block mb-1">Item Description *</label>
            <input value={newReq.item_description} onChange={(e) => setNewReq({ ...newReq, item_description: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-slate-400 block mb-1">Quantity Needed *</label>
              <input type="number" value={newReq.quantity_needed} onChange={(e) => setNewReq({ ...newReq, quantity_needed: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Estimated Unit Cost ($)</label>
              <input type="number" value={newReq.estimated_unit_cost} onChange={(e) => setNewReq({ ...newReq, estimated_unit_cost: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
          </div>
          <label className="flex items-center gap-2 text-slate-200">
            <input type="checkbox" checked={newReq.requires_tender} onChange={(e) => setNewReq({ ...newReq, requires_tender: e.target.checked })} className="accent-amber-500" />
            Requires competitive bidding (Call for Tenders)
          </label>
          <div>
            <label className="text-slate-400 block mb-1">Justification *</label>
            <textarea rows={2} value={newReq.justification} onChange={(e) => setNewReq({ ...newReq, justification: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
          </div>
          <div className="flex justify-end gap-2">
            <button onClick={() => setShowReqModal(false)} className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 cursor-pointer">Cancel</button>
            <button onClick={() => runAction(async () => { await api('/requisitions', { method: 'POST', body: JSON.stringify(newReq) }); setShowReqModal(false); }, 'Requisition submitted for Workshop Manager authorization.')} className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold cursor-pointer">Submit Requisition</button>
          </div>
        </div>
      </Modal>

      <Modal open={!!tenderReq} onClose={() => setTenderReq(null)} title={`Launch Call for Tenders — ${tenderReq?.requisition_number || ''}`}>
        {tenderReq && (
          <div className="space-y-3 text-xs">
            <div>
              <label className="text-slate-400 block mb-1">Tender Title</label>
              <input value={tenderForm.title} onChange={(e) => setTenderForm({ ...tenderForm, title: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Technical Specifications</label>
              <textarea rows={2} value={tenderForm.technical_specifications} onChange={(e) => setTenderForm({ ...tenderForm, technical_specifications: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Submission Deadline</label>
              <input type="date" value={tenderForm.submission_deadline} onChange={(e) => setTenderForm({ ...tenderForm, submission_deadline: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Invite Suppliers</label>
              <div className="space-y-1.5">
                {suppliers.map((s) => (
                  <label key={s.id} className="flex items-center gap-2 text-slate-200">
                    <input
                      type="checkbox"
                      checked={tenderForm.supplier_ids.includes(s.id)}
                      onChange={(e) => setTenderForm({
                        ...tenderForm,
                        supplier_ids: e.target.checked ? [...tenderForm.supplier_ids, s.id] : tenderForm.supplier_ids.filter((id) => id !== s.id)
                      })}
                    />
                    {s.name} ({s.country})
                  </label>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setTenderReq(null)} className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 cursor-pointer">Cancel</button>
              <button onClick={() => runAction(async () => { await api('/tenders', { method: 'POST', body: JSON.stringify({ ...tenderForm, requisition_id: tenderReq.id }) }); setTenderReq(null); setTab('tenders'); }, 'Call for tenders launched.')} className="px-4 py-2 rounded-lg bg-indigo-500 text-white font-semibold cursor-pointer">Launch Tender</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!bidTender} onClose={() => setBidTender(null)} title={`Record Bid — ${bidTender?.tender_number || ''}`}>
        {bidTender && (
          <div className="space-y-3 text-xs">
            <div>
              <label className="text-slate-400 block mb-1">Supplier</label>
              <select value={bidForm.supplier_id} onChange={(e) => setBidForm({ ...bidForm, supplier_id: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white">
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-slate-400 block mb-1">Unit Price ($)</label>
                <input type="number" value={bidForm.proposed_unit_price} onChange={(e) => setBidForm({ ...bidForm, proposed_unit_price: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Delivery (Days)</label>
                <input type="number" value={bidForm.delivery_time_days} onChange={(e) => setBidForm({ ...bidForm, delivery_time_days: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Warranty (Mos)</label>
                <input type="number" value={bidForm.warranty_months} onChange={(e) => setBidForm({ ...bidForm, warranty_months: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
              </div>
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Quotation Validity Until</label>
              <input type="date" value={bidForm.validity_until} onChange={(e) => setBidForm({ ...bidForm, validity_until: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Technical Compliance Notes</label>
              <textarea rows={2} value={bidForm.technical_compliance_notes} onChange={(e) => setBidForm({ ...bidForm, technical_compliance_notes: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setBidTender(null)} className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 cursor-pointer">Cancel</button>
              <button onClick={() => runAction(async () => { await api(`/tenders/${bidTender.id}/bids`, { method: 'POST', body: JSON.stringify(bidForm) }); setBidTender(null); }, 'Supplier bid recorded.')} className="px-4 py-2 rounded-lg bg-sky-500 text-slate-950 font-semibold cursor-pointer">Save Bid</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!directPoReq} onClose={() => setDirectPoReq(null)} title={`Issue Purchase Order — ${directPoReq?.requisition_number || ''}`}>
        {directPoReq && (
          <div className="space-y-3 text-xs">
            <div>
              <label className="text-slate-400 block mb-1">Supplier</label>
              <select value={directPoForm.supplier_id} onChange={(e) => setDirectPoForm({ ...directPoForm, supplier_id: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white">
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-slate-400 block mb-1">Unit Price ($)</label>
                <input type="number" value={directPoForm.unit_price} onChange={(e) => setDirectPoForm({ ...directPoForm, unit_price: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Expected Delivery</label>
                <input type="date" value={directPoForm.expected_delivery_date} onChange={(e) => setDirectPoForm({ ...directPoForm, expected_delivery_date: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDirectPoReq(null)} className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 cursor-pointer">Cancel</button>
              <button
                onClick={() => runAction(async () => {
                  await api('/purchase-orders', {
                    method: 'POST',
                    body: JSON.stringify({
                      requisition_id: directPoReq.id,
                      supplier_id: Number(directPoForm.supplier_id),
                      expected_delivery_date: directPoForm.expected_delivery_date,
                      notes: directPoForm.notes,
                      items: [{
                        inventory_item_id: directPoReq.inventory_item_id,
                        part_ref: directPoReq.item_code || 'OEM-REF',
                        description: directPoReq.item_description,
                        quantity_ordered: directPoReq.quantity_needed,
                        unit_price: Number(directPoForm.unit_price)
                      }]
                    })
                  });
                  setDirectPoReq(null);
                  setTab('orders');
                }, 'Purchase Order issued.')}
                className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold cursor-pointer"
              >
                Create Purchase Order
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Goods Receipt & Conformity Inspection Modal */}
      <Modal open={!!receivePo} onClose={() => setReceivePo(null)} title={`Receiving & Conformity Inspection — ${receivePo?.po_number || ''}`} maxWidth="max-w-4xl">
        {receivePo && (
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200">
              Only quantities with <strong>Conformity Approved</strong> enabled will be added to available stock. Non-compliant items are automatically quarantined in a Non-Conformity Report (NCR).
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Supplier Delivery Note / Doc Ref *</label>
              <input value={receiveDocRef} onChange={(e) => setReceiveDocRef(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>

            {receiveItems.map((it, idx) => (
              <div key={it.po_item_id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex justify-between font-semibold text-white">
                  <span>{it.description} (Ref: {it.part_ref})</span>
                  <span className="text-slate-400">Ordered: {it.quantity_ordered}</span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  <div>
                    <label className="text-slate-400 block mb-1">Delivered Qty</label>
                    <input type="number" value={it.quantity_delivered} onChange={(e) => setReceiveItems(receiveItems.map((r, i) => i === idx ? { ...r, quantity_delivered: Number(e.target.value) } : r))} className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Approved Qty</label>
                    <input type="number" value={it.quantity_approved} onChange={(e) => setReceiveItems(receiveItems.map((r, i) => i === idx ? { ...r, quantity_approved: Number(e.target.value) } : r))} className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Non-Compliant Qty</label>
                    <input type="number" value={it.quantity_non_compliant} onChange={(e) => setReceiveItems(receiveItems.map((r, i) => i === idx ? { ...r, quantity_non_compliant: Number(e.target.value) } : r))} className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Condition</label>
                    <select value={it.physical_condition} onChange={(e) => setReceiveItems(receiveItems.map((r, i) => i === idx ? { ...r, physical_condition: e.target.value } : r))} className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white">
                      <option value="good">Good</option>
                      <option value="damaged">Damaged</option>
                      <option value="defective">Defective</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Batch Number</label>
                    <input value={it.batch_number} onChange={(e) => setReceiveItems(receiveItems.map((r, i) => i === idx ? { ...r, batch_number: e.target.value } : r))} className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white" />
                  </div>
                </div>
                <div className="flex flex-wrap gap-4 text-slate-200">
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" checked={it.part_ref_verified} onChange={(e) => setReceiveItems(receiveItems.map((r, i) => i === idx ? { ...r, part_ref_verified: e.target.checked } : r))} />
                    Part Reference Verified
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" checked={it.conformity_cert_verified} onChange={(e) => setReceiveItems(receiveItems.map((r, i) => i === idx ? { ...r, conformity_cert_verified: e.target.checked } : r))} />
                    Certificate of Conformity Verified
                  </label>
                  <label className="flex items-center gap-1.5 font-semibold text-emerald-300">
                    <input type="checkbox" checked={it.conformity_approved} onChange={(e) => setReceiveItems(receiveItems.map((r, i) => i === idx ? { ...r, conformity_approved: e.target.checked } : r))} />
                    Approve Conformity for Stock Entry
                  </label>
                </div>
                {(it.quantity_non_compliant > 0 || !it.conformity_approved) && (
                  <input
                    value={it.defect_description}
                    onChange={(e) => setReceiveItems(receiveItems.map((r, i) => i === idx ? { ...r, defect_description: e.target.value } : r))}
                    placeholder="Describe non-conformity defect for NCR..."
                    className="w-full px-2.5 py-1.5 rounded-lg bg-rose-950/30 border border-rose-500/40 text-white"
                  />
                )}
              </div>
            ))}

            <div className="flex justify-end gap-2">
              <button onClick={() => setReceivePo(null)} className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 cursor-pointer">Cancel</button>
              <button
                onClick={() => runAction(async () => {
                  await api(`/purchase-orders/${receivePo.id}/receive`, {
                    method: 'POST',
                    body: JSON.stringify({ supplier_doc_ref: receiveDocRef, items: receiveItems })
                  });
                  setReceivePo(null);
                }, 'Delivery inspection recorded.')}
                className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-semibold cursor-pointer"
              >
                Complete Inspection & Process Receipt
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Update NCR Modal */}
      <Modal open={!!editNcr} onClose={() => setEditNcr(null)} title={`Manage Non-Conformity — ${editNcr?.ncr_number || ''}`}>
        {editNcr && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-slate-400 block mb-1">Disposition</label>
                <select value={ncrUpdate.disposition} onChange={(e) => setNcrUpdate({ ...ncrUpdate, disposition: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white">
                  <option value="isolated_quarantine">Isolated in Quarantine</option>
                  <option value="returned_to_supplier">Returned to Supplier</option>
                  <option value="replacement_requested">Replacement Requested</option>
                </select>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Status</label>
                <select value={ncrUpdate.status} onChange={(e) => setNcrUpdate({ ...ncrUpdate, status: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white">
                  <option value="open">Open</option>
                  <option value="returned">Returned</option>
                  <option value="resolved">Resolved</option>
                </select>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Return Date</label>
                <input type="date" value={ncrUpdate.return_date} onChange={(e) => setNcrUpdate({ ...ncrUpdate, return_date: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Return Tracking Ref</label>
                <input value={ncrUpdate.return_tracking_ref} onChange={(e) => setNcrUpdate({ ...ncrUpdate, return_tracking_ref: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
              </div>
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Inspection Evidence Notes</label>
              <textarea rows={2} value={ncrUpdate.evidence_notes} onChange={(e) => setNcrUpdate({ ...ncrUpdate, evidence_notes: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Attach Evidence Photo / Document</label>
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800 text-white cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> {ncrFile ? ncrFile.name : 'Choose File'}
                <input type="file" className="hidden" onChange={(e) => setNcrFile(e.target.files?.[0] || null)} />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setEditNcr(null)} className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 cursor-pointer">Cancel</button>
              <button
                onClick={() => runAction(async () => {
                  const fd = new FormData();
                  fd.append('disposition', ncrUpdate.disposition);
                  fd.append('status', ncrUpdate.status);
                  fd.append('return_date', ncrUpdate.return_date);
                  fd.append('return_tracking_ref', ncrUpdate.return_tracking_ref);
                  fd.append('evidence_notes', ncrUpdate.evidence_notes);
                  if (ncrFile) fd.append('evidence_file', ncrFile);
                  await api(`/ncrs/${editNcr.id}`, { method: 'PUT', body: fd });
                  setEditNcr(null);
                }, 'NCR updated.')}
                className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold cursor-pointer"
              >
                Save NCR Update
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={showSupModal} onClose={() => setShowSupModal(false)} title="Register Supplier">
        <div className="space-y-3 text-xs">
          <input placeholder="Supplier Name *" value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
          <div className="grid grid-cols-2 gap-2">
            <input placeholder="Contact Person" value={supForm.contact_person} onChange={(e) => setSupForm({ ...supForm, contact_person: e.target.value })} className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            <input placeholder="Country" value={supForm.country} onChange={(e) => setSupForm({ ...supForm, country: e.target.value })} className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            <input placeholder="Email *" value={supForm.email} onChange={(e) => setSupForm({ ...supForm, email: e.target.value })} className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            <input placeholder="Phone *" value={supForm.phone} onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })} className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
          </div>
          <input placeholder="Specialties (e.g., Hydraulics, Volvo, Bosch)" value={supForm.specialties} onChange={(e) => setSupForm({ ...supForm, specialties: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
          <div className="flex justify-end gap-2">
            <button onClick={() => setShowSupModal(false)} className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 cursor-pointer">Cancel</button>
            <button onClick={() => runAction(async () => { await api('/suppliers', { method: 'POST', body: JSON.stringify(supForm) }); setShowSupModal(false); }, 'Supplier registered.')} className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold cursor-pointer">Save Supplier</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
