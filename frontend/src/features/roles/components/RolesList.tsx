import { Lock, Users, X } from 'lucide-react';
import type { MemberItem, RoleItem } from '../../../api/types';
import { getMemberInitials, getPermissionMeta } from '../permissionMeta';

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
    <div className="lg:col-span-7 space-y-4">
      <div className="flex items-end justify-between gap-3 px-1">
        <div>
          <h2 className="font-display text-lg font-bold text-[#181D16]">Rôles de la dahira</h2>
          <p className="text-xs text-[#707A6A] mt-0.5">
            Déléguez un rôle à un membre directement ci-dessous ou depuis sa fiche membre.
          </p>
        </div>
        {!loading && (
          <span className="text-xs font-semibold text-[#404A3B] bg-white border border-[#E5E2D9] px-2.5 py-1 rounded-full shrink-0">
            {roles.length} rôle{roles.length > 1 ? 's' : ''}
          </span>
        )}
      </div>

      {loading ? (
        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-6">
          <p className="text-sm text-[#707A6A]">Chargement…</p>
        </div>
      ) : (
        <ul className="space-y-4">
          {roles.map((r) => {
            const assignedMembers = members.filter((m) =>
              m.roles.some((mr) => mr.id === r.id),
            );
            const candidateMembers = delegatableMembers.filter(
              (m) => !m.roles.some((mr) => mr.id === r.id),
            );

            return (
              <li
                key={r.id}
                className="bg-white border border-[#E5E2D9] rounded-2xl p-5 shadow-[0_1px_2px_rgba(20,83,45,0.04)] space-y-4"
              >
                {/* En-tête de la carte rôle */}
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-display font-bold text-base text-[#181D16]">{r.name}</h3>
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border shrink-0 ${
                      r.isSystem
                        ? 'bg-[#FAF8F3] border-[#E5E2D9] text-[#404A3B]'
                        : 'bg-[#C9A227]/12 border-[#C9A227]/35 text-[#854D0E]'
                    }`}
                  >
                    {r.isSystem ? 'Rôle système' : 'Personnalisé'}
                  </span>
                </div>

                {/* Badges permissions lisibles en français */}
                <div className="flex flex-wrap gap-2">
                  {r.permissions.length === 0 ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#FAF8F3] border border-[#E5E2D9] text-xs font-medium text-[#707A6A]">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Espace personnel uniquement</span>
                    </span>
                  ) : (
                    r.permissions.map((p) => {
                      const meta = getPermissionMeta(p);
                      const Icon = meta.icon;
                      return (
                        <span
                          key={p}
                          title={meta.description}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold ${meta.badgeBg} ${meta.badgeText} ${meta.badgeBorder}`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{meta.title}</span>
                        </span>
                      );
                    })
                  )}
                </div>

                {/* Bloc Membres délégués */}
                <div className="bg-[#FAF8F3] border border-[#ECE9E0] rounded-xl p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#404A3B]">
                      <Users className="w-3.5 h-3.5 text-[#14532D]" />
                      <span>Membres délégués ({assignedMembers.length})</span>
                    </div>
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
                          className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full bg-white border border-[#D1CEC5] text-xs font-medium text-[#181D16] shadow-[0_1px_1px_rgba(0,0,0,0.03)]"
                        >
                          <span
                            aria-hidden="true"
                            className="w-6 h-6 rounded-full bg-[#14532D] text-[#FAF8F3] text-[10px] font-bold flex items-center justify-center shrink-0"
                          >
                            {getMemberInitials(member.fullName)}
                          </span>
                          <span>
                            {member.fullName}{' '}
                            <span className="text-[#707A6A]">({member.memberNumber})</span>
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onRequestRemoveMember(r, member)}
                            aria-label={`Retirer le rôle ${r.name} à ${member.fullName}`}
                            className="ml-0.5 p-0.5 rounded-full text-[#707A6A] hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-50"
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
                      className="w-full h-9.5 px-3 rounded-lg border border-[#D1CEC5] bg-white text-xs font-medium text-[#181D16] focus:outline-none focus:border-[#14532D] cursor-pointer"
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
