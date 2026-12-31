'use client';

import { useState } from 'react';
import { PHRASES, WaseelApiError, type Party } from '@shared';
import { UserPlus, X } from 'lucide-react';
import { useReferenceStore, waseelApi } from '@/lib/platform';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

interface PersonLookupFieldsProps {
  persons: Party[];
  selectedPartyId: string;
  fullName: string;
  phone: string;
  nationalId: string;
  required: boolean;
  autoAddHint?: boolean;
  errors: {
    fullName?: string;
    phone?: string;
    nationalId?: string;
  };
  onChange: (patch: {
    personPartyId?: string;
    fullName?: string;
    phone?: string;
    nationalId?: string;
  }) => void;
}

const T = PHRASES.transfers;

export function PersonLookupFields({
  persons,
  selectedPartyId,
  fullName,
  phone,
  nationalId,
  required,
  autoAddHint = false,
  errors,
  onChange,
}: PersonLookupFieldsProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createErr, setCreateErr] = useState<string | null>(null);

  const query = fullName.trim().toLowerCase();
  const matches = query
    ? persons
        .filter(
          (p) =>
            p.name.toLowerCase().includes(query) ||
            (p.phone ?? '').toLowerCase().includes(query) ||
            (p.nationalId ?? '').toLowerCase().includes(query) ||
            p.code.toLowerCase().includes(query),
        )
        .slice(0, 6)
    : persons.slice(0, 6);

  const selectedPerson = selectedPartyId
    ? persons.find((p) => p.id === selectedPartyId) ?? null
    : null;

  const canQuickAdd =
    !selectedPartyId &&
    fullName.trim().length >= 2 &&
    phone.trim().length >= 5 &&
    nationalId.trim().length >= 4;

  function pickPerson(p: Party) {
    setCreateErr(null);
    setDropdownOpen(false);
    onChange({
      personPartyId: p.id,
      fullName: p.name,
      phone: p.phone ?? '',
      nationalId: p.nationalId ?? '',
    });
  }

  async function handleQuickAdd() {
    if (!canQuickAdd) return;
    setCreating(true);
    setCreateErr(null);
    try {
      const created = await waseelApi.parties.create({
        name: fullName.trim(),
        type: 'INDIVIDUAL',
        phone: phone.trim(),
        nationalId: nationalId.trim(),
      });
      await useReferenceStore.getState().refreshParties();
      onChange({
        personPartyId: created.id,
        fullName: created.name,
        phone: created.phone ?? phone.trim(),
        nationalId: created.nationalId ?? nationalId.trim(),
      });
      setDropdownOpen(false);
    } catch (err) {
      setCreateErr(err instanceof WaseelApiError ? err.message : PHRASES.errors.saveFailed);
    } finally {
      setCreating(false);
    }
  }

  const mark = required ? ' *' : '';

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {/* Name with live autocomplete */}
        <div className="relative space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="block text-[13px] font-medium text-text-secondary">
              {PHRASES.parties.name}
              {mark}
            </label>
            {selectedPerson && (
              <div className="flex items-center gap-1">
                <Badge tone="info">{T.registered}</Badge>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      personPartyId: '',
                      fullName: '',
                      phone: '',
                      nationalId: '',
                    })
                  }
                  aria-label={PHRASES.common.cancel}
                  className="rounded-md p-0.5 text-text-secondary hover:bg-card hover:text-text cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </div>
            )}
          </div>

          <input
            type="text"
            value={fullName}
            placeholder={T.namePlaceholder}
            onFocus={() => setDropdownOpen(true)}
            onBlur={() => setDropdownOpen(false)}
            onChange={(e) => {
              setCreateErr(null);
              setDropdownOpen(true);
              onChange({
                personPartyId: '',
                fullName: e.target.value,
              });
            }}
            className={`w-full rounded-xl border bg-surface px-3.5 py-2.5 text-[15px] text-text placeholder:text-text-secondary focus:outline-none transition-colors ${
              errors.fullName ? 'border-error focus:border-error' : 'border-border focus:border-primary'
            }`}
          />

          {dropdownOpen && !selectedPartyId && (
            <div className="absolute inset-x-0 top-full z-30 mt-1 max-h-52 overflow-y-auto rounded-xl border border-border bg-card shadow-lg">
              {matches.length > 0 ? (
                <ul className="divide-y divide-divider py-1">
                  {matches.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          pickPerson(p);
                        }}
                        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-right text-[13px] transition-colors hover:bg-surface cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-text">{p.name}</div>
                          {(p.phone || p.nationalId) && (
                            <div className="truncate text-[11px] text-text-secondary tabular-nums">
                              {p.phone || '—'}
                              {p.nationalId ? ` • ${p.nationalId}` : ''}
                            </div>
                          )}
                        </div>
                        <span className="shrink-0 text-[11px] text-text-secondary tabular-nums">
                          {p.code}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="px-3 py-2.5 text-[12px] text-text-secondary">
                  {T.noMatchHint}
                </div>
              )}
            </div>
          )}

          {errors.fullName && <p className="text-[12px] text-error">{errors.fullName}</p>}
        </div>

        <Input
          label={`${PHRASES.parties.phone}${mark}`}
          dir="ltr"
          value={phone}
          onChange={(e) => onChange({ phone: e.target.value })}
          error={errors.phone}
          className="text-left"
        />

        <Input
          label={`${PHRASES.parties.nationalId}${mark}`}
          dir="ltr"
          value={nationalId}
          onChange={(e) => onChange({ nationalId: e.target.value })}
          error={errors.nationalId}
          className="text-left"
        />
      </div>

      {/* Inline status / quick-add when entering a new person */}
      {!selectedPartyId && fullName.trim().length >= 2 && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[12px]">
          <span className="text-text-secondary">
            {autoAddHint ? T.willAutoAdd : T.noMatchHint}
          </span>
          {canQuickAdd && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={creating}
              onClick={() => void handleQuickAdd()}
              icon={<UserPlus className="h-3.5 w-3.5" strokeWidth={1.75} />}
            >
              {creating ? T.addingToSystem : T.addToSystem}
            </Button>
          )}
        </div>
      )}

      {createErr && <p className="text-[12px] text-error">{createErr}</p>}
    </div>
  );
}