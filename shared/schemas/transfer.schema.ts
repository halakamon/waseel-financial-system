import { z } from 'zod';

export const createTransferSchema = z
  .object({
    senderPartyId: z.string().uuid('اختر مكتب الإرسال'),
    receiverPartyId: z.string().uuid('اختر مكتب الاستلام'),
    senderFullName: z
      .string()
      .trim()
      .min(2, 'أدخل الاسم الكامل للمرسل (حرفان على الأقل)')
      .max(150, 'الاسم طويل جداً (الحد الأقصى 150 حرفاً)'),
    receiverFullName: z
      .string()
      .trim()
      .min(2, 'أدخل الاسم الكامل للمستلم (حرفان على الأقل)')
      .max(150, 'الاسم طويل جداً (الحد الأقصى 150 حرفاً)'),
    currencyId: z.string().uuid('اختر العملة'),
    amount: z.coerce.number().positive('المبلغ يجب أن يكون أكبر من صفر'),
    feeAmount: z.coerce.number().min(0, 'العمولة لا يمكن أن تكون سالبة').default(0),
    recordedAt: z.string().optional(),
    notes: z.string().trim().max(500).optional().or(z.literal('')),
  })
  .refine((data) => data.senderPartyId !== data.receiverPartyId, {
    path: ['receiverPartyId'],
    message: 'مكتب الإرسال ومكتب الاستلام يجب أن يكونا مختلفين',
  });

export const reasonSchema = z.object({
  reason: z.string().trim().min(3, 'السبب مطلوب (3 أحرف على الأقل)').max(255),
});

export type CreateTransferFormValues = z.infer<typeof createTransferSchema>;
export type ReasonFormValues = z.infer<typeof reasonSchema>;