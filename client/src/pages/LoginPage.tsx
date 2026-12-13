import React, { useEffect, useState } from 'react';
import { Wrench, ShieldCheck, Package, UserCheck, ArrowRight, Lock, Mail } from 'lucide-react';
import { api, setToken } from '../api';
import { User } from '../types';
import { RoleLabel } from '../components/Badge';

interface DemoAccount {
  id: number;
  email: string;
  full_name: string;
  role: string;
  specialty: string;
}

export function LoginPage({ onAuth }: { onAuth: (user: User) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('manager@heavytorque.io');
  const [password, setPassword] = useState('Workshop2026!');
  const [reg, setReg] = useState({
    first_name: '',
    last_name: '',
    company_name: '',
    address: '',
    phone: '',
    email: '',
    password: ''
  });
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api<{ accounts: DemoAccount[] }>('/auth/demo-accounts')
      .then((d) => setDemoAccounts(d.accounts))
      .catch(() => {});
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api<{ token: string; user: User }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      setToken(res.token);
      onAuth(res.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api<{ token: string; user: User }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(reg)
      });
      setToken(res.token);
      onAuth(res.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoSwitch(userId: number) {
    setError('');
    setLoading(true);
    try {
      const res = await api<{ token: string; user: User }>('/auth/demo-switch', {
        method: 'POST',
        body: JSON.stringify({ user_id: userId })
      });
      setToken(res.token);
      onAuth(res.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const roleIcon = (role: string) => {
    if (role === 'workshop_manager') return <ShieldCheck className="w-5 h-5 text-amber-400" />;
    if (role === 'mechanic') return <Wrench className="w-5 h-5 text-sky-400" />;
    if (role === 'inventory_manager') return <Package className="w-5 h-5 text-emerald-400" />;
    return <UserCheck className="w-5 h-5 text-purple-400" />;
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col lg:flex-row">
      {/* Left Hero + Demo Stakeholder Switcher */}
      <div className="lg:w-7/12 p-8 lg:p-14 flex flex-col justify-between bg-gradient-to-br from-slate-900 via-slate-950 to-amber-950/20 border-b lg:border-b-0 lg:border-r border-slate-800/80">
        <div>
          <div className="flex items-center gap-3 mb-8">
            <div className="w-11 h-11 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-black text-xl shadow-lg shadow-amber-500/20">
              HT
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white">HeavyTorque Workshop OS</h1>
              <p className="text-xs text-slate-400">Automotive & Heavy Equipment Repair Information System</p>
            </div>
          </div>

          <h2 className="text-3xl lg:text-4xl font-bold text-white leading-tight max-w-xl">
            End-to-end fleet repair, parts control, tendering, and billing in one unified platform.
          </h2>
          <p className="mt-4 text-slate-400 max-w-xl text-sm leading-relaxed">
            Track every vehicle and heavy machine from intake through diagnostics, threshold-governed quotations, mechanic operations, quality-inspected procurement, final technical checks, and invoicing.
          </p>
        </div>

        <div className="mt-10">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              Instant Stakeholder Access (Demo Environment)
            </span>
            <span className="text-xs text-slate-500">Password: Workshop2026!</span>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {demoAccounts.slice(0, 6).map((acc) => (
              <button
                key={acc.id}
                onClick={() => handleDemoSwitch(acc.id)}
                disabled={loading}
                className="flex items-center justify-between p-3.5 rounded-xl bg-slate-900/90 hover:bg-slate-800/90 border border-slate-800 hover:border-amber-500/40 transition-all text-left group cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                    {roleIcon(acc.role)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{acc.full_name}</div>
                    <div className="text-xs text-slate-400 truncate">
                      {RoleLabel(acc.role)} {acc.specialty ? `• ${acc.specialty}` : ''}
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-amber-400 group-hover:translate-x-0.5 transition-all shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right Sign-in / Register Form */}
      <div className="lg:w-5/12 p-8 lg:p-14 flex items-center justify-center">
        <div className="w-full max-w-md bg-slate-900/70 border border-slate-800 rounded-2xl p-8 shadow-2xl">
          <div className="flex gap-2 p-1 rounded-xl bg-slate-950 border border-slate-800 mb-6">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); }}
              className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                mode === 'login' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(''); }}
              className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                mode === 'register' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-400 hover:text-white'
              }`}
            >
              Customer Sign Up
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
              {error}
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Email Address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500"
                    placeholder="name@heavytorque.io"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer disabled:opacity-50"
              >
                {loading ? 'Signing in...' : 'Sign In to Workshop'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input
                  placeholder="First Name *"
                  required
                  value={reg.first_name}
                  onChange={(e) => setReg({ ...reg, first_name: e.target.value })}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500"
                />
                <input
                  placeholder="Last Name *"
                  required
                  value={reg.last_name}
                  onChange={(e) => setReg({ ...reg, last_name: e.target.value })}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>
              <input
                placeholder="Company Name (Optional)"
                value={reg.company_name}
                onChange={(e) => setReg({ ...reg, company_name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500"
              />
              <input
                placeholder="Address *"
                required
                value={reg.address}
                onChange={(e) => setReg({ ...reg, address: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500"
              />
              <input
                placeholder="Telephone *"
                required
                value={reg.phone}
                onChange={(e) => setReg({ ...reg, phone: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500"
              />
              <input
                type="email"
                placeholder="Email *"
                required
                value={reg.email}
                onChange={(e) => setReg({ ...reg, email: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500"
              />
              <input
                type="password"
                placeholder="Password *"
                required
                value={reg.password}
                onChange={(e) => setReg({ ...reg, password: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500"
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
              >
                {loading ? 'Creating Account...' : 'Create Customer Account'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
