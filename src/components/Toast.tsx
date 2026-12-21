import React from 'react';
import { X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'error';
}

export const ToastContainer: React.FC<{
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;
  return (
    <div
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const toneClasses =
          t.tone === 'error'
            ? 'border-[#F2C7C1] bg-[#FFF1EE] text-[#9A1B12]'
            : t.tone === 'success'
              ? 'border-[#B6DFCD] bg-[#EEF9F3] text-[#0E5E41]'
              : 'border-[#C8D9EC] bg-[#153456] text-white';
        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-md ${toneClasses}`}
          >
            <span className="leading-snug">{t.text}</span>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              className="rounded-md p-0.5 opacity-75 hover:opacity-100"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
