'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { loginSchema, WaseelApiError } from '@shared';
import { AlertCircle, LockKeyhole } from 'lucide-react';
import { useAuthStore, waseelApi } from '@/lib/platform';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export default function LoginPage() {
  const router = useRouter();
  const accessToken = useAuthStore((s) => s.accessToken);
  const hasHydrated = useAuthStore((s) => s.hasHydrated);
  const setTokens = useAuthStore((s) => s.setTokens);
  const setSession = useAuthStore((s) => s.setSession);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const unsub = useAuthStore.persist.onFinishHydration(() => {
      useAuthStore.getState().setHydrated(true);
    });
    if (useAuthStore.persist.hasHydrated()) {
      queueMicrotask(() => useAuthStore.getState().setHydrated(true));
    }
    return unsub;
  }, []);

  useEffect(() => {
    if (hasHydrated && accessToken) {
      router.replace('/');
    }
  }, [hasHydrated, accessToken, router]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const nextErrors: { email?: string; password?: string } = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'email' || key === 'password') {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const res = await waseelApi.auth.login(parsed.data);
      setTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken });
      const me = await waseelApi.auth.me();
      setSession({
        accessToken: res.accessToken,
        refreshToken: res.refreshToken,
        user: me,
      });
      router.replace('/');
    } catch (err) {
      if (err instanceof WaseelApiError) {
        setFormError(err.message);
      } else {
        setFormError('تعذر تسجيل الدخول، يرجى المحاولة مجدداً');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg p-4">
      <div className="w-full max-w-[420px] rounded-2xl border border-border bg-card p-6">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-primary/40 bg-primary-tint text-[20px] font-semibold text-primary">
            و
          </div>
          <div>
            <h1 className="text-[20px] font-semibold text-text">وصيل</h1>
            <p className="text-[13px] text-text-secondary">تسجيل الدخول إلى النظام المالي</p>
          </div>
        </div>

        {formError && (
          <div className="mb-4 flex items-start gap-2 rounded-xl border border-error/40 bg-error-tint px-3.5 py-2.5 text-[13px] text-error">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Input
            label="البريد الإلكتروني"
            name="email"
            type="email"
            dir="ltr"
            autoComplete="email"
            placeholder="admin@waseel.local"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldErrors.email}
            className="text-left"
          />

          <Input
            label="كلمة المرور"
            name="password"
            type="password"
            dir="ltr"
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
            className="text-left"
          />

          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            icon={<LockKeyhole className="h-4 w-4" strokeWidth={1.75} />}
            className="w-full"
          >
            دخول
          </Button>
        </form>
      </div>
    </div>
  );
}