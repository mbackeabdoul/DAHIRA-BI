interface ConfirmDialogProps {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  danger = false,
  busy = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md bg-white border border-[#E5E2D9] rounded-2xl p-6 shadow-lg space-y-4">
        <h3 className="font-display text-lg font-bold text-[#181D16]">{title}</h3>
        <p className="text-sm text-[#404A3B] leading-relaxed">{description}</p>
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="px-4 py-2.5 rounded-xl border border-[#E5E2D9] text-sm font-semibold text-[#181D16] hover:bg-[#FAF8F3] cursor-pointer"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`px-4 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60 ${
              danger ? 'bg-[#B91C1C] hover:bg-red-800' : 'bg-[#14532D] hover:bg-[#0F3E21]'
            }`}
          >
            {busy ? 'En cours…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
