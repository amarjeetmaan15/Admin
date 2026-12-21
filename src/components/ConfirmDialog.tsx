import React from 'react';
import { DangerButton, PrimaryButton, SecondaryButton } from './UiPrimitives';

interface ConfirmDialogProps {
  open: boolean;
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title = 'Please confirm',
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C2038]/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E0E6ED] bg-white p-6 shadow-xl">
        <h2 id="confirm-dialog-title" className="text-lg font-bold text-[#161B22]">
          {title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#475569]">{message}</p>
        <div className="mt-6 flex items-center justify-end gap-3">
          <SecondaryButton size="sm" onClick={onCancel}>
            {cancelLabel}
          </SecondaryButton>
          {destructive ? (
            <DangerButton size="sm" onClick={onConfirm}>
              {confirmLabel}
            </DangerButton>
          ) : (
            <PrimaryButton size="sm" onClick={onConfirm}>
              {confirmLabel}
            </PrimaryButton>
          )}
        </div>
      </div>
    </div>
  );
};
