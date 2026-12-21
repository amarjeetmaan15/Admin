import React, { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import {
  DangerButton,
  EmptyState,
  FieldLabel,
  LoadingRows,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  TextArea,
  TextInput,
} from '../components/UiPrimitives';
import { supabaseApi } from '../lib/supabaseApi';
import type { BusOperator } from '../types';

const KNOWN_TYPES = [
  'Ordinary',
  'Seater',
  'Sleeper',
  'AC Bus',
  'Non-AC Bus',
  'Luxury Bus',
  'Volvo Bus',
  'Mini Bus',
];

export const BusDirectoryScreen: React.FC<{
  onBack: () => void;
  onAdd: () => void;
  onEdit: (operator: BusOperator) => void;
  onConfirm: (message: string, onYes: () => void, destructive?: boolean) => void;
  onToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
}> = ({ onBack, onAdd, onEdit, onConfirm, onToast }) => {
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<BusOperator[]>([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRows(await supabaseApi.busOperators());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load bus directory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleActive(op: BusOperator) {
    const active = op.active !== false;
    try {
      await supabaseApi.setBusOperatorActive(op.id, !active);
      onToast(active ? 'Operator hidden.' : 'Operator published.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update operator.', 'error');
    }
  }

  async function deleteOp(op: BusOperator) {
    try {
      await supabaseApi.deleteBusOperator(op.id);
      onToast('Operator deleted.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not delete operator.', 'error');
    }
  }

  return (
    <div>
      <PageHeader
        title="Bus Directory"
        subtitle="Manage published bus operators and add new bus services."
        onBack={onBack}
        actions={
          <>
            <SecondaryButton size="sm" onClick={() => void load()} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </SecondaryButton>
            <PrimaryButton size="sm" onClick={onAdd}>
              <Plus className="h-3.5 w-3.5" />
              <span>Add Bus</span>
            </PrimaryButton>
          </>
        }
      />

      {error ? (
        <div className="rounded-xl border border-[#F2C7C1] bg-[#FFF1EE] p-4 text-sm text-[#B42318]">
          {error}
        </div>
      ) : loading ? (
        <LoadingRows count={4} />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No bus operators found in the directory"
          description="Add your first bus operator listing to make it available for booking."
          action={
            <PrimaryButton size="sm" onClick={onAdd}>
              Add Bus
            </PrimaryButton>
          }
        />
      ) : (
        <div className="space-y-3">
          <p className="text-xs font-semibold text-[#64748B] tabular-nums">
            {rows.length} operator listings
          </p>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {rows.map((op) => {
              const name = op.service_name || op.operator_name || 'Bus service';
              const active = op.active !== false;
              const types =
                Array.isArray(op.bus_types) && op.bus_types.length > 0
                  ? op.bus_types.join(', ')
                  : op.bus_type || '';
              return (
                <div
                  key={op.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#E1E7EF] bg-white p-5"
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-base font-bold text-[#161B22]">{name}</h3>
                      <span
                        className={`text-xs font-semibold whitespace-nowrap ${
                          active ? 'text-[#137A55]' : 'text-[#A6602E]'
                        }`}
                      >
                        {active ? 'Active listing' : 'Hidden listing'}
                      </span>
                    </div>
                    <div className="mt-2 space-y-1 text-xs text-[#475569]">
                      {op.location && <p>Operating location: {op.location}</p>}
                      {types && <p>Bus types: {types}</p>}
                      {op.phone && <p className="tabular-nums">Booking phone: {op.phone}</p>}
                      {op.whatsapp && <p className="tabular-nums">WhatsApp: {op.whatsapp}</p>}
                      {op.details && <p>Extra message: {op.details}</p>}
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <PrimaryButton size="sm" onClick={() => onEdit(op)}>
                      Edit
                    </PrimaryButton>
                    <SecondaryButton size="sm" onClick={() => void toggleActive(op)}>
                      {active ? 'Hide' : 'Publish'}
                    </SecondaryButton>
                    <DangerButton
                      size="sm"
                      onClick={() =>
                        onConfirm(
                          'Delete this bus operator?',
                          () => void deleteOp(op),
                          true,
                        )
                      }
                    >
                      Delete
                    </DangerButton>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export const BusOperatorFormScreen: React.FC<{
  existing: BusOperator | null;
  onBack: () => void;
  onSaved: () => void;
  onToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
}> = ({ existing, onBack, onSaved, onToast }) => {
  const editing = Boolean(existing);
  const savedTypes = Array.isArray(existing?.bus_types) ? existing!.bus_types : [];
  const initialCustom = savedTypes.filter((t) => !KNOWN_TYPES.includes(t) && t !== 'Other');

  const [serviceName, setServiceName] = useState(
    existing?.service_name || existing?.operator_name || '',
  );
  const [location, setLocation] = useState(existing?.location || '');
  const [selectedTypes, setSelectedTypes] = useState<string[]>(() =>
    savedTypes.filter((t) => KNOWN_TYPES.includes(t)),
  );
  const [otherEnabled, setOtherEnabled] = useState(
    savedTypes.includes('Other') || initialCustom.length > 0,
  );
  const [otherText, setOtherText] = useState(initialCustom.join(', '));
  const [phone, setPhone] = useState(existing?.phone || '');
  const [whatsapp, setWhatsapp] = useState(existing?.whatsapp || '');
  const [details, setDetails] = useState(existing?.details || '');
  const [saving, setSaving] = useState(false);

  function toggleType(t: string) {
    setSelectedTypes((prev) =>
      prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t],
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const digits = phone.replace(/\D/g, '');
    if (!serviceName.trim() || !location.trim() || digits.length < 10 || digits.length > 13) {
      onToast('Enter service name, operating location and a valid 10–13 digit phone.', 'error');
      return;
    }
    const finalTypes = [...selectedTypes];
    if (otherEnabled) {
      const custom = otherText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (custom.length === 0) {
        onToast('Enter the custom bus type selected under Other.', 'error');
        return;
      }
      finalTypes.push(...custom);
    }
    if (finalTypes.length === 0) {
      onToast('Select at least one bus type.', 'error');
      return;
    }

    const payload = {
      operator_name: serviceName.trim(),
      service_name: serviceName.trim(),
      bus_types: Array.from(new Set(finalTypes)),
      location: location.trim(),
      phone: phone.trim(),
      whatsapp: whatsapp.trim() || null,
      details: details.trim() || null,
      active: true,
    };

    setSaving(true);
    try {
      if (editing && existing) {
        await supabaseApi.updateBusOperator(existing.id, payload);
        onToast('Operator changes saved.', 'success');
      } else {
        await supabaseApi.createBusOperator(payload);
        onToast('Bus operator added and published.', 'success');
      }
      onSaved();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={editing ? 'Edit Bus Operator' : 'Add Bus'}
        subtitle="Enter the bus service details. Required fields are marked *."
        onBack={onBack}
      />

      <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-[#E0E6ED] bg-white p-6">
        <div>
          <FieldLabel htmlFor="op-name">Bus service / company name *</FieldLabel>
          <TextInput
            id="op-name"
            value={serviceName}
            onChange={(e) => setServiceName(e.target.value)}
            placeholder="Enter service or company name"
            required
          />
        </div>
        <div>
          <FieldLabel htmlFor="op-location">Operating location / service area *</FieldLabel>
          <TextInput
            id="op-location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Enter operating area"
            required
          />
        </div>

        <div>
          <FieldLabel>Bus types *</FieldLabel>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {KNOWN_TYPES.map((type) => (
              <label
                key={type}
                className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#E0E6ED] px-3 py-2 text-xs font-medium text-[#161B22] hover:bg-[#F8FAFC]"
              >
                <input
                  type="checkbox"
                  checked={selectedTypes.includes(type)}
                  onChange={() => toggleType(type)}
                  className="h-4 w-4 accent-[#245B8F]"
                />
                <span>{type}</span>
              </label>
            ))}
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#E0E6ED] px-3 py-2 text-xs font-medium text-[#161B22] hover:bg-[#F8FAFC]">
              <input
                type="checkbox"
                checked={otherEnabled}
                onChange={(e) => setOtherEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#245B8F]"
              />
              <span>Other</span>
            </label>
          </div>
        </div>

        {otherEnabled && (
          <div>
            <FieldLabel htmlFor="op-other">Other bus type (comma separated)</FieldLabel>
            <TextInput
              id="op-other"
              value={otherText}
              onChange={(e) => setOtherText(e.target.value)}
              placeholder="e.g. Double Decker, Electric"
            />
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="op-phone">Booking phone *</FieldLabel>
            <TextInput
              id="op-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="10–13 digit phone number"
              required
            />
          </div>
          <div>
            <FieldLabel htmlFor="op-whatsapp">WhatsApp number (optional)</FieldLabel>
            <TextInput
              id="op-whatsapp"
              type="tel"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="WhatsApp number"
            />
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="op-details">Extra message (optional)</FieldLabel>
          <TextArea
            id="op-details"
            rows={3}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Additional information"
          />
        </div>

        <div className="flex flex-col gap-3 pt-2 sm:flex-row">
          <PrimaryButton type="submit" disabled={saving} className="flex-1">
            {saving ? 'Saving…' : editing ? 'Save Changes' : 'Add Bus'}
          </PrimaryButton>
          <DangerButton type="button" onClick={onBack} disabled={saving}>
            Cancel
          </DangerButton>
        </div>
      </form>
    </div>
  );
};
