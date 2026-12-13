import React, { useEffect, useState } from 'react';
import { Receipt, Plus, CreditCard, FileMinus2, Printer } from 'lucide-react';
import { api } from '../api';
import { Invoice, RepairFile, User } from '../types';
import { Modal, StatusBadge, fmtCurrency } from '../components/Badge';

export function BillingPage({ user }: { user: User }) {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [repairs, setRepairs] = useState<RepairFile[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [showGenModal, setShowGenModal] = useState(false);
  const [genRepairId, setGenRepairId] = useState('');
  const [genItems, setGenItems] = useState<any[]>([]);
  const [genDiscount, setGenDiscount] = useState('0');
  const [genTax, setGenTax] = useState('18');
  const [genNotes, setGenNotes] = useState('');

  const [payInvoice, setPayInvoice] = useState<Invoice | null>(null);
  const [payForm, setPayForm] = useState({ amount: '', payment_method: 'bank_transfer', reference: '', notes: '' });

  const [cnInvoice, setCnInvoice] = useState<Invoice | null>(null);
  const [cnForm, setCnForm] = useState({ amount: '', reason: '' });

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  async function load() {
    try {
      const [invRes, rfRes] = await Promise.all([
        api<{ invoices: Invoice[] }>('/invoices'),
        api<{ repairs: RepairFile[] }>('/repairs')
      ]);
      setInvoices(invRes.invoices);
      setRepairs(rfRes.repairs);
    } catch (e: any) {
      setErr(e.message);
    }
  }

  useEffect(() => {
    load();
  }, [user.id]);

  async function loadInvoicePreview(rfId: string) {
    setGenRepairId(rfId);
    if (!rfId) { setGenItems([]); return; }
    try {
      const prev = await api(`/repairs/${rfId}/invoice-preview`);
      setGenItems(prev.items || []);
      setGenDiscount(String(prev.discountAmount || 0));
      setGenTax(String(prev.taxRate || 18));
    } catch (e: any) {
      setErr(e.message);
    }
  }

  async function submitInvoice(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    try {
      await api('/invoices', {
        method: 'POST',
        body: JSON.stringify({
          repair_file_id: Number(genRepairId),
          items: genItems,
          discount_amount: Number(genDiscount),
          tax_rate: Number(genTax),
          notes: genNotes
        })
      });
      setShowGenModal(false);
      setMsg('Invoice generated successfully.');
      load();
    } catch (e: any) {
      setErr(e.message);
    }
  }

  async function submitPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payInvoice) return;
    setErr('');
    try {
      await api(`/invoices/${payInvoice.id}/payments`, { method: 'POST', body: JSON.stringify(payForm) });
      setPayInvoice(null);
      setMsg('Payment recorded.');
      load();
    } catch (e: any) {
      setErr(e.message);
    }
  }

  async function submitCreditNote(e: React.FormEvent) {
    e.preventDefault();
    if (!cnInvoice) return;
    setErr('');
    try {
      await api(`/invoices/${cnInvoice.id}/credit-notes`, { method: 'POST', body: JSON.stringify(cnForm) });
      setCnInvoice(null);
      setMsg('Credit note issued.');
      load();
    } catch (e: any) {
      setErr(e.message);
    }
  }

  const totalBilled = invoices.reduce((s, i) => s + i.total_amount, 0);
  const totalCollected = invoices.reduce((s, i) => s + i.amount_paid, 0);
  const totalOutstanding = invoices.reduce((s, i) => s + i.balance_due, 0);
  const previewSubtotal = genItems.reduce((s, it) => s + Number(it.quantity) * Number(it.unit_price), 0);
  const previewTotal = Math.max(0, previewSubtotal - Number(genDiscount)) * (1 + Number(genTax) / 100);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Invoicing, Payments & Credit Notes</h1>
          <p className="text-sm text-slate-400">Generate itemized invoices from accepted quotes, parts consumed & mechanic hours; track balances and credit notes.</p>
        </div>
        {user.role === 'workshop_manager' && (
          <button
            onClick={() => { setShowGenModal(true); setGenItems([]); setGenRepairId(''); }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Generate Invoice
          </button>
        )}
      </div>

      {msg && <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">{msg}</div>}
      {err && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">{err}</div>}

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400">Total Invoiced</div>
          <div className="text-2xl font-bold text-white mt-1">{fmtCurrency(totalBilled)}</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400">Payments Collected</div>
          <div className="text-2xl font-bold text-emerald-400 mt-1">{fmtCurrency(totalCollected)}</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400">Outstanding Balance Due</div>
          <div className="text-2xl font-bold text-amber-400 mt-1">{fmtCurrency(totalOutstanding)}</div>
        </div>
      </div>

      <div className="space-y-4">
        {invoices.map((inv) => (
          <div key={inv.id} className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <Receipt className="w-4 h-4 text-amber-400" />
                  <span className="font-mono font-bold text-amber-400">{inv.invoice_number}</span>
                  <StatusBadge value={inv.status} />
                  <span className="text-xs text-slate-400">Repair: {inv.repair_ref} ({inv.make} {inv.model})</span>
                </div>
                <div className="text-xs text-slate-300 mt-1">
                  Customer: <strong>{inv.company_name || `${inv.first_name} ${inv.last_name}`}</strong> • Issued: {inv.issue_date} • Due: {inv.due_date}
                </div>
              </div>
              <div className="text-right">
                <div className="text-lg font-bold text-white">{fmtCurrency(inv.total_amount)}</div>
                <div className="text-xs text-slate-400">
                  Paid: <span className="text-emerald-400">{fmtCurrency(inv.amount_paid)}</span>
                  {inv.credit_note_total > 0 && <> • Credit: <span className="text-purple-400">{fmtCurrency(inv.credit_note_total)}</span></>}
                  {' '}• Balance: <span className={inv.balance_due > 0 ? 'text-amber-400 font-semibold' : 'text-emerald-400'}>{fmtCurrency(inv.balance_due)}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800/70">
              <button onClick={() => setSelectedInvoice(inv)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-white cursor-pointer">
                <Printer className="w-3.5 h-3.5" /> View / Print Detail
              </button>
              {user.role === 'workshop_manager' && inv.balance_due > 0 && (
                <button
                  onClick={() => { setPayInvoice(inv); setPayForm({ amount: String(inv.balance_due), payment_method: 'bank_transfer', reference: '', notes: '' }); }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-xs cursor-pointer"
                >
                  <CreditCard className="w-3.5 h-3.5" /> Record Payment
                </button>
              )}
              {user.role === 'workshop_manager' && (
                <button
                  onClick={() => { setCnInvoice(inv); setCnForm({ amount: '', reason: '' }); }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-500/20 text-purple-300 border border-purple-500/30 text-xs cursor-pointer"
                >
                  <FileMinus2 className="w-3.5 h-3.5" /> Issue Credit Note
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Invoice Detail / Print Modal */}
      <Modal open={!!selectedInvoice} onClose={() => setSelectedInvoice(null)} title={`Invoice ${selectedInvoice?.invoice_number || ''}`} maxWidth="max-w-3xl">
        {selectedInvoice && (
          <div className="space-y-4 text-xs">
            <div className="flex justify-between p-4 rounded-xl bg-slate-950 border border-slate-800">
              <div>
                <div className="font-bold text-white text-sm">HeavyTorque Automotive & Equipment Workshop</div>
                <div className="text-slate-400">Bill To: {selectedInvoice.company_name || `${selectedInvoice.first_name} ${selectedInvoice.last_name}`}</div>
                <div className="text-slate-400">{selectedInvoice.customer_address} • {selectedInvoice.customer_phone}</div>
              </div>
              <div className="text-right">
                <div className="font-mono font-bold text-amber-400 text-sm">{selectedInvoice.invoice_number}</div>
                <div className="text-slate-400">Issue: {selectedInvoice.issue_date}</div>
                <div className="text-slate-400">Vehicle: {selectedInvoice.make} {selectedInvoice.model} ({selectedInvoice.registration_or_serial})</div>
              </div>
            </div>

            <table className="w-full text-left border border-slate-800 rounded-xl overflow-hidden">
              <thead className="bg-slate-950 text-slate-400">
                <tr>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Description</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="px-3 py-2 text-right">Unit Price</th>
                  <th className="px-3 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {selectedInvoice.items.map((it) => (
                  <tr key={it.id}>
                    <td className="px-3 py-2 capitalize text-slate-400">{it.item_type}</td>
                    <td className="px-3 py-2 text-white">{it.description}</td>
                    <td className="px-3 py-2 text-right text-slate-300">{it.quantity}</td>
                    <td className="px-3 py-2 text-right text-slate-300">{fmtCurrency(it.unit_price)}</td>
                    <td className="px-3 py-2 text-right font-semibold text-white">{fmtCurrency(it.total_price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-end">
              <div className="w-64 space-y-1 text-right">
                <div className="flex justify-between text-slate-400"><span>Subtotal:</span><span>{fmtCurrency(selectedInvoice.subtotal)}</span></div>
                <div className="flex justify-between text-slate-400"><span>Discount:</span><span>-{fmtCurrency(selectedInvoice.discount_amount)}</span></div>
                <div className="flex justify-between text-slate-400"><span>Tax ({selectedInvoice.tax_rate}%):</span><span>{fmtCurrency(selectedInvoice.tax_amount)}</span></div>
                <div className="flex justify-between text-white font-bold text-sm pt-1 border-t border-slate-800"><span>Total Due:</span><span>{fmtCurrency(selectedInvoice.total_amount)}</span></div>
                <div className="flex justify-between text-emerald-400"><span>Paid:</span><span>-{fmtCurrency(selectedInvoice.amount_paid)}</span></div>
                {selectedInvoice.credit_note_total > 0 && (
                  <div className="flex justify-between text-purple-400"><span>Credit Notes:</span><span>-{fmtCurrency(selectedInvoice.credit_note_total)}</span></div>
                )}
                <div className="flex justify-between text-amber-400 font-bold text-sm"><span>Balance Remaining:</span><span>{fmtCurrency(selectedInvoice.balance_due)}</span></div>
              </div>
            </div>

            {selectedInvoice.payments.length > 0 && (
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <div className="font-semibold text-white mb-1">Payments History</div>
                {selectedInvoice.payments.map((p) => (
                  <div key={p.id} className="text-slate-300">{p.payment_number} — {fmtCurrency(p.amount)} via {p.payment_method} on {p.payment_date} ({p.reference})</div>
                ))}
              </div>
            )}

            {selectedInvoice.credit_notes.length > 0 && (
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <div className="font-semibold text-purple-300 mb-1">Credit Notes</div>
                {selectedInvoice.credit_notes.map((c) => (
                  <div key={c.id} className="text-slate-300">{c.credit_note_number} — {fmtCurrency(c.amount)} on {c.issue_date}: {c.reason}</div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 no-print">
              <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold cursor-pointer">
                <Printer className="w-3.5 h-3.5" /> Print Invoice
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Generate Invoice Modal */}
      <Modal open={showGenModal} onClose={() => setShowGenModal(false)} title="Generate Invoice from Repair File" maxWidth="max-w-3xl">
        <form onSubmit={submitInvoice} className="space-y-4 text-xs">
          <div>
            <label className="text-slate-400 block mb-1">Select Repair File *</label>
            <select required value={genRepairId} onChange={(e) => loadInvoicePreview(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white">
              <option value="">Choose repair file...</option>
              {repairs.map((r) => (
                <option key={r.id} value={r.id}>{r.reference_number} — {r.make} {r.model} ({r.status})</option>
              ))}
            </select>
          </div>

          {genRepairId && (
            <>
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-white">Line Items (Auto-populated from Quote, Parts & Logged Hours)</span>
                  <button
                    type="button"
                    onClick={() => setGenItems([...genItems, { item_type: 'service', description: 'Additional Shop Service', quantity: 1, unit_price: 50, total_price: 50 }])}
                    className="text-amber-400 hover:underline cursor-pointer"
                  >
                    + Add Line
                  </button>
                </div>
                {genItems.map((it, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <select value={it.item_type} onChange={(e) => setGenItems(genItems.map((x, i) => i === idx ? { ...x, item_type: e.target.value } : x))} className="col-span-2 px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white">
                      <option value="labor">Labor</option>
                      <option value="part">Part</option>
                      <option value="service">Service</option>
                    </select>
                    <input value={it.description} onChange={(e) => setGenItems(genItems.map((x, i) => i === idx ? { ...x, description: e.target.value } : x))} className="col-span-5 px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
                    <input type="number" step="0.5" value={it.quantity} onChange={(e) => setGenItems(genItems.map((x, i) => i === idx ? { ...x, quantity: Number(e.target.value) } : x))} className="col-span-2 px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
                    <input type="number" step="0.01" value={it.unit_price} onChange={(e) => setGenItems(genItems.map((x, i) => i === idx ? { ...x, unit_price: Number(e.target.value) } : x))} className="col-span-2 px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
                    <button type="button" onClick={() => setGenItems(genItems.filter((_, i) => i !== idx))} className="col-span-1 text-rose-400 cursor-pointer">×</button>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">Discount ($)</label>
                  <input type="number" value={genDiscount} onChange={(e) => setGenDiscount(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Tax Rate (%)</label>
                  <input type="number" value={genTax} onChange={(e) => setGenTax(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
                </div>
                <div className="flex flex-col justify-end text-right">
                  <span className="text-slate-400">Calculated Total</span>
                  <span className="text-lg font-bold text-amber-400">{fmtCurrency(previewTotal)}</span>
                </div>
              </div>

              <input value={genNotes} onChange={(e) => setGenNotes(e.target.value)} placeholder="Payment terms or invoice notes..." className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowGenModal(false)} className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 cursor-pointer">Cancel</button>
            <button type="submit" disabled={!genRepairId || genItems.length === 0} className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold cursor-pointer disabled:opacity-50">Issue Invoice</button>
          </div>
        </form>
      </Modal>

      {/* Payment Modal */}
      <Modal open={!!payInvoice} onClose={() => setPayInvoice(null)} title={`Record Payment — ${payInvoice?.invoice_number || ''}`}>
        <form onSubmit={submitPayment} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-slate-400 block mb-1">Amount ($) *</label>
              <input type="number" step="0.01" required value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Payment Method</label>
              <select value={payForm.payment_method} onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white">
                <option value="bank_transfer">Bank Transfer</option>
                <option value="card">Card</option>
                <option value="cash">Cash</option>
                <option value="check">Check</option>
              </select>
            </div>
          </div>
          <input placeholder="Transaction Reference" value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPayInvoice(null)} className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 cursor-pointer">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-semibold cursor-pointer">Record Payment</button>
          </div>
        </form>
      </Modal>

      {/* Credit Note Modal */}
      <Modal open={!!cnInvoice} onClose={() => setCnInvoice(null)} title={`Issue Credit Note — ${cnInvoice?.invoice_number || ''}`}>
        <form onSubmit={submitCreditNote} className="space-y-3 text-xs">
          <div>
            <label className="text-slate-400 block mb-1">Credit Amount ($) *</label>
            <input type="number" step="0.01" required value={cnForm.amount} onChange={(e) => setCnForm({ ...cnForm, amount: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
          </div>
          <div>
            <label className="text-slate-400 block mb-1">Reason *</label>
            <textarea required rows={2} value={cnForm.reason} onChange={(e) => setCnForm({ ...cnForm, reason: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCnInvoice(null)} className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 cursor-pointer">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-purple-500 text-white font-semibold cursor-pointer">Issue Credit Note</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
