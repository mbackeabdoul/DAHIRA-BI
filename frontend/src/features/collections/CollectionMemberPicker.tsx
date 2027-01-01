import type { FinanceActiveMemberDto } from '../cash/financeMembersApi';

interface CollectionMemberPickerProps {
  members: FinanceActiveMemberDto[];
  selectedIds: string[];
  isLoading: boolean;
  errorMessage: string | null;
  onToggleMember: (memberId: string) => void;
}

export function CollectionMemberPicker({
  members,
  selectedIds,
  isLoading,
  errorMessage,
  onToggleMember,
}: CollectionMemberPickerProps) {
  return (
    <div className="rounded-xl border border-[#E5E2D9] bg-[#FAF8F3] p-3.5 space-y-2">
      <div className="flex items-center justify-between text-xs font-semibold text-[#404A3B]">
        <span>Membres actifs concernés</span>
        <span>{selectedIds.length} sélectionné(s)</span>
      </div>
      {errorMessage ? (
        <div
          role="alert"
          className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs"
        >
          {errorMessage}
        </div>
      ) : isLoading ? (
        <p className="text-xs text-[#707A6A]">Chargement des membres actifs…</p>
      ) : members.length === 0 ? (
        <p className="text-xs text-[#707A6A]">Aucun membre actif disponible.</p>
      ) : (
        <div className="max-h-40 overflow-y-auto divide-y divide-[#E5E2D9] bg-white rounded-lg border border-[#E5E2D9]">
          {members.map((member) => (
            <label
              key={member.id}
              className="flex items-center gap-2.5 px-3 py-2 text-sm text-[#181D16] hover:bg-[#FAF8F3] cursor-pointer"
            >
              <input
                type="checkbox"
                checked={selectedIds.includes(member.id)}
                onChange={() => onToggleMember(member.id)}
                className="w-4 h-4 accent-[#14532D]"
              />
              <span className="font-medium">{member.fullName}</span>
              <span className="text-xs font-mono text-[#707A6A] ml-auto">
                {member.memberNumber}
              </span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
