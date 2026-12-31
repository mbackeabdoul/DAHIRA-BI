import { Users, X } from 'lucide-react';
import type { MemberItem, RoleItem } from '../../../api/types';

interface RolesListProps {
  roles: RoleItem[];
  members: MemberItem[];
  loading: boolean;
  busy?: boolean;
  onAssignMember: (roleId: string, memberId: string) => void;
  onRequestRemoveMember: (role: RoleItem, member: MemberItem) => void;
}

export function RolesList({
  roles,
  members,
  loading,
  busy = false,
  onAssignMember,
  onRequestRemoveMember,
}: RolesListProps) {
  const delegatableMembers = members.filter(
    (m) => m.accountType !== 'dieuwrigne' && m.status === 'active',
  );

  return (
    <div className="lg:col-span-7 bg-white border border-[#E5E2D9] rounded-2xl p-6 space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[#181D16]">Rôles de la dahira</h2>
        <p className="text-xs text-[#707A6A] mt-1">
          Déléguez un rôle à un membre directement ci-dessous ou depuis sa fiche membre.
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-[#707A6A]">Chargement…</p>
      ) : (
        <ul className="divide-y divide-[#ECE9E0]">
          {roles.map((r) => {
            const assignedMembers = members.filter((m) =>
              m.roles.some((mr) => mr.id === r.id),
            );
            const candidateMembers = delegatableMembers.filter(
              (m) => !m.roles.some((mr) => mr.id === r.id),
            );

            return (
              <li key={r.id} className="py-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-[#181D16]">{r.name}</span>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#FAF8F3] border border-[#E5E2D9] text-[#404A3B]">
                    {r.isSystem ? 'Rôle système' : 'Personnalisé'}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {r.permissions.length === 0 ? (
                    <span className="text-xs text-[#707A6A]">Espace personnel uniquement</span>
                  ) : (
                    r.permissions.map((p) => (
                      <span
                        key={p}
                        className="px-2.5 py-0.5 rounded-full bg-[#14532D]/10 text-[#14532D] text-xs font-medium"
                      >
                        {p}
                      </span>
                    ))
                  )}
                </div>

                <div className="bg-[#FAF8F3] border border-[#ECE9E0] rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#404A3B]">
                    <Users className="w-3.5 h-3.5 text-[#14532D]" />
                    <span>
                      Membres délégués ({assignedMembers.length})
                    </span>
                  </div>

                  {assignedMembers.length === 0 ? (
                    <p className="text-xs text-[#707A6A]">
                      Aucun membre n’a encore ce rôle.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {assignedMembers.map((member) => (
                        <span
                          key={member.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#D1CEC5] text-xs font-medium text-[#181D16]"
                        >
                          <span>
                            {member.fullName} ({member.memberNumber})
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onRequestRemoveMember(r, member)}
                            aria-label={`Retirer le rôle ${r.name} à ${member.fullName}`}
                            className="text-[#707A6A] hover:text-red-700 cursor-pointer disabled:opacity-50"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {candidateMembers.length > 0 && (
                    <select
                      defaultValue=""
                      disabled={busy}
                      aria-label={`Déléguer le rôle ${r.name} à un membre`}
                      onChange={(e) => {
                        const memberId = e.target.value;
                        e.target.value = '';
                        if (memberId) onAssignMember(r.id, memberId);
                      }}
                      className="w-full h-9 px-3 rounded-lg border border-[#D1CEC5] bg-white text-xs text-[#181D16] focus:outline-none focus:border-[#14532D]"
                    >
                      <option value="" disabled>
                        + Déléguer « {r.name} » à un membre…
                      </option>
                      {candidateMembers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName} — {m.phone} ({m.memberNumber})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
