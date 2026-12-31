import { z } from 'zod';

const requiredNonNegativeAmount = (label: string) =>
  z
    .union([z.string(), z.number()])
    .transform((v) => (typeof v === 'string' ? v.trim() : String(v)))
    .refine((v) => v !== '', { message: `${label} مطلوبة (يمكن إدخال 0)` })
    .transform((v) => Number(v))
    .refine((v) => Number.isFinite(v) && v >= 0, {
      message: `${label} يجب أن تكون رقماً صالحاً (0 أو أكبر)`,
    });

export const createTransferSchema = z
  .object({
    senderKind: z.enum(['OFFICE', 'PERSON']).default('OFFICE'),
    receiverKind: z.enum(['OFFICE', 'PERSON']).default('OFFICE'),
    senderPersonSource: z.enum(['NONE', 'SYSTEM', 'WALK_IN']).default('NONE'),
    receiverPersonSource: z.enum(['SYSTEM', 'WALK_IN']).default('WALK_IN'),
    senderPartyId: z.string().uuid('اختر طرف الإرسال'),
    receiverPartyId: z.string().uuid('اختر طرف الاستلام'),
    senderPersonPartyId: z.string().uuid('اختر الشخص المرسل من النظام').optional().or(z.literal('')),
    receiverPersonPartyId: z.string().uuid('اختر الشخص المستلم من النظام').optional().or(z.literal('')),
    senderFullName: z.string().trim().max(150).optional().or(z.literal('')),
    senderPhone: z.string().trim().max(40).optional().or(z.literal('')),
    senderNationalId: z.string().trim().max(50).optional().or(z.literal('')),
    receiverFullName: z.string().trim().max(150).optional().or(z.literal('')),
    receiverPhone: z.string().trim().max(40).optional().or(z.literal('')),
    receiverNationalId: z.string().trim().max(50).optional().or(z.literal('')),
    currencyId: z.string().uuid('اختر العملة'),
    amount: z.coerce.number().positive('المبلغ يجب أن يكون أكبر من صفر'),
    receiverCurrencyId: z.string().uuid('اختر عملة الاستلام').optional().or(z.literal('')),
    payoutExchangeRate: z
      .union([z.string(), z.number()])
      .optional()
      .transform((v) => {
        if (v === undefined || v === null) return undefined;
        const s = typeof v === 'string' ? v.trim() : String(v);
        if (!s) return undefined;
        return Number(s);
      })
      .refine((v) => v === undefined || (Number.isFinite(v) && v > 0), {
        message: 'سعر الصرف يجب أن يكون أكبر من صفر',
      }),
    senderFeeAmount: requiredNonNegativeAmount('عمولة المرسل'),
    senderFeeCurrencyId: z.string().uuid('اختر عملة عمولة المرسل').optional().or(z.literal('')),
    senderFeeDirection: z.enum(['FOR_SYSTEM', 'BY_SYSTEM']).default('FOR_SYSTEM'),
    receiverFeeAmount: requiredNonNegativeAmount('عمولة المستلم'),
    receiverFeeCurrencyId: z.string().uuid('اختر عملة عمولة المستلم').optional().or(z.literal('')),
    receiverFeeDirection: z.enum(['FOR_SYSTEM', 'BY_SYSTEM']).default('FOR_SYSTEM'),
    recordedAt: z.string().optional(),
    notes: z.string().trim().max(500).optional().or(z.literal('')),
  })
  .superRefine((data, ctx) => {
    if (data.senderPartyId === data.receiverPartyId) {
      ctx.addIssue({
        code: 'custom',
        path: ['receiverPartyId'],
        message: 'طرف الإرسال وطرف الاستلام يجب أن يكونا مختلفين',
      });
    }

    if (data.senderKind === 'OFFICE') {
      if (data.senderPersonSource === 'SYSTEM' && !data.senderPersonPartyId) {
        ctx.addIssue({
          code: 'custom',
          path: ['senderPersonPartyId'],
          message: 'اختر الشخص المرسل من النظام',
        });
      }
      if (data.senderPersonSource === 'WALK_IN') {
        if (!data.senderFullName || data.senderFullName.length < 2) {
          ctx.addIssue({
            code: 'custom',
            path: ['senderFullName'],
            message: 'أدخل الاسم الكامل للمرسل الخارجي',
          });
        }
        if (!data.senderPhone || data.senderPhone.length < 5) {
          ctx.addIssue({
            code: 'custom',
            path: ['senderPhone'],
            message: 'أدخل رقم هاتف المرسل الخارجي',
          });
        }
        if (!data.senderNationalId || data.senderNationalId.length < 4) {
          ctx.addIssue({
            code: 'custom',
            path: ['senderNationalId'],
            message: 'أدخل الرقم الوطني للمرسل الخارجي',
          });
        }
      }
    }

    if (data.receiverKind === 'OFFICE') {
      if (data.receiverPersonSource === 'SYSTEM' && !data.receiverPersonPartyId) {
        ctx.addIssue({
          code: 'custom',
          path: ['receiverPersonPartyId'],
          message: 'اختر الشخص المستلم من النظام',
        });
      }
      if (data.receiverPersonSource === 'WALK_IN') {
        if (!data.receiverFullName || data.receiverFullName.length < 2) {
          ctx.addIssue({
            code: 'custom',
            path: ['receiverFullName'],
            message: 'أدخل الاسم الكامل للمستلم',
          });
        }
        if (!data.receiverPhone || data.receiverPhone.length < 5) {
          ctx.addIssue({
            code: 'custom',
            path: ['receiverPhone'],
            message: 'أدخل رقم هاتف المستلم',
          });
        }
        if (!data.receiverNationalId || data.receiverNationalId.length < 4) {
          ctx.addIssue({
            code: 'custom',
            path: ['receiverNationalId'],
            message: 'أدخل الرقم الوطني للمستلم',
          });
        }
      }
    }

    const effSender =
      data.senderKind === 'PERSON'
        ? data.senderPartyId
        : data.senderPersonSource === 'SYSTEM' && data.senderPersonPartyId
          ? data.senderPersonPartyId
          : data.senderPartyId;
    const effReceiver =
      data.receiverKind === 'PERSON'
        ? data.receiverPartyId
        : data.receiverPersonSource === 'SYSTEM' && data.receiverPersonPartyId
          ? data.receiverPersonPartyId
          : data.receiverPartyId;

    if (effSender && effReceiver && effSender === effReceiver) {
      ctx.addIssue({
        code: 'custom',
        path: ['receiverPersonPartyId'],
        message: 'ذمة المرسل وذمة المستلم يجب أن تكونا مختلفتين',
      });
    }

    const senderFeeSameCurr = !data.senderFeeCurrencyId || data.senderFeeCurrencyId === data.currencyId;
    if (senderFeeSameCurr && data.senderFeeDirection === 'BY_SYSTEM' && data.senderFeeAmount > data.amount) {
      ctx.addIssue({
        code: 'custom',
        path: ['senderFeeAmount'],
        message: 'عمولة المرسل المخصومة بنفس عملة الحوالة لا يمكن أن تتجاوز المبلغ',
      });
    }

    const effReceiverCurr = data.receiverCurrencyId || data.currencyId;
    const isSameCurrencyPayout = effReceiverCurr === data.currencyId;
    const receiverFeeSameCurr = !data.receiverFeeCurrencyId || data.receiverFeeCurrencyId === effReceiverCurr;
    if (isSameCurrencyPayout && receiverFeeSameCurr && data.receiverFeeDirection === 'FOR_SYSTEM' && data.receiverFeeAmount > data.amount) {
      ctx.addIssue({
        code: 'custom',
        path: ['receiverFeeAmount'],
        message: 'عمولة المستلم المخصومة بنفس عملة الحوالة لا يمكن أن تتجاوز المبلغ',
      });
    }
  });

export const reasonSchema = z.object({
  reason: z.string().trim().min(3, 'السبب مطلوب (3 أحرف على الأقل)').max(255),
});

export type CreateTransferFormValues = z.infer<typeof createTransferSchema>;
export type ReasonFormValues = z.infer<typeof reasonSchema>;