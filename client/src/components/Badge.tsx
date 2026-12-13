import React from 'react';
import { X } from 'lucide-react';

const STATUS_STYLES: Record<string, string> = {
  intake: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  diagnostic: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  quoted: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  awaiting_manager_approval: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  pending_manager_approval: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  pending_authorization: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  quote_approved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  authorized: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  accepted: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  sent_to_customer: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  in_progress: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  inspection_pending: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  ready_for_pickup: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
  completed: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  paid: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  received: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  approved: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  awarded: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  selected: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  issued: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  partially_paid: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  partially_received: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  partial_ncr: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  rejected_ncr: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  quote_rejected: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  rejected: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  cancelled: 'bg-slate-600/20 text-slate-400 border-slate-600/40',
  open: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  evaluating: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  tendering: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  ordered: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  in_transit: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  pending: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  out_of_stock_requisitioned: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  returned: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  resolved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  passed: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  failed: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  normal: 'bg-slate-700/40 text-slate-300 border-slate-600/50',
  urgent: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  critical: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  credited: 'bg-purple-500/15 text-purple-300 border-purple-500/30'
};

export function StatusBadge({ value }: { value: string }) {
  const style = STATUS_STYLES[value] || 'bg-slate-700/40 text-slate-300 border-slate-600/40';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize ${style}`}>
      {value.replace(/_/g, ' ')}
    </span>
  );
}

export function fmtCurrency(val: number | undefined | null): string {
  const n = Number(val || 0);
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
}

export function Modal({
  open,
  onClose,
  title,
  maxWidth = 'max-w-3xl',
  children
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className={`w-full ${maxWidth} bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl flex flex-col max-h-[90vh]`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <h3 className="text-lg font-semibold text-white">{title}</h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function RoleLabel(role: string) {
  const map: Record<string, string> = {
    workshop_manager: 'Workshop Manager',
    mechanic: 'Mechanic',
    inventory_manager: 'Inventory Manager',
    customer: 'Customer'
  };
  return map[role] || role;
}
