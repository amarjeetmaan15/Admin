import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Trash2, Upload } from 'lucide-react';
import {
  DangerButton,
  FieldLabel,
  LoadingRows,
  PrimaryButton,
  SecondaryButton,
  SelectInput,
  TextInput,
  ToggleRow,
} from '../components/UiPrimitives';
import { supabaseApi } from '../lib/supabaseApi';
import type { AdConfig } from '../types';

export const AdvertisementTab: React.FC<{
  onConfirm: (message: string, onYes: () => void, destructive?: boolean) => void;
  onToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
}> = ({ onConfirm, onToast }) => {
  const [loading, setLoading] = useState(true);
  const [savingMy, setSavingMy] = useState(false);
  const [savingStartio, setSavingStartio] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [config, setConfig] = useState<AdConfig>({});
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  // My Advertisement state
  const [enabled, setEnabled] = useState(false);
  const [category, setCategory] = useState<'general' | 'bus_route' | 'bus_operator'>('general');
  const [posterUrl, setPosterUrl] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [closeDelay, setCloseDelay] = useState(3);
  const [checkRouteEnabled, setCheckRouteEnabled] = useState(false);
  const [targetId, setTargetId] = useState('');
  const [callEnabled, setCallEnabled] = useState(false);
  const [phone, setPhone] = useState('');
  const [linkEnabled, setLinkEnabled] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkLabel, setLinkLabel] = useState('Learn more');

  // Start.io state
  const [appId, setAppId] = useState('');
  const [bannerEnabled, setBannerEnabled] = useState(false);
  const [mainBannerEnabled, setMainBannerEnabled] = useState(false);
  const [bookBannerEnabled, setBookBannerEnabled] = useState(false);
  const [nativeEnabled, setNativeEnabled] = useState(false);
  const [resultsNativeEnabled, setResultsNativeEnabled] = useState(false);
  const [fullscreenEnabled, setFullscreenEnabled] = useState(false);
  const [busEvery, setBusEvery] = useState('4');
  const [fullscreenEvery, setFullscreenEvery] = useState('5');

  const hydrate = useCallback((cfg: AdConfig) => {
    const my = cfg.my ?? {};
    const st = cfg.startio ?? {};
    setConfig(cfg);
    setEnabled(Boolean(my.enabled));
    setCategory(
      my.category === 'bus_route' || my.category === 'bus_operator' ? my.category : 'general',
    );
    setPosterUrl(my.poster_url ?? '');
    setStartDate(my.start_date ?? '');
    setEndDate(my.end_date ?? '');
    setCloseDelay(Math.min(4, Math.max(2, Number(my.close_delay ?? 3))));
    setCheckRouteEnabled(Boolean(my.check_route_enabled));
    setTargetId(my.target_id ?? my.route_id ?? '');
    setCallEnabled(Boolean(my.call_enabled));
    setPhone(my.phone ?? '');
    setLinkEnabled(Boolean(my.link_enabled));
    setLinkUrl(my.url ?? '');
    setLinkLabel(my.link_label ?? 'Learn more');

    setAppId(st.app_id ?? '');
    setBannerEnabled(Boolean(st.banner_enabled));
    setMainBannerEnabled(Boolean(st.main_banner_enabled));
    setBookBannerEnabled(Boolean(st.book_bus_banner_enabled));
    setNativeEnabled(Boolean(st.native_enabled));
    setResultsNativeEnabled(Boolean(st.results_native_enabled));
    setFullscreenEnabled(Boolean(st.fullscreen_enabled));
    setBusEvery(String(st.bus_every ?? 4));
    setFullscreenEvery(String(st.fullscreen_every ?? 5));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const cfg = await supabaseApi.loadAdSettings();
      hydrate(cfg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load advertisement settings.');
    } finally {
      setLoading(false);
    }
  }, [hydrate]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const extMap: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
    };
    const ext = extMap[file.type];
    if (!ext) {
      onToast('Use JPG, PNG or WebP image.', 'error');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      onToast('Image is larger than 8 MB.', 'error');
      return;
    }
    setUploading(true);
    try {
      const path = `campaign-${Date.now()}-${Math.floor(100000 + Math.random() * 900000)}.${ext}`;
      const url = await supabaseApi.uploadAdPoster(path, file);
      setPosterUrl(url);
      onToast('Poster uploaded. Preview updated. Click Save My Advertisement.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Poster upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  }

  async function handleDeletePoster() {
    if (!posterUrl.trim()) return;
    try {
      await supabaseApi.deleteAdPoster(posterUrl.trim());
      setPosterUrl('');
      onToast('Poster deleted and campaign URL cleared.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Poster delete failed.', 'error');
    }
  }

  async function handleSaveMy(e: React.FormEvent) {
    e.preventDefault();
    const pUrl = posterUrl.trim();
    if (enabled && !pUrl) {
      onToast('Upload or enter a poster URL before enabling the campaign.', 'error');
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      onToast('Campaign end date must be on or after start date.', 'error');
      return;
    }
    if (checkRouteEnabled && !targetId.trim()) {
      onToast('Enter a listed target ID for the selected campaign category.', 'error');
      return;
    }
    if (callEnabled && !phone.trim()) {
      onToast('Enter a phone number for Call.', 'error');
      return;
    }
    if (linkEnabled && !/^https?:\/\/.+/i.test(linkUrl.trim())) {
      onToast('Enter a valid http:// or https:// URL.', 'error');
      return;
    }

    setSavingMy(true);
    try {
      const next: AdConfig = {
        ...config,
        my: {
          ...(config.my ?? {}),
          enabled,
          category,
          poster_url: pUrl,
          start_date: startDate.trim(),
          end_date: endDate.trim(),
          close_delay: closeDelay,
          check_route_enabled: checkRouteEnabled,
          target_id: targetId.trim(),
          route_id: targetId.trim(),
          call_enabled: callEnabled,
          phone: phone.trim(),
          link_enabled: linkEnabled,
          url: linkUrl.trim(),
          link_label: linkLabel.trim(),
        },
      };
      await supabaseApi.saveAdSettings(next);
      setConfig(next);
      onToast('My Advertisement settings saved.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setSavingMy(false);
    }
  }

  async function handleSaveStartio(e: React.FormEvent) {
    e.preventDefault();
    const clamp = (v: string, fallback: number) => {
      const n = Number.parseInt(v, 10);
      if (!Number.isFinite(n)) return fallback;
      return Math.min(100, Math.max(1, n));
    };
    setSavingStartio(true);
    try {
      const next: AdConfig = {
        ...config,
        startio: {
          ...(config.startio ?? {}),
          app_id: appId.trim(),
          banner_enabled: bannerEnabled,
          main_banner_enabled: mainBannerEnabled,
          book_bus_banner_enabled: bookBannerEnabled,
          native_enabled: nativeEnabled,
          results_native_enabled: resultsNativeEnabled,
          fullscreen_enabled: fullscreenEnabled,
          bus_every: clamp(busEvery, 4),
          fullscreen_every: clamp(fullscreenEvery, 5),
        },
      };
      await supabaseApi.saveAdSettings(next);
      setConfig(next);
      onToast('Start.io settings saved.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save Start.io settings.', 'error');
    } finally {
      setSavingStartio(false);
    }
  }

  if (loading) return <LoadingRows count={5} />;
  if (error) {
    return (
      <div className="space-y-3 rounded-2xl border border-[#F2C7C1] bg-[#FFF1EE] p-5 text-sm text-[#B42318]">
        <p>{error}</p>
        <SecondaryButton size="sm" onClick={() => void load()}>
          Retry
        </SecondaryButton>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#161B22]">Advertisement</h2>
          <p className="text-xs text-[#64748B]">
            Manage the in-app campaign poster and Start.io ad placements. Settings are shared with the app.
          </p>
        </div>
        <SecondaryButton size="sm" onClick={() => void load()}>
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh settings</span>
        </SecondaryButton>
      </div>

      <form
        onSubmit={handleSaveMy}
        className="space-y-5 rounded-2xl border border-[#E0E6ED] bg-white p-6"
      >
        <div>
          <h3 className="text-base font-bold text-[#161B22]">My Advertisement</h3>
          <p className="text-xs text-[#64748B]">A dismissible promotional poster shown inside the app.</p>
        </div>

        <ToggleRow label="Enable campaign" checked={enabled} onChange={setEnabled} />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <FieldLabel htmlFor="ad-category">Campaign category</FieldLabel>
            <SelectInput
              id="ad-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as typeof category)}
            >
              <option value="general">General promotion</option>
              <option value="bus_route">Bus Route</option>
              <option value="bus_operator">Bus Operator / Book Bus</option>
            </SelectInput>
          </div>
          <div>
            <FieldLabel htmlFor="ad-delay">Close button delay</FieldLabel>
            <SelectInput
              id="ad-delay"
              value={String(closeDelay)}
              onChange={(e) => setCloseDelay(Number(e.target.value))}
            >
              <option value="2">2 seconds</option>
              <option value="3">3 seconds</option>
              <option value="4">4 seconds</option>
            </SelectInput>
          </div>
        </div>

        <div>
          <FieldLabel
            htmlFor="ad-poster"
            hint="Recommended: 1080 × 1350 px (4:5), JPG, PNG or WebP, maximum 8 MB."
          >
            Poster image URL
          </FieldLabel>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <TextInput
              id="ad-poster"
              value={posterUrl}
              onChange={(e) => setPosterUrl(e.target.value)}
              placeholder="https://..."
            />
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
            <SecondaryButton
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="shrink-0"
            >
              <Upload className="h-4 w-4" />
              <span>{uploading ? 'Uploading…' : 'Upload poster photo'}</span>
            </SecondaryButton>
          </div>

          {posterUrl.trim() && (
            <div className="mt-4 flex flex-col items-start gap-3 sm:flex-row sm:items-end">
              <div className="overflow-hidden rounded-xl border border-[#E0E6ED] bg-[#F1F5F9] p-2">
                <img
                  src={posterUrl.trim()}
                  alt="Campaign poster preview"
                  referrerPolicy="no-referrer"
                  className="max-h-64 w-auto rounded-lg object-contain"
                />
              </div>
              <DangerButton
                size="sm"
                onClick={() =>
                  onConfirm(
                    'Delete the saved campaign poster and clear its URL?',
                    () => void handleDeletePoster(),
                    true,
                  )
                }
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete uploaded poster</span>
              </DangerButton>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="ad-start">Campaign start date</FieldLabel>
            <TextInput
              id="ad-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel htmlFor="ad-end">Campaign end date</FieldLabel>
            <TextInput
              id="ad-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>

        <div className="border-t border-[#EDF1F5] pt-4">
          <h4 className="mb-1 text-sm font-bold text-[#161B22]">Campaign actions</h4>
          <p className="mb-3 text-xs text-[#64748B]">Choose which action buttons appear with the poster.</p>

          <ToggleRow
            label="Show route / booking button"
            checked={checkRouteEnabled}
            onChange={setCheckRouteEnabled}
          />
          <div className="py-3">
            <FieldLabel htmlFor="ad-target">Target listing ID (optional)</FieldLabel>
            <TextInput
              id="ad-target"
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              placeholder="Route or operator ID"
            />
          </div>

          <ToggleRow label="Show Call button" checked={callEnabled} onChange={setCallEnabled} />
          <div className="py-3">
            <FieldLabel htmlFor="ad-phone">Call phone number</FieldLabel>
            <TextInput
              id="ad-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91..."
            />
          </div>

          <ToggleRow
            label="Show custom link button"
            checked={linkEnabled}
            onChange={setLinkEnabled}
          />
          <div className="grid grid-cols-1 gap-4 py-3 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="ad-link-url">Custom link URL</FieldLabel>
              <TextInput
                id="ad-link-url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>
            <div>
              <FieldLabel htmlFor="ad-link-label">Custom link button label</FieldLabel>
              <TextInput
                id="ad-link-label"
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
                placeholder="Learn more"
              />
            </div>
          </div>
        </div>

        <PrimaryButton type="submit" disabled={savingMy} className="w-full sm:w-auto">
          {savingMy ? 'Saving…' : 'Save My Advertisement'}
        </PrimaryButton>
      </form>

      <form
        onSubmit={handleSaveStartio}
        className="space-y-5 rounded-2xl border border-[#E0E6ED] bg-white p-6"
      >
        <div>
          <h3 className="text-base font-bold text-[#161B22]">Start.io Ads</h3>
          <p className="text-xs text-[#64748B]">
            Configure the Start.io app ID and decide where ad placements may appear.
          </p>
        </div>

        <div>
          <FieldLabel htmlFor="startio-id">Start.io App ID</FieldLabel>
          <TextInput
            id="startio-id"
            value={appId}
            onChange={(e) => setAppId(e.target.value)}
            placeholder="Enter Start.io App ID"
          />
        </div>

        <div>
          <ToggleRow label="Enable banner ads" checked={bannerEnabled} onChange={setBannerEnabled} />
          <ToggleRow
            label="Main screen banner"
            checked={mainBannerEnabled}
            onChange={setMainBannerEnabled}
          />
          <ToggleRow
            label="Book Bus screen banner"
            checked={bookBannerEnabled}
            onChange={setBookBannerEnabled}
          />
          <ToggleRow label="Enable native ads" checked={nativeEnabled} onChange={setNativeEnabled} />
          <ToggleRow
            label="Native ads in search results"
            checked={resultsNativeEnabled}
            onChange={setResultsNativeEnabled}
          />
          <ToggleRow
            label="Enable full-screen ads"
            checked={fullscreenEnabled}
            onChange={setFullscreenEnabled}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="startio-bus-every">
              Show full-screen ad after how many bus actions
            </FieldLabel>
            <TextInput
              id="startio-bus-every"
              type="number"
              min={1}
              max={100}
              value={busEvery}
              onChange={(e) => setBusEvery(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel htmlFor="startio-full-every">Full-screen frequency counter</FieldLabel>
            <TextInput
              id="startio-full-every"
              type="number"
              min={1}
              max={100}
              value={fullscreenEvery}
              onChange={(e) => setFullscreenEvery(e.target.value)}
            />
          </div>
        </div>

        <p className="text-xs text-[#9A5B13]">
          Note: These settings only configure placements. Ads serve only after the Android app build
          includes the matching Start.io SDK and placement IDs.
        </p>

        <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <PrimaryButton type="submit" disabled={savingStartio}>
            {savingStartio ? 'Saving…' : 'Save Start.io Settings'}
          </PrimaryButton>
          <span className="text-xs text-[#64748B]">
            Last saved configuration is stored in Supabase and shared with the Android Admin app.
          </span>
        </div>
      </form>
    </div>
  );
};
