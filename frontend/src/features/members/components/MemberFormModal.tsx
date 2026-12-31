import { useId, useState, type FormEvent } from 'react';

interface MemberFormModalProps {
  mode: 'create' | 'edit';
  initialValues: { fullName: string; phone: string; joinedAt: string };
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (values: { fullName: string; phone: string; joinedAt?: string }) => void;
}

export function MemberFormModal({
  mode,
  initialValues,
  submitting,
  error,
  onClose,
  onSubmit,
}: MemberFormModalProps) {
  const baseId = useId();
  const fullNameId = `${baseId}-fullName`;
  const phoneId = `${baseId}-phone`;
  const joinedAtId = `${baseId}-joinedAt`;

  const [fullName, setFullName] = useState(initialValues.fullName);
  const [phone, setPhone] = useState(initialValues.phone);
  const [joinedAt, setJoinedAt] = useState(initialValues.joinedAt);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const joinedAtIso = joinedAt ? new Date(`${joinedAt}T00:00:00.000Z`).toISOString() : undefined;
    onSubmit({ fullName, phone, joinedAt: joinedAtIso });
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog">
      <div className="w-full max-w-md bg-white border border-[#E5E2D9] rounded-2xl p-6 shadow-lg">
        <h3 className="font-display text-lg font-bold text-[#181D16] mb-4">
          {mode === 'create' ? 'Ajouter un membre' : 'Modifier un membre'}
        </h3>
        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor={fullNameId} className="block text-sm font-semibold text-[#181D16] mb-1">
              Nom complet
            </label>
            <input
              id={fullNameId}
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5]"
            />
          </div>
          <div>
            <label htmlFor={phoneId} className="block text-sm font-semibold text-[#181D16] mb-1">
              Téléphone
            </label>
            <input
              id={phoneId}
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5]"
            />
          </div>
          <div>
            <label htmlFor={joinedAtId} className="block text-sm font-semibold text-[#181D16] mb-1">
              Date d’adhésion
            </label>
            <input
              id={joinedAtId}
              type="date"
              value={joinedAt}
              onChange={(e) => setJoinedAt(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5]"
            />
          </div>
          {mode === 'create' && (
            <p className="text-xs text-[#404A3B] bg-[#FAF8F3] p-3 rounded-xl border border-[#E5E2D9]">
              Le numéro de membre et un mot de passe temporaire seront générés automatiquement côté
              serveur.
            </p>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[#E5E2D9] text-sm font-semibold cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
