import { CreditCard, KeyRound, UserCheck, UserMinus, X } from 'lucide-react';
import type { MemberItem, RoleItem } from '../../../api/types';
import { getMemberPhotoUrl } from '../memberPhotoApi';
import { MemberPhotoUploader } from './MemberPhotoUploader';

function getMemberInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface MemberDetailPanelProps {
  member: MemberItem | null;
  roles: RoleItem[];
  isDieuwrigne: boolean;
  onEdit: (member: MemberItem) => void;
  onOpenCard?: (member: MemberItem) => void;
  onRequestResetPassword: (member: MemberItem) => void;
  onRequestStatusChange: (member: MemberItem, targetStatus: 'active' | 'disabled') => void;
  onAssignRole: (memberId: string, roleId: string) => void;
  onRequestRemoveRole: (member: MemberItem, roleId: string, roleName: string) => void;
}

export function MemberDetailPanel({
  member,
  roles,
  isDieuwrigne,
  onEdit,
  onOpenCard,
  onRequestResetPassword,
  onRequestStatusChange,
  onAssignRole,
  onRequestRemoveRole,
}: MemberDetailPanelProps) {
  if (!member) {
    return (
      <div className="lg:col-span-5 bg-white border border-[#E5E2D9] rounded-2xl p-6">
        <p className="text-sm text-[#707A6A] text-center py-8">
          Sélectionnez un membre pour afficher sa fiche.
        </p>
      </div>
    );
  }

  const availableRoles = roles.filter((r) => !member.roles.some((mr) => mr.id === r.id));

  return (
    <div className="lg:col-span-5 bg-white border border-[#E5E2D9] rounded-2xl p-6 space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {member.hasPhoto ? (
            <img
              src={getMemberPhotoUrl(member.id, member.photoUpdatedAt)}
              alt={`Photo de ${member.fullName}`}
              className="shrink-0 w-12 h-12 rounded-full object-cover ring-2 ring-[#C9A227]/60"
            />
          ) : (
            <div
              aria-hidden="true"
              className="shrink-0 w-12 h-12 rounded-full bg-[#14532D] text-[#FAF8F3] ring-2 ring-[#C9A227]/60 flex items-center justify-center font-display text-sm font-bold"
            >
              {getMemberInitials(member.fullName)}
            </div>
          )}
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-[#181D16] truncate">
              {member.fullName}
            </h2>
            <p className="text-xs text-[#707A6A] mt-0.5">
              Numéro de membre : {member.memberNumber}
            </p>
          </div>
        </div>
        <span
          className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-semibold ${
            member.status === 'active'
              ? 'bg-emerald-50 text-[#15803D] border border-emerald-200'
              : 'bg-red-50 text-[#B91C1C] border border-red-200'
          }`}
        >
          {member.status === 'active' ? 'Actif' : 'Désactivé'}
        </span>
      </div>

      <MemberPhotoUploader member={member} isDieuwrigne={isDieuwrigne} />

      <dl className="grid grid-cols-1 gap-3 text-sm bg-[#FAF8F3] p-4 rounded-xl border border-[#E5E2D9]">
        <div className="flex justify-between gap-2">
          <dt className="text-[#707A6A]">Téléphone</dt>
          <dd className="font-medium text-[#181D16]">{member.phone}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-[#707A6A]">Date d’adhésion</dt>
          <dd className="font-medium text-[#181D16]">
            {new Date(member.joinedAt).toLocaleDateString('fr-FR')}
          </dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-[#707A6A]">Profil</dt>
          <dd className="font-medium text-[#181D16]">
            {member.accountType === 'dieuwrigne' ? 'Dieuwrigne' : 'Membre'}
          </dd>
        </div>
      </dl>

      <div className="space-y-2.5">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#707A6A]">
          Rôles attribués
        </p>
        <div className="flex flex-wrap gap-2">
          {member.roles.length === 0 ? (
            <span className="text-xs text-[#707A6A]">Aucun rôle délégué</span>
          ) : (
            member.roles.map((r) => (
              <span
                key={r.id}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#14532D]/10 text-[#14532D] text-xs font-semibold"
              >
                <span>{r.name}</span>
                {isDieuwrigne && (
                  <button
                    type="button"
                    onClick={() => onRequestRemoveRole(member, r.id, r.name)}
                    aria-label={`Retirer le rôle ${r.name}`}
                    className="hover:text-red-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </span>
            ))
          )}
        </div>

        {isDieuwrigne && member.accountType !== 'dieuwrigne' && availableRoles.length > 0 && (
          <select
            defaultValue=""
            onChange={(e) => {
              const roleId = e.target.value;
              e.target.value = '';
              if (roleId) onAssignRole(member.id, roleId);
            }}
            className="w-full h-10 px-3 rounded-xl border border-[#D1CEC5] bg-white text-sm"
          >
            <option value="" disabled>
              + Attribuer un rôle…
            </option>
            {availableRoles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="space-y-2.5 pt-2 border-t border-[#E5E2D9]">
        {onOpenCard &&
          (member.status === 'active' ? (
            <button
              type="button"
              onClick={() => onOpenCard(member)}
              className="w-full py-2.5 px-4 rounded-xl border border-[#C9A227] bg-[#FAF8F3] text-[#14532D] text-sm font-semibold hover:bg-[#C9A227]/15 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <CreditCard className="w-4 h-4" />
              <span>Afficher la carte de membre</span>
            </button>
          ) : (
            <div className="w-full py-2.5 px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-600 text-xs font-medium inline-flex items-center justify-center gap-2">
              <CreditCard className="w-4 h-4 shrink-0 text-slate-400" />
              <span>Carte de membre indisponible (compte désactivé)</span>
            </div>
          ))}

        {(isDieuwrigne || member.accountType !== 'dieuwrigne') && (
          <button
            type="button"
            onClick={() => onEdit(member)}
            className="w-full py-2.5 px-4 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] cursor-pointer"
          >
            Modifier la fiche
          </button>
        )}

        {isDieuwrigne && member.accountType !== 'dieuwrigne' && (
          <button
            type="button"
            onClick={() => onRequestResetPassword(member)}
            className="w-full py-2.5 px-4 rounded-xl border border-[#14532D] text-[#14532D] text-sm font-semibold hover:bg-[#14532D]/5 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            <span>Réinitialiser le mot de passe</span>
          </button>
        )}

        {member.accountType !== 'dieuwrigne' ? (
          member.status === 'active' ? (
            <button
              type="button"
              onClick={() => onRequestStatusChange(member, 'disabled')}
              className="w-full py-2.5 px-4 rounded-xl border border-red-300 text-[#B91C1C] text-sm font-semibold hover:bg-red-50 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <UserMinus className="w-4 h-4" />
              <span>Désactiver le membre</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onRequestStatusChange(member, 'active')}
              className="w-full py-2.5 px-4 rounded-xl border border-emerald-300 text-[#15803D] text-sm font-semibold hover:bg-emerald-50 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              <span>Réactiver le membre</span>
            </button>
          )
        ) : (
          <p className="text-xs text-[#707A6A] text-center">
            Le compte du Dieuwrigne ne peut pas être désactivé.
          </p>
        )}
      </div>
    </div>
  );
}
