import { CheckCircle2, PauseCircle, PlayCircle, ShieldAlert } from 'lucide-react';
import type { SuperAdminDahiraItem } from '../../../api/types';

interface DahiraCardProps {
  dahira: SuperAdminDahiraItem;
  onRequestStatusChange: (dahira: SuperAdminDahiraItem, nextStatus: 'active' | 'suspended') => void;
}

export function DahiraCard({ dahira: d, onRequestStatusChange }: DahiraCardProps) {
  return (
    <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-display font-bold text-base text-[#181D16]">{d.name}</h2>
          <p className="text-xs text-[#707A6A]">{d.city}</p>
        </div>
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
            d.status === 'active'
              ? 'bg-emerald-50 text-[#15803D] border border-emerald-200'
              : 'bg-red-50 text-[#B91C1C] border border-red-200'
          }`}
        >
          {d.status === 'active' ? (
            <CheckCircle2 className="w-3.5 h-3.5" />
          ) : (
            <ShieldAlert className="w-3.5 h-3.5" />
          )}
          <span>{d.status === 'active' ? 'Active' : 'Suspendue'}</span>
        </span>
      </div>

      <dl className="grid grid-cols-2 gap-2 text-xs bg-[#FAF8F3] p-3.5 rounded-xl border border-[#E5E2D9]">
        <div>
          <dt className="text-[#707A6A]">Créée le</dt>
          <dd className="font-medium text-[#181D16]">
            {new Date(d.createdAt).toLocaleDateString('fr-FR')}
          </dd>
        </div>
        <div>
          <dt className="text-[#707A6A]">Dieuwrigne</dt>
          <dd className="font-medium text-[#181D16]">{d.dieuwrigneName}</dd>
        </div>
        <div>
          <dt className="text-[#707A6A]">Téléphone Dieuwrigne</dt>
          <dd className="font-medium text-[#181D16]">{d.dieuwrignePhone}</dd>
        </div>
        <div>
          <dt className="text-[#707A6A]">Membres (actifs / désactivés)</dt>
          <dd className="font-semibold text-[#181D16]">
            {d.activeMemberCount} actifs · {d.disabledMemberCount} désactivés
          </dd>
        </div>
      </dl>

      {d.status === 'active' ? (
        <button
          type="button"
          onClick={() => onRequestStatusChange(d, 'suspended')}
          className="w-full py-2.5 px-4 rounded-xl border border-red-300 text-[#B91C1C] text-sm font-semibold hover:bg-red-50 inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <PauseCircle className="w-4 h-4" />
          <span>Suspendre la dahira</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onRequestStatusChange(d, 'active')}
          className="w-full py-2.5 px-4 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <PlayCircle className="w-4 h-4" />
          <span>Réactiver la dahira</span>
        </button>
      )}
    </div>
  );
}
