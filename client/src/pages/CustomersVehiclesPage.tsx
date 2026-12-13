import React, { useEffect, useState } from 'react';
import { Plus, Search, Truck, Car, History, UserPlus } from 'lucide-react';
import { api } from '../api';
import { Customer, Vehicle, User } from '../types';
import { Modal, StatusBadge, fmtCurrency } from '../components/Badge';

export function CustomersVehiclesPage({
  user,
  onOpenRepair
}: {
  user: User;
  onOpenRepair: (id: number) => void;
}) {
  const [tab, setTab] = useState<'vehicles' | 'customers'>('vehicles');
  const [search, setSearch] = useState('');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [showCustModal, setShowCustModal] = useState(false);
  const [showVehModal, setShowVehModal] = useState(false);
  const [historyData, setHistoryData] = useState<{ vehicle: Vehicle; repairs: any[] } | null>(null);
  const [error, setError] = useState('');

  const [custForm, setCustForm] = useState({
    first_name: '', last_name: '', company_name: '', address: '', phone: '', email: ''
  });
  const [vehForm, setVehForm] = useState({
    customer_id: '', category: 'heavy_equipment', registration_or_serial: '',
    make: '', model: '', year: '2022', usage_value: '0', usage_unit: 'hours', fuel_type: 'Diesel', technical_specs: ''
  });

  async function load() {
    try {
      const [cRes, vRes] = await Promise.all([
        api<{ customers: Customer[] }>(`/customers?q=${encodeURIComponent(search)}`),
        api<{ vehicles: Vehicle[] }>(`/vehicles?q=${encodeURIComponent(search)}`)
      ]);
      setCustomers(cRes.customers);
      setVehicles(vRes.vehicles);
      if (user.role === 'customer' && cRes.customers[0]) {
        setVehForm((f) => ({ ...f, customer_id: String(cRes.customers[0].id) }));
      }
    } catch (e: any) {
      setError(e.message);
    }
  }

  useEffect(() => {
    load();
  }, [search]);

  async function createCustomer(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await api('/customers', { method: 'POST', body: JSON.stringify(custForm) });
      setShowCustModal(false);
      setCustForm({ first_name: '', last_name: '', company_name: '', address: '', phone: '', email: '' });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function createVehicle(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await api('/vehicles', {
        method: 'POST',
        body: JSON.stringify({
          ...vehForm,
          year: Number(vehForm.year),
          usage_value: Number(vehForm.usage_value)
        })
      });
      setShowVehModal(false);
      setVehForm({
        customer_id: user.role === 'customer' ? String(user.customer_id || '') : '',
        category: 'heavy_equipment', registration_or_serial: '', make: '', model: '',
        year: '2022', usage_value: '0', usage_unit: 'hours', fuel_type: 'Diesel', technical_specs: ''
      });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function openHistory(vehicleId: number) {
    try {
      const data = await api<{ vehicle: Vehicle; repairs: any[] }>(`/vehicles/${vehicleId}/history`);
      setHistoryData(data);
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Customers & Fleet Registry</h1>
          <p className="text-sm text-slate-400">Manage customer accounts, motor vehicles, heavy equipment specs, and full repair histories.</p>
        </div>
        <div className="flex gap-2">
          {user.role !== 'customer' && (
            <button
              onClick={() => setShowCustModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-medium cursor-pointer"
            >
              <UserPlus className="w-4 h-4" /> Add Customer
            </button>
          )}
          <button
            onClick={() => setShowVehModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Register Vehicle / Equipment
          </button>
        </div>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">{error}</div>}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-2 p-1 rounded-xl bg-slate-900 border border-slate-800">
          <button
            onClick={() => setTab('vehicles')}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium cursor-pointer ${tab === 'vehicles' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-400 hover:text-white'}`}
          >
            Vehicles & Equipment ({vehicles.length})
          </button>
          {user.role !== 'customer' && (
            <button
              onClick={() => setTab('customers')}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium cursor-pointer ${tab === 'customers' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-400 hover:text-white'}`}
            >
              Customers ({customers.length})
            </button>
          )}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search plate, serial, make, owner..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>

      {tab === 'vehicles' ? (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {vehicles.map((v) => (
            <div key={v.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-amber-400">
                      {v.category === 'heavy_equipment' ? <Truck className="w-5 h-5" /> : <Car className="w-5 h-5" />}
                    </div>
                    <div>
                      <div className="font-semibold text-white">{v.make} {v.model}</div>
                      <div className="text-xs font-mono text-amber-400">{v.registration_or_serial}</div>
                    </div>
                  </div>
                  <span className="text-xs px-2 py-0.5 rounded-md bg-slate-800 text-slate-300">{v.year}</span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2 rounded-lg bg-slate-950 border border-slate-800/80">
                    <span className="text-slate-500 block">Usage</span>
                    <span className="text-slate-200 font-medium">{v.usage_value.toLocaleString()} {v.usage_unit}</span>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-950 border border-slate-800/80">
                    <span className="text-slate-500 block">Fuel</span>
                    <span className="text-slate-200 font-medium">{v.fuel_type}</span>
                  </div>
                </div>

                <div className="mt-3 text-xs text-slate-400">
                  Owner: <span className="text-slate-200 font-medium">{v.company_name || `${v.first_name} ${v.last_name}`}</span>
                </div>
                {v.technical_specs && (
                  <p className="mt-2 text-xs text-slate-500 line-clamp-2">{v.technical_specs}</p>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between">
                <span className="text-xs text-slate-400">{v.repair_count || 0} recorded repair(s)</span>
                <button
                  onClick={() => openHistory(v.id)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
                >
                  <History className="w-3.5 h-3.5" /> Maintenance History
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-950 text-xs text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-5 py-3">ID</th>
                  <th className="px-5 py-3">Name / Company</th>
                  <th className="px-5 py-3">Phone & Email</th>
                  <th className="px-5 py-3">Address</th>
                  <th className="px-5 py-3 text-center">Vehicles</th>
                  <th className="px-5 py-3 text-center">Repairs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {customers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-800/40">
                    <td className="px-5 py-3.5 font-mono text-amber-400 font-semibold">{c.customer_code}</td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-white">{c.first_name} {c.last_name}</div>
                      {c.company_name && <div className="text-xs text-slate-400">{c.company_name}</div>}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-300">
                      <div>{c.phone}</div>
                      <div className="text-slate-400">{c.email}</div>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-400">{c.address}</td>
                    <td className="px-5 py-3.5 text-center font-semibold text-white">{c.vehicle_count || 0}</td>
                    <td className="px-5 py-3.5 text-center font-semibold text-white">{c.repair_count || 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Customer Modal */}
      <Modal open={showCustModal} onClose={() => setShowCustModal(false)} title="Register New Customer">
        <form onSubmit={createCustomer} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">First Name *</label>
              <input required value={custForm.first_name} onChange={(e) => setCustForm({ ...custForm, first_name: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white" />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Last Name *</label>
              <input required value={custForm.last_name} onChange={(e) => setCustForm({ ...custForm, last_name: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white" />
            </div>
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Company / Fleet Name</label>
            <input value={custForm.company_name} onChange={(e) => setCustForm({ ...custForm, company_name: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Telephone *</label>
              <input required value={custForm.phone} onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white" />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Email Address *</label>
              <input type="email" required value={custForm.email} onChange={(e) => setCustForm({ ...custForm, email: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white" />
            </div>
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Address *</label>
            <input required value={custForm.address} onChange={(e) => setCustForm({ ...custForm, address: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowCustModal(false)} className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-sm cursor-pointer">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm cursor-pointer">Save Customer</button>
          </div>
        </form>
      </Modal>

      {/* Register Vehicle / Heavy Equipment Modal */}
      <Modal open={showVehModal} onClose={() => setShowVehModal(false)} title="Register Vehicle or Heavy Equipment">
        <form onSubmit={createVehicle} className="space-y-4">
          {user.role !== 'customer' && (
            <div>
              <label className="text-xs text-slate-400 block mb-1">Owner (Customer) *</label>
              <select required value={vehForm.customer_id} onChange={(e) => setVehForm({ ...vehForm, customer_id: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white">
                <option value="">Select customer...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.customer_code} — {c.first_name} {c.last_name} {c.company_name ? `(${c.company_name})` : ''}</option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Category *</label>
              <select
                value={vehForm.category}
                onChange={(e) => setVehForm({ ...vehForm, category: e.target.value, usage_unit: e.target.value === 'heavy_equipment' ? 'hours' : 'km' })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
              >
                <option value="heavy_equipment">Heavy Equipment</option>
                <option value="motor_vehicle">Motor Vehicle</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Registration / Serial Number *</label>
              <input required value={vehForm.registration_or_serial} onChange={(e) => setVehForm({ ...vehForm, registration_or_serial: e.target.value })} placeholder="CAT-320D-XXXX or AB-123-CD" className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Make *</label>
              <input required value={vehForm.make} onChange={(e) => setVehForm({ ...vehForm, make: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white" />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Model *</label>
              <input required value={vehForm.model} onChange={(e) => setVehForm({ ...vehForm, model: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white" />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Year *</label>
              <input type="number" required value={vehForm.year} onChange={(e) => setVehForm({ ...vehForm, year: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Mileage / Operating Hours</label>
              <input type="number" value={vehForm.usage_value} onChange={(e) => setVehForm({ ...vehForm, usage_value: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white" />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Unit</label>
              <select value={vehForm.usage_unit} onChange={(e) => setVehForm({ ...vehForm, usage_unit: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white">
                <option value="hours">Operating Hours</option>
                <option value="km">Kilometers (km)</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Fuel Type *</label>
              <select value={vehForm.fuel_type} onChange={(e) => setVehForm({ ...vehForm, fuel_type: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white">
                <option value="Diesel">Diesel</option>
                <option value="Gasoline">Gasoline</option>
                <option value="Hybrid">Hybrid</option>
                <option value="Electric">Electric</option>
              </select>
            </div>
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Technical Specifications</label>
            <textarea rows={2} value={vehForm.technical_specs} onChange={(e) => setVehForm({ ...vehForm, technical_specs: e.target.value })} placeholder="Engine displacement, hydraulic tank, payload, transmission..." className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowVehModal(false)} className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-sm cursor-pointer">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm cursor-pointer">Register Asset</button>
          </div>
        </form>
      </Modal>

      {/* Vehicle Repair History Modal */}
      <Modal open={!!historyData} onClose={() => setHistoryData(null)} title={historyData ? `Repair History — ${historyData.vehicle.make} ${historyData.vehicle.model} (${historyData.vehicle.registration_or_serial})` : ''}>
        {historyData && (
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 flex flex-wrap gap-4">
              <span><strong>Owner:</strong> {historyData.vehicle.company_name || `${historyData.vehicle.first_name} ${historyData.vehicle.last_name}`}</span>
              <span><strong>Usage:</strong> {historyData.vehicle.usage_value} {historyData.vehicle.usage_unit}</span>
              <span><strong>Fuel:</strong> {historyData.vehicle.fuel_type}</span>
              <span><strong>Specs:</strong> {historyData.vehicle.technical_specs || 'N/A'}</span>
            </div>
            {historyData.repairs.length === 0 ? (
              <p className="text-sm text-slate-400">No repair history recorded for this vehicle yet.</p>
            ) : (
              <div className="space-y-3">
                {historyData.repairs.map((r) => (
                  <div key={r.id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-amber-400 font-semibold">{r.reference_number}</span>
                        <StatusBadge value={r.status} />
                        <span className="text-xs text-slate-400">{r.arrival_date}</span>
                      </div>
                      <div className="text-sm text-white mt-1">{r.fault_category}: {r.reported_symptoms}</div>
                      <div className="text-xs text-slate-400 mt-1">
                        Mechanic: {r.mechanic_name || 'Unassigned'} • {r.total_hours || 0}h logged • {r.invoiced_amount ? `Invoiced ${fmtCurrency(r.invoiced_amount)}` : 'Not invoiced'}
                      </div>
                    </div>
                    <button
                      onClick={() => { setHistoryData(null); onOpenRepair(r.id); }}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-white cursor-pointer"
                    >
                      Open File
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
