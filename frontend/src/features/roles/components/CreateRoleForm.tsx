import { useState, type FormEvent } from 'react';
import { Shield } from 'lucide-react';
import { ApiError } from '../../../api/httpClient';
import type { FixedPermission } from '../../../api/types';

interface CreateRoleFormProps {
  permissions: FixedPermission[];
  submitting: boolean;
  onCreate: (payload: { name: string; permissions: string[] }) => Promise<void>;
}

export function CreateRoleForm({ permissions, submitting, onCreate }: CreateRoleFormProps) {
  const [name, setName] = useState('');
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function togglePerm(id: string) {
    setSelectedPerms((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (selectedPerms.length === 0) {
      setError('Sélectionnez au moins une permission.');
      return;
    }
    try {
      await onCreate({ name, permissions: selectedPerms });
      setName('');
      setSelectedPerms([]);
      setSuccess('Rôle personnalisé créé.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Création du rôle impossible.');
    }
  }

  return (
    <div className="lg:col-span-5 bg-white border border-[#E5E2D9] rounded-2xl p-6 space-y-4">
      <div className="flex items-center gap-2">
        <Shield className="w-5 h-5 text-[#14532D]" />
        <h2 className="font-display text-lg font-bold text-[#181D16]">Créer un rôle personnalisé</h2>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
          {error}
        </div>
      )}
      {success && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[#15803D] text-sm">
          {success}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-semibold text-[#181D16] mb-1.5">Nom du rôle</label>
          <input
            type="text"
            required
            placeholder="Ex. Délégué terrain"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5]"
          />
        </div>

        <div className="space-y-2">
          <p className="text-sm font-semibold text-[#181D16]">Permissions autorisées (4 fixes)</p>
          {permissions.map((perm) => (
            <label
              key={perm.id}
              className="flex items-start gap-3 p-3 rounded-xl border border-[#E5E2D9] hover:bg-[#FAF8F3] cursor-pointer"
            >
              <input
                type="checkbox"
                checked={selectedPerms.includes(perm.id)}
                onChange={() => togglePerm(perm.id)}
                className="mt-0.5 accent-[#14532D]"
              />
              <span className="text-sm text-[#181D16]">{perm.label}</span>
            </label>
          ))}
        </div>

        <p className="text-xs text-[#707A6A] bg-[#FAF8F3] p-3 rounded-xl border border-[#E5E2D9]">
          La gestion des rôles, des paramètres, des sauvegardes et la réinitialisation des mots de
          passe restent réservées au Dieuwrigne.
        </p>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] disabled:opacity-60 cursor-pointer"
        >
          {submitting ? 'Création…' : 'Créer le rôle'}
        </button>
      </form>
    </div>
  );
}
