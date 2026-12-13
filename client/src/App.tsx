import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard, Wrench, Car, Package, ShoppingCart, Receipt,
  History, Bell, LogOut, Menu, X, RefreshCw
} from 'lucide-react';
import { api, getToken, setToken } from './api';
import { User, NotificationItem } from './types';
import { RoleLabel } from './components/Badge';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { CustomersVehiclesPage } from './pages/CustomersVehiclesPage';
import { RepairsPage } from './pages/RepairsPage';
import { InventoryPage } from './pages/InventoryPage';
import { ProcurementPage } from './pages/ProcurementPage';
import { BillingPage } from './pages/BillingPage';
import { AuditSettingsPage } from './pages/AuditSettingsPage';

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [selectedRepairId, setSelectedRepairId] = useState<number | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifs, setShowNotifs] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<any[]>([]);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setBooting(false);
      return;
    }
    api<{ user: User }>('/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => setToken(null))
      .finally(() => setBooting(false));
  }, []);

  async function loadNotifications() {
    if (!user) return;
    try {
      const [nRes, dRes] = await Promise.all([
        api<{ notifications: NotificationItem[]; unreadCount: number }>('/notifications'),
        api<{ accounts: any[] }>('/auth/demo-accounts')
      ]);
      setNotifications(nRes.notifications);
      setUnreadCount(nRes.unreadCount);
      setDemoAccounts(dRes.accounts);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    loadNotifications();
    const id = setInterval(loadNotifications, 15000);
    return () => clearInterval(id);
  }, [user?.id]);

  async function markAllRead() {
    await api('/notifications/read-all', { method: 'POST' });
    loadNotifications();
  }

  async function switchRole(userId: number) {
    const res = await api<{ token: string; user: User }>('/auth/demo-switch', {
      method: 'POST',
      body: JSON.stringify({ user_id: userId })
    });
    setToken(res.token);
    setUser(res.user);
    setActiveTab('dashboard');
    setSelectedRepairId(null);
  }

  function logout() {
    setToken(null);
    setUser(null);
    setSelectedRepairId(null);
  }

  function openRepair(id: number) {
    setActiveTab('repairs');
    setSelectedRepairId(id);
    setShowNotifs(false);
  }

  if (booting) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400 text-sm">
        Initializing HeavyTorque Workshop OS...
      </div>
    );
  }

  if (!user) {
    return <LoginPage onAuth={(u) => { setUser(u); setActiveTab('dashboard'); }} />;
  }

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['workshop_manager', 'mechanic', 'inventory_manager', 'customer'] },
    { id: 'repairs', label: 'Repair Files', icon: Wrench, roles: ['workshop_manager', 'mechanic', 'inventory_manager', 'customer'] },
    { id: 'vehicles', label: user.role === 'customer' ? 'My Vehicles' : 'Customers & Fleet', icon: Car, roles: ['workshop_manager', 'mechanic', 'inventory_manager', 'customer'] },
    { id: 'inventory', label: 'Inventory & Parts', icon: Package, roles: ['workshop_manager', 'mechanic', 'inventory_manager'] },
    { id: 'procurement', label: 'Procurement & NCR', icon: ShoppingCart, roles: ['workshop_manager', 'inventory_manager'] },
    { id: 'billing', label: user.role === 'customer' ? 'My Invoices' : 'Invoicing & Payments', icon: Receipt, roles: ['workshop_manager', 'customer'] },
    { id: 'audit', label: 'Audit & Rules', icon: History, roles: ['workshop_manager', 'mechanic', 'inventory_manager'] }
  ].filter((item) => item.roles.includes(user.role));

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">
      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-40 w-64 bg-slate-900 border-r border-slate-800 flex flex-col justify-between transition-transform lg:static lg:translate-x-0 no-print ${mobileMenu ? 'translate-x-0' : '-translate-x-full'}`}>
        <div>
          <div className="p-5 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-black text-base">
                HT
              </div>
              <div>
                <div className="font-bold text-white text-sm leading-tight">HeavyTorque OS</div>
                <div className="text-[11px] text-slate-400">Workshop Info System</div>
              </div>
            </div>
            <button onClick={() => setMobileMenu(false)} className="lg:hidden text-slate-400"><X className="w-5 h-5" /></button>
          </div>

          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => { setActiveTab(item.id); setMobileMenu(false); }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                    active ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <item.icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* User + Stakeholder Switcher */}
        <div className="p-4 border-t border-slate-800 space-y-3">
          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
            <div className="text-xs font-semibold text-white truncate">{user.full_name}</div>
            <div className="text-[11px] text-amber-400 font-medium">{RoleLabel(user.role)}</div>
          </div>

          {demoAccounts.length > 0 && (
            <div>
              <label className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-slate-500 mb-1">
                <RefreshCw className="w-3 h-3" /> Quick Switch Role
              </label>
              <select
                value={user.id}
                onChange={(e) => switchRole(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200"
              >
                {demoAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>{acc.full_name} ({RoleLabel(acc.role)})</option>
                ))}
              </select>
            </div>
          )}

          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="h-16 border-b border-slate-800 bg-slate-900/60 backdrop-blur px-6 flex items-center justify-between sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileMenu(true)} className="lg:hidden p-2 rounded-lg bg-slate-800 text-slate-200">
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xs font-medium text-slate-400 hidden sm:inline">
              HeavyTorque Automotive & Heavy Equipment Repair Workshop
            </span>
          </div>

          {/* Notifications */}
          <div className="relative">
            <button
              onClick={() => setShowNotifs(!showNotifs)}
              className="relative p-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white cursor-pointer"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {showNotifs && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl z-50 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">Notifications</span>
                  <button onClick={markAllRead} className="text-[11px] text-amber-400 hover:underline cursor-pointer">Mark all read</button>
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-800">
                  {notifications.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500 text-center">No notifications.</div>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        onClick={() => n.repair_file_id && openRepair(n.repair_file_id)}
                        className={`p-3.5 text-xs hover:bg-slate-800/60 ${n.repair_file_id ? 'cursor-pointer' : ''} ${!n.is_read ? 'bg-amber-500/5' : ''}`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-white">{n.title}</span>
                          {!n.is_read && <span className="w-2 h-2 rounded-full bg-amber-500" />}
                        </div>
                        <p className="text-slate-400 mt-0.5">{n.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-[1500px] w-full mx-auto">
          {activeTab === 'dashboard' && <DashboardPage user={user} onNavigate={setActiveTab} onOpenRepair={openRepair} />}
          {activeTab === 'repairs' && <RepairsPage user={user} selectedRepairId={selectedRepairId} onSelectRepair={setSelectedRepairId} />}
          {activeTab === 'vehicles' && <CustomersVehiclesPage user={user} onOpenRepair={openRepair} />}
          {activeTab === 'inventory' && <InventoryPage user={user} />}
          {activeTab === 'procurement' && <ProcurementPage user={user} />}
          {activeTab === 'billing' && <BillingPage user={user} />}
          {activeTab === 'audit' && <AuditSettingsPage user={user} />}
        </main>
      </div>
    </div>
  );
}

export default App;
