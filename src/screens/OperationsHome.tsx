import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bus,
  ClipboardCheck,
  Edit3,
  History,
  List,
  MapPin,
  PlusCircle,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { SecondaryButton } from '../components/UiPrimitives';
import { uiText } from '../lib/i18n';
import { localStore } from '../lib/localStore';
import { supabaseApi } from '../lib/supabaseApi';
import type { ScreenName, SyncDevice, SyncErrorRecord, UiLanguage } from '../types';

interface OperationsHomeProps {
  lang: UiLanguage;
  revision: number;
  busySync: boolean;
  onSyncNow: () => void;
  onReloadFullData: () => void;
  onNavigate: (screen: ScreenName) => void;
  onAddRoute: () => void;
  onAddPlace: () => void;
}

export const OperationsHome: React.FC<OperationsHomeProps> = ({
  lang,
  revision,
  busySync,
  onSyncNow,
  onReloadFullData,
  onNavigate,
  onAddRoute,
  onAddPlace,
}) => {
  const tr = (en: string, hi: string, pa: string) => uiText(en, hi, pa, lang);
  const [statusError, setStatusError] = useState(false);
  const [pendingErrors, setPendingErrors] = useState(0);
  const [failedDevices, setFailedDevices] = useState(0);
  const [statusLoaded, setStatusLoaded] = useState(false);

  const routeCount = localStore.getAllRoutes().length;
  const placeCount = localStore.getAllPlaces().length;

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const result = await supabaseApi.history<{
          ok?: boolean;
          devices?: SyncDevice[];
          errors?: SyncErrorRecord[];
        }>({ action: 'sync-monitor', status: 'pending' });
        if (!active) return;
        if (result.ok === false) throw new Error('Sync status request failed.');
        const devices = result.devices ?? [];
        const errors = result.errors ?? [];
        setPendingErrors(errors.filter((e) => e.status === 'pending').length);
        setFailedDevices(
          devices.filter((d) => typeof d.last_error === 'string' && d.last_error.trim().length > 0).length,
        );
        setStatusError(false);
      } catch {
        if (!active) return;
        setStatusError(true);
      } finally {
        if (active) setStatusLoaded(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [revision]);

  const tiles: Array<{
    key: string;
    label: string;
    description: string;
    color: string;
    icon: React.ReactNode;
    onClick: () => void;
  }> = [
    {
      key: 'sync',
      label: tr('Sync now', 'अभी सिंक करें', 'ਹੁਣੇ ਸਿੰਕ ਕਰੋ'),
      description: 'Fetch latest delta changes',
      color: 'bg-[#2463A6] hover:bg-[#1D5188]',
      icon: <RefreshCw className={`h-5 w-5 ${busySync ? 'animate-spin' : ''}`} />,
      onClick: onSyncNow,
    },
    {
      key: 'route-list',
      label: tr('Route List', 'रूट सूची', 'ਰੂਟ ਸੂਚੀ'),
      description: `${routeCount} cached routes`,
      color: 'bg-[#147D75] hover:bg-[#0F645E]',
      icon: <List className="h-5 w-5" />,
      onClick: () => onNavigate('route-list'),
    },
    {
      key: 'find-route',
      label: tr('Find Route', 'रूट खोजें', 'ਰੂਟ ਲੱਭੋ'),
      description: 'Search by stop, From or To',
      color: 'bg-[#2563A8] hover:bg-[#1C4D84]',
      icon: <Search className="h-5 w-5" />,
      onClick: () => onNavigate('find-route'),
    },
    {
      key: 'place-list',
      label: tr('Bus Stop List', 'बस स्टॉप सूची', 'ਬੱਸ ਸਟਾਪ ਸੂਚੀ'),
      description: `${placeCount} cached stops`,
      color: 'bg-[#3973B9] hover:bg-[#2D5B94]',
      icon: <MapPin className="h-5 w-5" />,
      onClick: () => onNavigate('place-list'),
    },
    {
      key: 'recycle',
      label: tr('Recycle Bin', 'रिसायकल बिन', 'ਰੀਸਾਈਕਲ ਬਿਨ'),
      description: 'Restore or permanently delete',
      color: 'bg-[#5A677C] hover:bg-[#475264]',
      icon: <Trash2 className="h-5 w-5" />,
      onClick: () => onNavigate('recycle'),
    },
    {
      key: 'reviews',
      label: tr('Review Center', 'रिव्यू सेंटर', 'ਰੀਵਿਊ ਸੈਂਟਰ'),
      description: 'Submissions and feedback queue',
      color: 'bg-[#734E96] hover:bg-[#5E3F7B]',
      icon: <ClipboardCheck className="h-5 w-5" />,
      onClick: () => onNavigate('reviews'),
    },
    {
      key: 'bus-directory',
      label: tr('Bus Directory', 'बस डायरेक्टरी', 'ਬੱਸ ਡਾਇਰੈਕਟਰੀ'),
      description: 'Manage bus operators',
      color: 'bg-[#167F91] hover:bg-[#126675]',
      icon: <Bus className="h-5 w-5" />,
      onClick: () => onNavigate('bus-directory'),
    },
    {
      key: 'history',
      label: tr('History', 'हिस्ट्री', 'ਇਤਿਹਾਸ'),
      description: 'Published change audit log',
      color: 'bg-[#A6602E] hover:bg-[#894F25]',
      icon: <History className="h-5 w-5" />,
      onClick: () => onNavigate('history'),
    },
    {
      key: 'errors',
      label: tr('Errors', 'त्रुटियाँ', 'ਗਲਤੀਆਂ'),
      description: 'Device sync failures & retries',
      color: 'bg-[#B42318] hover:bg-[#911C13]',
      icon: <AlertTriangle className="h-5 w-5" />,
      onClick: () => onNavigate('errors'),
    },
    {
      key: 'add-route',
      label: tr('Add Route', 'रूट जोड़ें', 'ਰੂਟ ਜੋੜੋ'),
      description: 'Create and preview a route',
      color: 'bg-[#137A55] hover:bg-[#0E6143]',
      icon: <PlusCircle className="h-5 w-5" />,
      onClick: onAddRoute,
    },
    {
      key: 'correction-route',
      label: tr('Correction Route', 'रूट सुधारें', 'ਰੂਟ ਸੋਧੋ'),
      description: 'Select an existing route to edit',
      color: 'bg-[#277B9B] hover:bg-[#1F647E]',
      icon: <Edit3 className="h-5 w-5" />,
      onClick: () => onNavigate('correction-route-list'),
    },
    {
      key: 'add-place',
      label: tr('Add Bus Stop', 'बस स्टॉप जोड़ें', 'ਬੱਸ ਸਟਾਪ ਜੋੜੋ'),
      description: 'Add EN, HI & PA names',
      color: 'bg-[#4B7C4A] hover:bg-[#3C643B]',
      icon: <MapPin className="h-5 w-5" />,
      onClick: onAddPlace,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-xl border border-[#E1E7EF] bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
          <span className="font-semibold text-[#161B22]">Revision {revision}</span>
          <span className="text-[#CBD5E1]" aria-hidden="true">
            ·
          </span>
          <span className="text-[#535E6E] tabular-nums">{routeCount} routes</span>
          <span className="text-[#CBD5E1]" aria-hidden="true">
            ·
          </span>
          <span className="text-[#535E6E] tabular-nums">{placeCount} stops</span>
          {statusLoaded && statusError && (
            <>
              <span className="text-[#CBD5E1]" aria-hidden="true">
                ·
              </span>
              <span className="text-xs font-medium text-[#B42318]">Sync monitor unavailable</span>
            </>
          )}
          {statusLoaded && !statusError && (pendingErrors > 0 || failedDevices > 0) && (
            <button
              type="button"
              onClick={() => onNavigate('errors')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#F1AAA4] bg-[#FFE7E5] px-2.5 py-1 text-xs font-semibold text-[#B42318] transition-colors hover:bg-[#FFD8D5]"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span className="tabular-nums">
                Pending errors: {pendingErrors} · Devices with errors: {failedDevices}
              </span>
            </button>
          )}
        </div>
        <SecondaryButton size="sm" onClick={onReloadFullData} disabled={busySync}>
          <RefreshCw className={`h-3.5 w-3.5 ${busySync ? 'animate-spin' : ''}`} />
          <span>Reload Data</span>
        </SecondaryButton>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {tiles.map((tile) => (
          <button
            key={tile.key}
            type="button"
            onClick={tile.onClick}
            className={`group flex min-h-[96px] flex-col items-start justify-between rounded-2xl p-4 text-left text-white transition-transform duration-150 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#153456] ${tile.color}`}
          >
            <div className="flex w-full items-center justify-between gap-2">
              <span className="text-base font-semibold tracking-tight">{tile.label}</span>
              <span className="opacity-90">{tile.icon}</span>
            </div>
            <span className="mt-2 text-xs text-white/85 tabular-nums">{tile.description}</span>
          </button>
        ))}
      </div>
    </div>
  );
};
