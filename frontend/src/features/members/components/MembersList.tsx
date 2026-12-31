import { CheckCircle2, UserMinus } from 'lucide-react';
import type { MemberItem } from '../../../api/types';

interface MembersListProps {
  members: MemberItem[];
  loading: boolean;
  selectedId: string | null;
  onSelect: (memberId: string) => void;
}

export function MembersList({ members, loading, selectedId, onSelect }: MembersListProps) {
  return (
    <div className="lg:col-span-7 bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden">
      {loading ? (
        <div className="p-8 text-center text-sm text-[#707A6A]">Chargement des membres…</div>
      ) : members.length === 0 ? (
        <div className="p-8 text-center text-sm text-[#707A6A]">Aucun membre trouvé.</div>
      ) : (
        <ul className="divide-y divide-[#ECE9E0]">
          {members.map((m) => {
            const selected = m.id === selectedId;
            return (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => onSelect(m.id)}
                  className={`w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    selected ? 'bg-[#14532D]/5' : 'hover:bg-[#FAF8F3]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-[#181D16] truncate">
                      {m.fullName}
                      {m.accountType === 'dieuwrigne' && (
                        <span className="ml-2 inline-block px-2 py-0.5 text-[11px] font-semibold rounded-full bg-[#C9A227]/20 text-[#584400]">
                          Dieuwrigne
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-[#707A6A] mt-0.5">
                      {m.memberNumber} · {m.phone}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                      m.status === 'active'
                        ? 'bg-emerald-50 text-[#15803D] border border-emerald-200'
                        : 'bg-red-50 text-[#B91C1C] border border-red-200'
                    }`}
                  >
                    {m.status === 'active' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <UserMinus className="w-3.5 h-3.5" />
                    )}
                    <span>{m.status === 'active' ? 'Actif' : 'Désactivé'}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
