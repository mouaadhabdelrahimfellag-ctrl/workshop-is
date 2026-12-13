import React, { useEffect, useState } from 'react';
import { History, Settings, Search, Save } from 'lucide-react';
import { api } from '../api';
import { User } from '../types';

export function AuditSettingsPage({ user }: { user: User }) {
  const [logs, setLogs] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');

  async function load() {
    const [lRes, sRes] = await Promise.all([
      api<{ logs: any[] }>(`/audit-logs?q=${encodeURIComponent(search)}`),
      api<{ settings: Record<string, string> }>('/settings')
    ]);
    setLogs(lRes.logs);
    setSettings(sRes.settings);
  }

  useEffect(() => {
    load();
  }, [search]);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    await api('/settings', { method: 'PUT', body: JSON.stringify(settings) });
    setMsg('Workshop rules & thresholds updated.');
    load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Audit Trail & Workshop Rules</h1>
        <p className="text-sm text-slate-400">Complete operational history log across repairs, parts, tenders, and invoices, plus governance thresholds.</p>
      </div>

      {msg && <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">{msg}</div>}

      {user.role === 'workshop_manager' && (
        <form onSubmit={saveSettings} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Settings className="w-4 h-4 text-amber-400" /> Workshop Policy Thresholds
          </div>
          <div className="grid sm:grid-cols-4 gap-4 text-xs">
            <div>
              <label className="text-slate-400 block mb-1">Quote Approval Threshold ($)</label>
              <input
                type="number"
                value={settings.quote_approval_threshold || '2500'}
                onChange={(e) => setSettings({ ...settings, quote_approval_threshold: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Default Labor Rate ($/h)</label>
              <input
                type="number"
                value={settings.default_labor_rate || '95'}
                onChange={(e) => setSettings({ ...settings, default_labor_rate: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Default Tax Rate (%)</label>
              <input
                type="number"
                value={settings.default_tax_rate || '18'}
                onChange={(e) => setSettings({ ...settings, default_tax_rate: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Return Fault Window (Days)</label>
              <input
                type="number"
                value={settings.return_fault_window_days || '90'}
                onChange={(e) => setSettings({ ...settings, return_fault_window_days: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs cursor-pointer">
              <Save className="w-3.5 h-3.5" /> Save Policy Settings
            </button>
          </div>
        </form>
      )}

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <History className="w-4 h-4 text-amber-400" /> System Audit Log ({logs.length})
          </div>
          <div className="relative w-72">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search actions, repair refs, user..." className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
          </div>
        </div>

        <div className="space-y-2 max-h-[500px] overflow-y-auto">
          {logs.map((l) => (
            <div key={l.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-start justify-between gap-4 text-xs">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-amber-400">{l.action}</span>
                  {l.repair_ref && <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-mono">{l.repair_ref}</span>}
                </div>
                <p className="text-slate-200 mt-1">{l.summary}</p>
              </div>
              <div className="text-right text-slate-500 shrink-0">
                <div>{l.user_name} ({l.user_role})</div>
                <div>{l.created_at}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
