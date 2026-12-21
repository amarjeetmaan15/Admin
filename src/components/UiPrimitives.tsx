import React from 'react';
import { ChevronLeft } from 'lucide-react';

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  onBack?: () => void;
  backLabel?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, onBack, backLabel = 'Back', actions }) => (
  <div className="mb-6 flex flex-col gap-3 border-b border-[#E0E6ED] pb-4 sm:flex-row sm:items-end sm:justify-between">
    <div className="min-w-0">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="mb-2 inline-flex items-center gap-1 rounded-lg border border-[#C8D9EC] bg-[#EAF2FB] px-3 py-1.5 text-xs font-medium text-[#245B8F] transition-colors hover:bg-[#DCE9F8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245B8F] whitespace-nowrap shrink-0"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>{backLabel}</span>
        </button>
      )}
      <h1 className="text-2xl font-bold tracking-tight text-[#161B22]">{title}</h1>
      {subtitle && <p className="mt-1 max-w-2xl text-sm text-[#535E6E]">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </div>
);

export const PrimaryButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & { size?: 'sm' | 'md' }
> = ({ className = '', size = 'md', ...props }) => (
  <button
    type="button"
    {...props}
    className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[#245B8F] font-medium text-white transition-colors hover:bg-[#1C4673] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245B8F] whitespace-nowrap shrink-0 ${
      size === 'sm' ? 'px-3.5 py-2 text-xs' : 'min-h-[44px] px-4 py-2.5 text-sm'
    } ${className}`}
  />
);

export const SecondaryButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & { size?: 'sm' | 'md' }
> = ({ className = '', size = 'md', ...props }) => (
  <button
    type="button"
    {...props}
    className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#C8D9EC] bg-[#EAF2FB] font-medium text-[#245B8F] transition-colors hover:bg-[#DCE9F8] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245B8F] whitespace-nowrap shrink-0 ${
      size === 'sm' ? 'px-3.5 py-2 text-xs' : 'min-h-[44px] px-4 py-2.5 text-sm'
    } ${className}`}
  />
);

export const DangerButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & { size?: 'sm' | 'md' }
> = ({ className = '', size = 'md', ...props }) => (
  <button
    type="button"
    {...props}
    className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#F2C7C1] bg-[#FFF1EE] font-medium text-[#B42318] transition-colors hover:bg-[#FFE3DF] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B42318] whitespace-nowrap shrink-0 ${
      size === 'sm' ? 'px-3.5 py-2 text-xs' : 'min-h-[44px] px-4 py-2.5 text-sm'
    } ${className}`}
  />
);

export const TextInput: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({
  className = '',
  ...props
}) => (
  <input
    {...props}
    className={`w-full rounded-xl border border-[#D4DCE6] bg-white px-3.5 py-2.5 text-sm text-[#161B22] placeholder:text-[#7B8798] transition-colors focus:border-[#245B8F] focus:outline-none focus:ring-2 focus:ring-[#245B8F]/15 disabled:bg-[#F5F7FA] disabled:text-[#64748B] ${className}`}
  />
);

export const TextArea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement>> = ({
  className = '',
  ...props
}) => (
  <textarea
    {...props}
    className={`w-full rounded-xl border border-[#D4DCE6] bg-white px-3.5 py-2.5 text-sm text-[#161B22] placeholder:text-[#7B8798] transition-colors focus:border-[#245B8F] focus:outline-none focus:ring-2 focus:ring-[#245B8F]/15 ${className}`}
  />
);

export const SelectInput: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({
  className = '',
  ...props
}) => (
  <select
    {...props}
    className={`w-full rounded-xl border border-[#D4DCE6] bg-white px-3.5 py-2.5 text-sm text-[#161B22] transition-colors focus:border-[#245B8F] focus:outline-none focus:ring-2 focus:ring-[#245B8F]/15 ${className}`}
  />
);

export const FieldLabel: React.FC<{
  children: React.ReactNode;
  htmlFor?: string;
  hint?: string;
}> = ({ children, htmlFor, hint }) => (
  <div className="mb-1.5">
    <label htmlFor={htmlFor} className="block text-xs font-semibold text-[#334155]">
      {children}
    </label>
    {hint && <p className="mt-0.5 text-xs text-[#64748B]">{hint}</p>}
  </div>
);

export const ToggleRow: React.FC<{
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}> = ({ label, description, checked, onChange }) => (
  <label className="flex cursor-pointer items-center justify-between gap-4 border-b border-[#EDF1F5] py-3 last:border-b-0">
    <div className="min-w-0">
      <span className="block text-sm font-medium text-[#161B22]">{label}</span>
      {description && <span className="block text-xs text-[#64748B]">{description}</span>}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245B8F] ${
        checked ? 'bg-[#245B8F]' : 'bg-[#CBD5E1]'
      }`}
    >
      <span
        className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-5.5' : 'translate-x-1'
        }`}
      />
    </button>
  </label>
);

export const EmptyState: React.FC<{
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="rounded-xl border border-[#E0E6ED] bg-white px-6 py-10 text-center">
    <p className="text-sm font-semibold text-[#161B22]">{title}</p>
    {description && <p className="mx-auto mt-1 max-w-md text-xs text-[#64748B]">{description}</p>}
    {action && <div className="mt-4 flex justify-center">{action}</div>}
  </div>
);

export const LoadingRows: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div className="space-y-2.5" aria-busy="true" aria-label="Loading">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="h-14 animate-pulse rounded-xl border border-[#E6ECF2] bg-white"
      />
    ))}
  </div>
);
