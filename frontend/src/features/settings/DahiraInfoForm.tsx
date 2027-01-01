import { useEffect, useId, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Building2, Save } from 'lucide-react';
import { DASHBOARD_QUERY_KEY } from '../dashboard/dashboardApi';
import { MEMBER_CARD_QUERY_KEY } from '../members/memberCardApi';
import {
  ACTIVITY_LOGS_QUERY_KEY,
  SETTINGS_QUERY_KEY,
  getSettingsErrorMessage,
  settingsApi,
  type DahiraSettingsDto,
  type DahiraSettingsUpdateInput,
} from './settingsApi';

interface DahiraInfoFormProps {
  settings: DahiraSettingsDto;
  onUpdated?: () => Promise<void> | void;
}

export function DahiraInfoForm({ settings, onUpdated }: DahiraInfoFormProps) {
  const qc = useQueryClient();
  const baseId = useId();
  const nameId = `${baseId}-name`;
  const cityId = `${baseId}-city`;
  const addressId = `${baseId}-address`;
  const descId = `${baseId}-description`;

  const [name, setName] = useState(settings.name);
  const [city, setCity] = useState(settings.city);
  const [address, setAddress] = useState(settings.address ?? '');
  const [description, setDescription] = useState(settings.description ?? '');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    setName(settings.name);
    setCity(settings.city);
    setAddress(settings.address ?? '');
    setDescription(settings.description ?? '');
  }, [settings.name, settings.city, settings.address, settings.description, settings.updatedAt]);

  const updateMutation = useMutation({
    mutationFn: (payload: DahiraSettingsUpdateInput) => settingsApi.updateSettings(payload),
    onSuccess: async () => {
      setError(null);
      setSuccess('Informations de la dahira enregistrées avec succès.');
      void qc.invalidateQueries({ queryKey: SETTINGS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: MEMBER_CARD_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: ACTIVITY_LOGS_QUERY_KEY });
      await onUpdated?.();
    },
    onError: (err) => {
      setSuccess(null);
      setError(
        getSettingsErrorMessage(err, 'Impossible d’enregistrer les informations de la dahira.'),
      );
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const trimmedName = name.trim();
    const trimmedCity = city.trim();
    if (trimmedName.length < 2) {
      setError('Le nom de la dahira doit contenir au moins 2 caractères.');
      return;
    }
    if (trimmedCity.length < 2) {
      setError('La ville doit contenir au moins 2 caractères.');
      return;
    }

    updateMutation.mutate({
      name: trimmedName,
      city: trimmedCity,
      address: address.trim() || null,
      description: description.trim() || null,
    });
  }

  return (
    <section className="bg-white border border-[#E5E2D9] rounded-2xl p-6 space-y-5">
      <div className="flex items-center gap-2.5">
        <Building2 className="w-5 h-5 text-[#14532D]" />
        <div>
          <h2 className="font-display text-lg font-bold text-[#181D16]">
            Informations générales
          </h2>
          <p className="text-xs text-[#707A6A]">
            Ces informations apparaissent sur les écrans de la dahira et les cartes de membres.
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
          {error}
        </div>
      )}
      {success && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[#15803D] text-sm">
          {success}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor={nameId} className="block text-sm font-semibold text-[#181D16] mb-1">
              Nom de la dahira
            </label>
            <input
              id={nameId}
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] bg-white text-sm focus:outline-none focus:border-[#14532D]"
            />
          </div>
          <div>
            <label htmlFor={cityId} className="block text-sm font-semibold text-[#181D16] mb-1">
              Ville
            </label>
            <input
              id={cityId}
              type="text"
              required
              maxLength={80}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] bg-white text-sm focus:outline-none focus:border-[#14532D]"
            />
          </div>
        </div>

        <div>
          <label htmlFor={addressId} className="block text-sm font-semibold text-[#181D16] mb-1">
            Adresse / Lieu de rencontre (facultatif)
          </label>
          <input
            id={addressId}
            type="text"
            maxLength={250}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Quartier, rue ou siège de la dahira…"
            className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] bg-white text-sm focus:outline-none focus:border-[#14532D]"
          />
        </div>

        <div>
          <label htmlFor={descId} className="block text-sm font-semibold text-[#181D16] mb-1">
            Présentation / Description (facultatif)
          </label>
          <textarea
            id={descId}
            rows={3}
            maxLength={1000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Vocation, programme hebdomadaire ou présentation courte…"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#D1CEC5] bg-white text-sm focus:outline-none focus:border-[#14532D]"
          />
        </div>

        <button
          type="submit"
          disabled={updateMutation.isPending}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] disabled:opacity-60 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>
            {updateMutation.isPending ? 'Enregistrement…' : 'Enregistrer les informations'}
          </span>
        </button>
      </form>
    </section>
  );
}
