'use client';

import { useState, type FormEvent } from 'react';
import { PHRASES, reasonSchema, WaseelApiError } from '@shared';
import { Alert } from './Alert';
import { Button } from './Button';
import { Modal } from './Modal';

interface ReasonModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  confirmLabel: string;
  placeholder?: string;
  onConfirm: (reason: string) => Promise<void>;
}

export function ReasonModal({
  open,
  onClose,
  title,
  subtitle,
  confirmLabel,
  placeholder = PHRASES.common.reasonPlaceholder,
  onConfirm,
}: ReasonModalProps) {
  const [reason, setReason] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function handleClose() {
    if (submitting) return;
    setReason('');
    setFieldError(null);
    setApiError(null);
    onClose();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFieldError(null);
    setApiError(null);

    const parsed = reasonSchema.safeParse({ reason });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? PHRASES.common.reason);
      return;
    }

    setSubmitting(true);
    try {
      await onConfirm(parsed.data.reason);
      setReason('');
      onClose();
    } catch (err) {
      setApiError(err instanceof WaseelApiError ? err.message : PHRASES.errors.actionFailed);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={open} onClose={handleClose} title={title} subtitle={subtitle}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {apiError && <Alert tone="error" message={apiError} />}

        <div className="space-y-1.5">
          <label htmlFor="action-reason" className="block text-[13px] font-medium text-text-secondary">
            {PHRASES.common.reason}
          </label>
          <textarea
            id="action-reason"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={placeholder}
            className={`w-full rounded-xl border bg-surface px-3.5 py-2.5 text-[14px] text-text placeholder:text-text-secondary focus:outline-none transition-colors ${
              fieldError ? 'border-error focus:border-error' : 'border-border focus:border-primary'
            }`}
          />
          {fieldError && <p className="text-[12px] text-error">{fieldError}</p>}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-divider pt-4">
          <Button type="button" variant="secondary" onClick={handleClose} disabled={submitting}>
            {PHRASES.common.back}
          </Button>
          <Button type="submit" variant="danger" loading={submitting}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}