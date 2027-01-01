import { useId, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderPlus, X } from 'lucide-react';
import { membersApi } from '../../api/members.api';
import {
  COLLECTIONS_QUERY_KEY,
  collectionsApi,
  getCollectionApiErrorMessage,
  type CollectionScope,
  type CollectionSummaryDto,
} from './collectionsApi';

interface CreateCollectionModalProps {
  onClose: () => void;
  onCreated?: (collection: CollectionSummaryDto) => void;
}

export function CreateCollectionModal({ onClose, onCreated }: CreateCollectionModalProps) {
  const baseId = useId();
  const qc = useQueryClient();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [amountPerMember, setAmountPerMember] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [isMandatory, setIsMandatory] = useState(false);
  const [scope, setScope] = useState<CollectionScope>('all_active');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);

  const membersQuery = useQuery({
    queryKey: ['members', 'active-for-collection'],
    queryFn: ({ signal }) => membersApi.list({ status: 'active' }, signal),
    enabled: scope === 'selected',
  });

  const createMutation = useMutation({
    mutationFn: (payload: Parameters<typeof collectionsApi.create>[0]) =>
      collectionsApi.create(payload),
    onSuccess: (created) => {
      void qc.invalidateQueries({ queryKey: COLLECTIONS_QUERY_KEY });
      onCreated?.(created);
      onClose();
    },
  });

  function toggleMember(memberId: string) {
    setSelectedIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId],
    );
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setLocalError('Le nom de la collecte est obligatoire.');
      return;
    }

    const parsedPerMember = amountPerMember.trim() ? Number(amountPerMember) : undefined;
    const parsedTarget = targetAmount.trim() ? Number(targetAmount) : undefined;

    if (parsedPerMember === undefined && parsedTarget === undefined) {
      setLocalError('Indiquez un montant par participant ou un objectif global en FCFA.');
      return;
    }
    if (
      parsedPerMember !== undefined &&
      (!Number.isSafeInteger(parsedPerMember) || parsedPerMember < 1)
    ) {
      setLocalError('Le montant par participant doit être un entier positif en FCFA.');
      return;
    }
    if (parsedTarget !== undefined && (!Number.isSafeInteger(parsedTarget) || parsedTarget < 1)) {
      setLocalError('L’objectif global doit être un entier positif en FCFA.');
      return;
    }
    if (scope === 'selected' && selectedIds.length === 0) {
      setLocalError('Sélectionnez au moins un membre actif.');
      return;
    }

    createMutation.mutate({
      name: trimmedName,
      description: description.trim() || undefined,
      amountPerMember: parsedPerMember,
      targetAmount: parsedTarget,
      dueDate: dueDate || undefined,
      isMandatory,
      scope,
      participantMemberIds: scope === 'selected' ? selectedIds : undefined,
    });
  }

  const displayError =
    localError ??
    (createMutation.error
      ? getCollectionApiErrorMessage(createMutation.error, 'Création de la collecte impossible.')
      : null);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${baseId}-title`}
    >
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden shadow-lg">
        <div className="bg-[#14532D] px-6 py-4 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <FolderPlus className="w-5 h-5 text-[#C9A227]" />
            <h2 id={`${baseId}-title`} className="font-display text-lg font-bold">
              Nouvelle collecte
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-lg text-white/80 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {displayError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              {displayError}
            </div>
          )}

          <div>
            <label htmlFor={`${baseId}-name`} className="block text-sm font-semibold text-[#181D16] mb-1">
              Nom de la collecte
            </label>
            <input
              id={`${baseId}-name`}
              type="text"
              required
              maxLength={160}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="ex. Collecte Magal 2026"
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <div>
            <label htmlFor={`${baseId}-desc`} className="block text-sm font-semibold text-[#181D16] mb-1">
              Description (facultative)
            </label>
            <textarea
              id={`${baseId}-desc`}
              rows={2}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Objet ou précisions sur la collecte"
              className="w-full p-3 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor={`${baseId}-per-member`} className="block text-sm font-semibold text-[#181D16] mb-1">
                Montant par participant (FCFA)
              </label>
              <input
                id={`${baseId}-per-member`}
                type="number"
                min={1}
                step={1}
                value={amountPerMember}
                onChange={(e) => setAmountPerMember(e.target.value)}
                placeholder="ex. 5000"
                className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
              />
            </div>

            <div>
              <label htmlFor={`${baseId}-target`} className="block text-sm font-semibold text-[#181D16] mb-1">
                Objectif global (FCFA)
              </label>
              <input
                id={`${baseId}-target`}
                type="number"
                min={1}
                step={1}
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                placeholder="ex. 50000"
                className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div>
              <label htmlFor={`${baseId}-due`} className="block text-sm font-semibold text-[#181D16] mb-1">
                Date limite (facultative)
              </label>
              <input
                id={`${baseId}-due`}
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
              />
            </div>

            <label className="flex items-center gap-2.5 h-11 px-3.5 rounded-xl border border-[#E5E2D9] bg-[#FAF8F3] text-sm text-[#181D16] cursor-pointer">
              <input
                type="checkbox"
                checked={isMandatory}
                onChange={(e) => setIsMandatory(e.target.checked)}
                className="w-4 h-4 accent-[#14532D]"
              />
              <span className="font-medium">Collecte obligatoire</span>
            </label>
          </div>

          <div>
            <label htmlFor={`${baseId}-scope`} className="block text-sm font-semibold text-[#181D16] mb-1">
              Portée des participants
            </label>
            <select
              id={`${baseId}-scope`}
              value={scope}
              onChange={(e) => setScope(e.target.value as CollectionScope)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] bg-white text-sm focus:outline-none focus:border-[#14532D]"
            >
              <option value="all_active">Tous les membres actifs</option>
              <option value="selected">Sélection de membres actifs</option>
            </select>
          </div>

          {scope === 'selected' && (
            <div className="rounded-xl border border-[#E5E2D9] bg-[#FAF8F3] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[#404A3B]">
                <span>Membres actifs concernés</span>
                <span>{selectedIds.length} sélectionné(s)</span>
              </div>
              {membersQuery.isLoading ? (
                <p className="text-xs text-[#707A6A]">Chargement des membres actifs…</p>
              ) : (membersQuery.data ?? []).length === 0 ? (
                <p className="text-xs text-[#707A6A]">Aucun membre actif disponible.</p>
              ) : (
                <div className="max-h-40 overflow-y-auto divide-y divide-[#E5E2D9] bg-white rounded-lg border border-[#E5E2D9]">
                  {(membersQuery.data ?? []).map((member) => (
                    <label
                      key={member.id}
                      className="flex items-center gap-2.5 px-3 py-2 text-sm text-[#181D16] hover:bg-[#FAF8F3] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(member.id)}
                        onChange={() => toggleMember(member.id)}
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
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={createMutation.isPending}
              className="px-4 py-2.5 rounded-xl border border-[#E5E2D9] text-sm font-semibold text-[#181D16] hover:bg-[#FAF8F3] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] disabled:opacity-60 cursor-pointer"
            >
              {createMutation.isPending ? 'Création…' : 'Créer la collecte'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
