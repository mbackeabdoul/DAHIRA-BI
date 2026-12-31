import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { SassMonthStatus } from '../../../api/types';

export function SassStatusBadge({
  status,
  memberStatus = 'active',
}: {
  status: SassMonthStatus | null;
  memberStatus?: 'active' | 'disabled';
}) {
  if (memberStatus === 'disabled') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300">
        <Ban className="w-3.5 h-3.5 shrink-0" />
        <span>Compte désactivé</span>
      </span>
    );
  }

  switch (status) {
    case 'up_to_date':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-[#15803D] border border-emerald-200">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>À jour</span>
        </span>
      );
    case 'partial':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-[#B45309] border border-amber-200">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>Partiel</span>
        </span>
      );
    case 'late':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-50 text-[#B91C1C] border border-red-200">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>En retard de cotisation</span>
        </span>
      );
    case 'exempt':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-50 text-sky-800 border border-sky-200">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>Exonéré</span>
        </span>
      );
    case 'pending':
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#FAF8F3] text-[#404A3B] border border-[#E5E2D9]">
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>En attente</span>
        </span>
      );
  }
}
