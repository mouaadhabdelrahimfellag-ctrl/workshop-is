import React, { useEffect, useState } from 'react';
import { Plus, Search, AlertTriangle, Package, ArrowLeftRight, CheckCircle2, FilePlus2 } from 'lucide-react';
import { api } from '../api';
import { InventoryItem, PartRequest, User } from '../types';
import { Modal, StatusBadge, fmtCurrency } from '../components/Badge';

export function InventoryPage({ user }: { user: User }) {
  const [tab, setTab] = useState<'catalog' | 'requests' | 'movements'>('catalog');
  const [filter, setFilter] = useState<'all' | 'spare_part' | 'consumable' | 'tool' | 'low_stock' | 'expiring'>('all');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [partRequests, setPartRequests] = useState<PartRequest[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [reqModalPr, setReqModalPr] = useState<PartRequest | null>(null);
  const [reqForm, setReqForm] = useState({ estimated_unit_cost: '0', requires_tender: false, justification: '' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const [newItem, setNewItem] = useState({
    description: '', category: 'spare_part', brand: '', manufacturer_ref: '',
    country_of_origin: '', storage_location: '', available_quantity: '0',
    minimum_stock_level: '2', unit: 'pcs', purchase_price: '0', selling_price: '0',
    expiry_date: '', batch_number: '', warranty_period_months: '12'
  });

  async function load() {
    try {
      const q = new URLSearchParams();
      if (search) q.set('q', search);
      if (['spare_part', 'consumable', 'tool'].includes(filter)) q.set('category', filter);
      if (['low_stock', 'expiring'].includes(filter)) q.set('filter', filter);

      const [invRes, prRes, movRes] = await Promise.all([
        api(`/inventory?${q.toString()}`),
        api('/part-requests'),
        api('/stock-movements')
      ]);
      setItems(invRes.items);
      setSummary(invRes.summary);
      setPartRequests(prRes.partRequests);
      setMovements(movRes.movements);
    } catch (e: any) {
      setErr(e.message);
    }
  }

  useEffect(() => {
    load();
  }, [search, filter]);

  async function createItem(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    try {
      await api('/inventory', { method: 'POST', body: JSON.stringify(newItem) });
      setShowAddModal(false);
      setMsg('Inventory item added.');
      load();
    } catch (e: any) {
      setErr(e.message);
    }
  }

  async function handlePartRequest(pr: PartRequest, action: 'issue' | 'requisition' | 'reject') {
    setErr('');
    setMsg('');
    try {
      await api(`/part-requests/${pr.id}/handle`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          ...(action === 'requisition' ? {
            estimated_unit_cost: Number(reqForm.estimated_unit_cost),
            requires_tender: reqForm.requires_tender,
            justification: reqForm.justification
          } : {})
        })
      });
      setReqModalPr(null);
      setMsg(`Part request ${pr.request_number} processed (${action}).`);
      load();
    } catch (e: any) {
      setErr(e.message);
    }
  }

  const canManage = user.role === 'inventory_manager' || user.role === 'workshop_manager';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Spare Parts, Consumables & Tools Inventory</h1>
          <p className="text-sm text-slate-400">Real-time stock valuation, shortage & expiry alerts, movement tracking, and mechanic part issuance.</p>
        </div>
        {canManage && (
          <button onClick={() => setShowAddModal(true)} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm cursor-pointer">
            <Plus className="w-4 h-4" /> Add Inventory Item
          </button>
        )}
      </div>

      {msg && <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">{msg}</div>}
      {err && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">{err}</div>}

      {/* Valuation & Alert KPIs */}
      {summary && (
        <div className="grid sm:grid-cols-4 gap-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
            <div className="text-xs text-slate-400">Total Inventory Valuation</div>
            <div className="text-2xl font-bold text-emerald-400 mt-1">{fmtCurrency(summary.total_inventory_value)}</div>
            <div className="text-xs text-slate-500 mt-1">{summary.total_items} SKU(s) displayed</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
            <div className="text-xs text-slate-400">Low Stock Shortages</div>
            <div className="text-2xl font-bold text-amber-400 mt-1">{summary.low_stock_count}</div>
            <div className="text-xs text-slate-500 mt-1">At or below minimum stock level</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
            <div className="text-xs text-slate-400">Expired / Expiring Soon</div>
            <div className="text-2xl font-bold text-rose-400 mt-1">{summary.expired_count} / {summary.expiring_soon_count}</div>
            <div className="text-xs text-slate-500 mt-1">Within 45-day threshold</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
            <div className="text-xs text-slate-400">Pending Part Requests</div>
            <div className="text-2xl font-bold text-sky-400 mt-1">{partRequests.filter((p) => p.status === 'pending').length}</div>
            <div className="text-xs text-slate-500 mt-1">From mechanics</div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2 p-1 rounded-xl bg-slate-900 border border-slate-800">
          {[
            { id: 'catalog', label: 'Inventory Catalog', icon: Package },
            { id: 'requests', label: `Part Requests (${partRequests.filter((p) => p.status === 'pending').length} pending)`, icon: FilePlus2 },
            { id: 'movements', label: 'Stock Movements', icon: ArrowLeftRight }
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

        {tab === 'catalog' && (
          <div className="flex flex-wrap gap-2">
            <select value={filter} onChange={(e) => setFilter(e.target.value as any)} className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white">
              <option value="all">All Categories & Alerts</option>
              <option value="spare_part">Spare Parts</option>
              <option value="consumable">Consumables</option>
              <option value="tool">Tools</option>
              <option value="low_stock">⚠ Low Stock Only</option>
              <option value="expiring">⚠ Expired / Expiring Soon</option>
            </select>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search code, ref, brand..." className="pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white" />
            </div>
          </div>
        )}
      </div>

      {tab === 'catalog' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3">Code & Ref</th>
                  <th className="px-4 py-3">Description & Brand</th>
                  <th className="px-4 py-3">Origin / Location</th>
                  <th className="px-4 py-3">Batch / Expiry / Warranty</th>
                  <th className="px-4 py-3 text-right">Stock / Min</th>
                  <th className="px-4 py-3 text-right">Unit Cost / Value</th>
                  <th className="px-4 py-3">Flags</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {items.map((it) => (
                  <tr key={it.id} className="hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold text-amber-400">{it.code}</div>
                      <div className="text-slate-500">{it.manufacturer_ref}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-white text-sm">{it.description}</div>
                      <div className="text-slate-400">{it.brand} • <span className="capitalize">{it.category.replace('_', ' ')}</span></div>
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      <div>{it.storage_location}</div>
                      <div className="text-slate-500">Origin: {it.country_of_origin}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      <div>Batch: {it.batch_number || '—'}</div>
                      <div className="text-slate-400">
                        {it.expiry_date ? `Exp: ${it.expiry_date}` : `Warranty: ${it.warranty_period_months}m`}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className={`font-bold text-sm ${it.is_low_stock ? 'text-amber-400' : 'text-white'}`}>
                        {it.available_quantity} {it.unit}
                      </span>
                      <div className="text-slate-500">Min: {it.minimum_stock_level}</div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="text-slate-200">{fmtCurrency(it.purchase_price)}</div>
                      <div className="text-emerald-400 font-semibold">{fmtCurrency(it.stock_value)}</div>
                    </td>
                    <td className="px-4 py-3 space-y-1">
                      {it.is_low_stock && (
                        <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          <AlertTriangle className="w-3 h-3" /> Low Stock
                        </div>
                      )}
                      {it.is_expired && (
                        <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40">
                          Expired
                        </div>
                      )}
                      {it.is_expiring_soon && (
                        <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-orange-500/15 text-orange-300 border border-orange-500/30">
                          Expiring Soon
                        </div>
                      )}
                      {!it.is_low_stock && !it.is_expired && !it.is_expiring_soon && (
                        <span className="text-emerald-400 inline-flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> OK</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'requests' && (
        <div className="space-y-3">
          {partRequests.map((pr) => (
            <div key={pr.id} className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono font-semibold text-amber-400">{pr.request_number}</span>
                  <StatusBadge value={pr.status} />
                  <StatusBadge value={pr.urgency} />
                  <span className="text-xs text-slate-400">{pr.repair_ref} ({pr.make} {pr.model})</span>
                </div>
                <div className="text-sm font-medium text-white mt-1">{pr.quantity_requested}x {pr.requested_part_name}</div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Requested by {pr.mechanic_name} • {pr.part_code ? `Stock SKU ${pr.part_code}: ${pr.available_quantity} available` : 'Unlisted / Not in stock'}
                </div>
              </div>
              {canManage && pr.status === 'pending' && (
                <div className="flex gap-2">
                  {pr.inventory_item_id && (pr.available_quantity || 0) >= pr.quantity_requested && (
                    <button onClick={() => handlePartRequest(pr, 'issue')} className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-xs cursor-pointer">
                      Issue from Stock
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setReqModalPr(pr);
                      setReqForm({ estimated_unit_cost: '450', requires_tender: false, justification: `Required for ${pr.repair_ref} (${pr.request_number})` });
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs cursor-pointer"
                  >
                    Prepare Purchase Requisition
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'movements' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3 text-right">Qty</th>
                <th className="px-4 py-3">Reason & Repair File</th>
                <th className="px-4 py-3">Performed By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {movements.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3 text-slate-300">{m.movement_date}</td>
                  <td className="px-4 py-3"><StatusBadge value={m.movement_type === 'incoming' ? 'approved' : 'urgent'} /> <span className="ml-1 capitalize text-slate-300">{m.movement_type}</span></td>
                  <td className="px-4 py-3 text-white font-medium">{m.item_code} — {m.item_description}</td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-white">{m.movement_type === 'outgoing' ? '-' : '+'}{m.quantity} {m.unit}</td>
                  <td className="px-4 py-3 text-slate-300">{m.reason} {m.repair_ref ? <span className="font-mono text-amber-400">({m.repair_ref})</span> : ''}</td>
                  <td className="px-4 py-3 text-slate-400">{m.performed_by_name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Inventory Item Modal */}
      <Modal open={showAddModal} onClose={() => setShowAddModal(false)} title="Add Spare Part, Consumable or Tool">
        <form onSubmit={createItem} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="text-slate-400 block mb-1">Description *</label>
              <input required value={newItem.description} onChange={(e) => setNewItem({ ...newItem, description: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Category *</label>
              <select value={newItem.category} onChange={(e) => setNewItem({ ...newItem, category: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white">
                <option value="spare_part">Spare Part</option>
                <option value="consumable">Consumable</option>
                <option value="tool">Tool</option>
              </select>
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Brand *</label>
              <input required value={newItem.brand} onChange={(e) => setNewItem({ ...newItem, brand: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Manufacturer Reference *</label>
              <input required value={newItem.manufacturer_ref} onChange={(e) => setNewItem({ ...newItem, manufacturer_ref: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Country of Origin *</label>
              <input required value={newItem.country_of_origin} onChange={(e) => setNewItem({ ...newItem, country_of_origin: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Storage Location *</label>
              <input required value={newItem.storage_location} onChange={(e) => setNewItem({ ...newItem, storage_location: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Unit</label>
              <input value={newItem.unit} onChange={(e) => setNewItem({ ...newItem, unit: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Initial Quantity</label>
              <input type="number" value={newItem.available_quantity} onChange={(e) => setNewItem({ ...newItem, available_quantity: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Minimum Stock Level</label>
              <input type="number" value={newItem.minimum_stock_level} onChange={(e) => setNewItem({ ...newItem, minimum_stock_level: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Purchase Price ($)</label>
              <input type="number" step="0.01" value={newItem.purchase_price} onChange={(e) => setNewItem({ ...newItem, purchase_price: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Selling Price ($)</label>
              <input type="number" step="0.01" value={newItem.selling_price} onChange={(e) => setNewItem({ ...newItem, selling_price: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Batch Number</label>
              <input value={newItem.batch_number} onChange={(e) => setNewItem({ ...newItem, batch_number: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Expiry Date (Optional)</label>
              <input type="date" value={newItem.expiry_date} onChange={(e) => setNewItem({ ...newItem, expiry_date: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 cursor-pointer">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold cursor-pointer">Save Item</button>
          </div>
        </form>
      </Modal>

      {/* Convert Part Request to Purchase Requisition */}
      <Modal open={!!reqModalPr} onClose={() => setReqModalPr(null)} title={`Prepare Purchase Requisition — ${reqModalPr?.request_number || ''}`}>
        {reqModalPr && (
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-slate-200">
              Item: <strong>{reqModalPr.quantity_requested}x {reqModalPr.requested_part_name}</strong>
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Estimated Unit Cost ($)</label>
              <input type="number" value={reqForm.estimated_unit_cost} onChange={(e) => setReqForm({ ...reqForm, estimated_unit_cost: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
              <input type="checkbox" checked={reqForm.requires_tender} onChange={(e) => setReqForm({ ...reqForm, requires_tender: e.target.checked })} className="accent-amber-500" />
              Requires competitive bidding (Call for Tenders)
            </label>
            <div>
              <label className="text-slate-400 block mb-1">Justification</label>
              <textarea rows={2} value={reqForm.justification} onChange={(e) => setReqForm({ ...reqForm, justification: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setReqModalPr(null)} className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 cursor-pointer">Cancel</button>
              <button onClick={() => handlePartRequest(reqModalPr, 'requisition')} className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold cursor-pointer">Submit Requisition for Authorization</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
