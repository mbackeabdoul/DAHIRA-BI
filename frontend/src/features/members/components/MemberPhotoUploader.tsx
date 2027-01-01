import { useContext, useId, useRef, useState, type ChangeEvent } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { Camera, Trash2 } from 'lucide-react';
import type { MemberItem } from '../../../api/types';
import { validateImageFileClient } from '../../settings/settingsApi';
import { MEMBERS_QUERY_KEY } from '../hooks/useMembers';
import { MEMBER_CARD_QUERY_KEY } from '../memberCardApi';
import { getMemberPhotoErrorMessage, memberPhotoApi } from '../memberPhotoApi';

interface MemberPhotoUploaderProps {
  member: MemberItem;
  isDieuwrigne: boolean;
  onPhotoChanged?: () => void;
}

export function MemberPhotoUploader({
  member,
  isDieuwrigne,
  onPhotoChanged,
}: MemberPhotoUploaderProps) {
  const queryClient = useContext(QueryClientContext);
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // RM-06: un délégué ne peut jamais modifier la photo du Dieuwrigne
  const canManagePhoto = isDieuwrigne || member.accountType !== 'dieuwrigne';
  if (!canManagePhoto) {
    return null;
  }

  function invalidatePhotoQueries() {
    if (queryClient) {
      void queryClient.invalidateQueries({ queryKey: MEMBERS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: MEMBER_CARD_QUERY_KEY });
    }
    onPhotoChanged?.();
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (inputRef.current) {
      inputRef.current.value = '';
    }
    if (!file) return;

    setSuccess(null);
    const validationError = validateImageFileClient(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    setBusy(true);
    try {
      await memberPhotoApi.uploadMemberPhoto(member.id, file);
      setSuccess('Photo du membre mise à jour.');
      invalidatePhotoQueries();
    } catch (err) {
      setError(getMemberPhotoErrorMessage(err, 'Impossible de téléverser la photo du membre.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      await memberPhotoApi.deleteMemberPhoto(member.id);
      setSuccess('Photo du membre supprimée.');
      invalidatePhotoQueries();
    } catch (err) {
      setError(getMemberPhotoErrorMessage(err, 'Impossible de supprimer la photo du membre.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 pt-1">
      <div className="flex flex-wrap items-center gap-2">
        <label
          htmlFor={inputId}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#14532D] bg-white text-[#14532D] text-xs font-semibold hover:bg-[#14532D]/5 cursor-pointer"
        >
          <Camera className="w-3.5 h-3.5" />
          <span>{busy ? 'Envoi…' : member.hasPhoto ? 'Changer la photo' : 'Photo du membre'}</span>
        </label>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          aria-label="Photo du membre (PNG, JPEG ou WebP, max 512 Ko)"
          accept="image/png,image/jpeg,image/webp"
          disabled={busy}
          onChange={(e) => void handleFileChange(e)}
          className="sr-only"
        />

        {member.hasPhoto && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDelete()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-red-300 text-[#B91C1C] text-xs font-semibold hover:bg-red-50 disabled:opacity-60 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Supprimer la photo</span>
          </button>
        )}
      </div>

      <p className="text-[11px] text-[#707A6A]">PNG, JPEG ou WebP · 512 Ko max</p>

      {error && (
        <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
          {error}
        </p>
      )}
      {success && (
        <p className="text-xs text-[#15803D] bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
          {success}
        </p>
      )}
    </div>
  );
}
