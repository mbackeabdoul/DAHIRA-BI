import { useId, useState, type FormEvent } from 'react';
import { Check, Shield } from 'lucide-react';
import { ApiError } from '../../../api/httpClient';
import type { FixedPermission } from '../../../api/types';
import { getPermissionMeta } from '../permissionMeta';

interface CreateRoleFormProps {
  permissions: FixedPermission[];
  submitting: boolean;
  onCreate: (payload: { name: string; permissions: string[] }) => Promise<void>;
}

export function CreateRoleForm({ permissions, submitting, onCreate }: CreateRoleFormProps) {
  const baseId = useId();
  const roleNameId = `${baseId}-role-name`;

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
    <div className="lg:col-span-5 bg-white border border-[#E5E2D9] rounded-2xl p-6 space-y-5 shadow-[0_1px_2px_rgba(20,83,45,0.04)]">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#14532D]/10 border border-[#14532D]/15 flex items-center justify-center shrink-0">
          <Shield className="w-5 h-5 text-[#14532D]" />
        </div>
        <div>
          <h2 className="font-display text-lg font-bold text-[#181D16]">
            Créer un rôle personnalisé
          </h2>
          <p className="text-xs text-[#707A6A] mt-0.5">
            Assemblez librement les responsabilités à déléguer au sein de votre dahira.
          </p>
        </div>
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

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor={roleNameId} className="block text-sm font-semibold text-[#181D16] mb-1.5">
            Nom du rôle
          </label>
          <input
            id={roleNameId}
            type="text"
            required
            placeholder="Ex. Délégué terrain"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] bg-white focus:outline-none focus:border-[#14532D]"
          />
        </div>

        <fieldset className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <legend className="text-sm font-semibold text-[#181D16]">
              Permissions autorisées (4 fixes)
            </legend>
            <span className="text-[11px] font-semibold text-[#14532D] bg-[#14532D]/10 px-2 py-0.5 rounded-full">
              {selectedPerms.length} / {permissions.length}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5">
            {permissions.map((perm) => {
              const meta = getPermissionMeta(perm.id, perm.label);
              const Icon = meta.icon;
              const checked = selectedPerms.includes(perm.id);
              const checkboxId = `${baseId}-perm-${perm.id}`;

              return (
                <label
                  key={perm.id}
                  htmlFor={checkboxId}
                  className={`group relative flex items-start gap-3 p-3.5 rounded-xl border transition-all cursor-pointer select-none ${
                    checked
                      ? 'border-[#C9A227] bg-[#14532D]/[0.05] shadow-[0_0_0_1px_rgba(201,162,39,0.35)]'
                      : 'border-[#E5E2D9] bg-white hover:border-[#14532D]/40 hover:bg-[#FAF8F3]'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                      checked
                        ? 'bg-[#14532D] text-[#FED255]'
                        : 'bg-[#FAF8F3] border border-[#E5E2D9] text-[#14532D] group-hover:bg-[#14532D]/10'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-[#181D16] leading-snug">
                      {meta.title}
                    </span>
                    <span className="sr-only"> — </span>
                    <span className="block text-xs text-[#404A3B] mt-0.5 leading-relaxed">
                      {meta.description}
                    </span>
                  </span>

                  <span className="relative flex items-center justify-center w-5 h-5 mt-0.5 shrink-0">
                    <input
                      id={checkboxId}
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePerm(perm.id)}
                      className={`peer appearance-none w-5 h-5 rounded-md border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14532D]/40 ${
                        checked
                          ? 'bg-[#14532D] border-[#14532D]'
                          : 'bg-white border-[#D1CEC5] hover:border-[#14532D]'
                      }`}
                    />
                    <Check
                      aria-hidden="true"
                      className={`pointer-events-none absolute w-3.5 h-3.5 stroke-[3] text-white transition-opacity ${
                        checked ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <p className="text-xs text-[#707A6A] bg-[#FAF8F3] p-3.5 rounded-xl border border-[#E5E2D9] leading-relaxed">
          La gestion des rôles, des paramètres, des sauvegardes et la réinitialisation des mots de
          passe restent réservées au Dieuwrigne.
        </p>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] disabled:opacity-60 transition-colors cursor-pointer"
        >
          {submitting ? 'Création…' : 'Créer le rôle'}
        </button>
      </form>
    </div>
  );
}
