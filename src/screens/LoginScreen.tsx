import React, { useState } from 'react';
import { AdminLogo } from '../components/AdminLogo';
import { FieldLabel, PrimaryButton, TextInput } from '../components/UiPrimitives';
import { LANGUAGE_OPTIONS, uiText } from '../lib/i18n';
import { supabaseApi } from '../lib/supabaseApi';
import type { UiLanguage } from '../types';

interface LoginScreenProps {
  lang: UiLanguage;
  onChangeLang: (lang: UiLanguage) => void;
  onSignedIn: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ lang, onChangeLang, onSignedIn }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const tr = (en: string, hi: string, pa: string) => uiText(en, hi, pa, lang);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Enter both email and password.');
      return;
    }
    setLoading(true);
    try {
      await supabaseApi.signIn(email.trim(), password);
      onSignedIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F5F7FA] px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-[#E0E6ED] bg-white p-8 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <AdminLogo className="h-14 w-14 shrink-0" />
            <div>
              <h1 className="text-xl font-bold tracking-tight text-[#161B22]">Bustime Admin</h1>
              <p className="text-sm font-medium text-[#535E6E]">
                {tr('Private owner access', 'निजी मालिक पहुँच', 'ਨਿੱਜੀ ਮਾਲਕ ਪਹੁੰਚ')}
              </p>
            </div>
          </div>
          <select
            aria-label="Language"
            value={lang}
            onChange={(e) => onChangeLang(e.target.value as UiLanguage)}
            className="rounded-lg border border-[#D4DCE6] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-[#334155]"
          >
            {LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <form onSubmit={handleSubmit} className="mt-7 space-y-4">
          <div>
            <FieldLabel htmlFor="login-email">{tr('Email', 'ईमेल', 'ਈਮੇਲ')}</FieldLabel>
            <TextInput
              id="login-email"
              type="email"
              autoComplete="username"
              placeholder="owner@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div>
            <FieldLabel htmlFor="login-password">{tr('Password', 'पासवर्ड', 'ਪਾਸਵਰਡ')}</FieldLabel>
            <TextInput
              id="login-password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[#F2C7C1] bg-[#FFF1EE] px-3.5 py-2.5 text-xs font-medium text-[#B42318]"
            >
              {error}
            </div>
          )}

          <PrimaryButton type="submit" disabled={loading} className="w-full">
            {loading ? tr('Signing in…', 'साइन इन हो रहा है…', 'ਸਾਈਨ ਇਨ ਹੋ ਰਿਹਾ ਹੈ…') : tr('Sign in', 'साइन इन', 'ਸਾਈਨ ਇਨ')}
          </PrimaryButton>
        </form>

        <p className="mt-6 text-center text-xs text-[#64748B]">
          Authorized Supabase owner UID required for publishing and review operations.
        </p>
      </div>
    </div>
  );
};
