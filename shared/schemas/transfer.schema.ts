import { z } from 'zod';

export const createTransferSchema = z
  .object({
    senderPartyId: z.string().uuid('اختر مكتب الإرسال'),
    receiverPartyId: z.string().uuid('اختر مكتب الاستلام'),
    senderPersonPartyId: z.string().uuid('اختر حساب الشخص المرسل').optional().or(z.literal('')),
    receiverPersonPartyId: z.string().uuid('اختر حساب الشخص المستلم').optional().or(z.literal('')),
    senderSettlementMode: z.enum(['CASH', 'ACCOUNT']).default('CASH'),
    receiverSettlementMode: z.enum(['CASH', 'ACCOUNT']).default('CASH'),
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
    currencyId: z.string().uuid('اختر عملة الحوالة'),
    amount: z.coerce.number().positive('المبلغ يجب أن يكون أكبر من صفر'),
    feeAmount: z.coerce.number().min(0, 'العمولة لا يمكن أن تكون سالبة').default(0),
    feeCurrencyId: z.string().uuid('اختر عملة العمولة').optional().or(z.literal('')),
    feeDirection: z.enum(['FOR_SYSTEM', 'BY_SYSTEM']).default('FOR_SYSTEM'),
    feePartySide: z.enum(['SENDER', 'RECEIVER']).default('SENDER'),
    recordedAt: z.string().optional(),
    notes: z.string().trim().max(500).optional().or(z.literal('')),
  })
  .refine((data) => data.senderPartyId !== data.receiverPartyId, {
    path: ['receiverPartyId'],
    message: 'مكتب الإرسال ومكتب الاستلام يجب أن يكونا مختلفين',
  })
  .refine(
    (data) => data.senderSettlementMode !== 'ACCOUNT' || Boolean(data.senderPersonPartyId),
    {
      path: ['senderPersonPartyId'],
      message: 'اختر الشخص صاحب الذمة عند الخصم من الذمة',
    },
  )
  .refine(
    (data) => data.receiverSettlementMode !== 'ACCOUNT' || Boolean(data.receiverPersonPartyId),
    {
      path: ['receiverPersonPartyId'],
      message: 'اختر الشخص صاحب الذمة عند الإيداع المباشر في الذمة',
    },
  )
  .refine(
    (data) =>
      !(
        data.senderSettlementMode === 'ACCOUNT' &&
        data.receiverSettlementMode === 'ACCOUNT' &&
        data.senderPersonPartyId &&
        data.senderPersonPartyId === data.receiverPersonPartyId
      ),
    {
      path: ['receiverPersonPartyId'],
      message: 'ذمة المرسل وذمة المستلم يجب أن تكونا مختلفتين',
    },
  )
  .refine(
    (data) => {
      const sameCurrency = !data.feeCurrencyId || data.feeCurrencyId === data.currencyId;
      const isDeducted =
        (data.feeDirection === 'FOR_SYSTEM' && data.feePartySide === 'RECEIVER') ||
        (data.feeDirection === 'BY_SYSTEM' && data.feePartySide === 'SENDER');
      if (sameCurrency && isDeducted && data.feeAmount > data.amount) {
        return false;
      }
      return true;
    },
    {
      path: ['feeAmount'],
      message: 'العمولة المخصومة بنفس عملة الحوالة لا يمكن أن تتجاوز قيمة المبلغ',
    },
  );

export const reasonSchema = z.object({
  reason: z.string().trim().min(3, 'السبب مطلوب (3 أحرف على الأقل)').max(255),
});

export type CreateTransferFormValues = z.infer<typeof createTransferSchema>;
export type ReasonFormValues = z.infer<typeof reasonSchema>;