import { z } from 'zod';

export const createCurrencySchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, 'رمز العملة يجب أن يتكون من 3 أحرف لاتينية'),
  name: z.string().trim().min(2, 'اسم العملة مطلوب').max(80),
  symbol: z.string().trim().min(1, 'الرمز المختصر مطلوب').max(12),
  decimalPlaces: z.coerce.number().int().min(0).max(4).default(2),
});

export const manualRateSchema = z.object({
  quoteCurrencyId: z.string().uuid('اختر العملة'),
  rate: z.coerce.number().positive('سعر الصرف يجب أن يكون أكبر من صفر'),
});

export type CreateCurrencyFormValues = z.infer<typeof createCurrencySchema>;
export type ManualRateFormValues = z.infer<typeof manualRateSchema>;