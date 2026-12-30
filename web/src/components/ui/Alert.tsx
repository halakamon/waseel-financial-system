import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

type AlertTone = 'error' | 'success' | 'info';

const TONE_STYLES: Record<AlertTone, string> = {
  error: 'border-error/40 bg-error-tint text-error',
  success: 'border-success/40 bg-success-tint text-success',
  info: 'border-info/40 bg-info-tint text-info',
};

export function Alert({
  tone = 'error',
  message,
}: {
  tone?: AlertTone;
  message: string;
}) {
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'info' ? Info : AlertCircle;
  return (
    <div className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-[13px] ${TONE_STYLES[tone]}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
      <span>{message}</span>
    </div>
  );
}