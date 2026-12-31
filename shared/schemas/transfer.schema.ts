import { z } from 'zod';

const requiredNonNegativeAmount = (label: string) =>
  z
    .union([z.string(), z.number()])
    .transform((v) => (typeof v === 'string' ? v.trim() : String(v)))
    .refine((v) => v !== '', { message: `${label} مطلوبة (يمكن إدخال 0)` }) .transform((v) => Number(v)) .refine((v) => Number.isFinite(v) && v >= 0, { message: `${label} يجب أن تكون رقماً صالحاً (0 أو أكبر)`,
    });

export const createTransferSchema = z
  .object({
    senderKind: z.enum(['OFFICE', 'PERSON']).default('OFFICE'),
    receiverKind: z.enum(['OFFICE', 'PERSON']).default('OFFICE'),
    senderPartyId: z.string().uuid('اختر المكتب').optional().or(z.literal('')),
    receiverPartyId: z.string().uuid('اختر المكتب').optional().or(z.literal('')),
    senderPersonPartyId: z.string().uuid().optional().or(z.literal('')),
    receiverPersonPartyId: z.string().uuid().optional().or(z.literal('')),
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
    const validateNewPerson = (
      side: 'sender' | 'receiver',
      name?: string,
      phone?: string,
      nationalId?: string,
    ) => {
      if (!name || name.length < 2) {
        ctx.addIssue({
          code: 'custom',
          path: [side === 'sender' ? 'senderFullName' : 'receiverFullName'],
          message: 'أدخل الاسم الكامل (حرفان على الأقل)',
        });
      }
      if (!phone || phone.length < 5) {
        ctx.addIssue({
          code: 'custom',
          path: [side === 'sender' ? 'senderPhone' : 'receiverPhone'],
          message: 'أدخل رقم الهاتف',
        });
      }
      if (!nationalId || nationalId.length < 4) {
        ctx.addIssue({
          code: 'custom',
          path: [side === 'sender' ? 'senderNationalId' : 'receiverNationalId'],
          message: 'أدخل الرقم الوطني',
        });
      }
    };

    // Sender checks
    if (data.senderKind === 'OFFICE') {
      if (!data.senderPartyId) {
        ctx.addIssue({ code: 'custom', path: ['senderPartyId'], message: 'اختر مكتب الإرسال' });
      }
      const hasAnySenderPerson = Boolean(
        data.senderFullName || data.senderPhone || data.senderNationalId,
      );
      if (!data.senderPersonPartyId && hasAnySenderPerson) {
        validateNewPerson('sender', data.senderFullName, data.senderPhone, data.senderNationalId);
      }
    } else if (!data.senderPersonPartyId) {
      validateNewPerson('sender', data.senderFullName, data.senderPhone, data.senderNationalId);
    }

    // Receiver checks
    if (data.receiverKind === 'OFFICE') {
      if (!data.receiverPartyId) {
        ctx.addIssue({ code: 'custom', path: ['receiverPartyId'], message: 'اختر مكتب الاستلام' });
      }
      if (!data.receiverPersonPartyId) {
        validateNewPerson(
          'receiver',
          data.receiverFullName,
          data.receiverPhone,
          data.receiverNationalId,
        );
      }
    } else if (!data.receiverPersonPartyId) {
      validateNewPerson(
        'receiver',
        data.receiverFullName,
        data.receiverPhone,
        data.receiverNationalId,
      );
    }

    // Distinct offices / parties
    const effSender =
      data.senderKind === 'PERSON'
        ? data.senderPersonPartyId
        : data.senderPersonPartyId || data.senderPartyId;
    const effReceiver =
      data.receiverKind === 'PERSON'
        ? data.receiverPersonPartyId
        : data.receiverPersonPartyId || data.receiverPartyId;

    if (
      data.senderKind === 'OFFICE' &&
      data.receiverKind === 'OFFICE' &&
      data.senderPartyId &&
      data.senderPartyId === data.receiverPartyId
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['receiverPartyId'],
        message: 'مكتب الإرسال ومكتب الاستلام يجب أن يكونا مختلفين',
      });
    }

    if (effSender && effReceiver && effSender === effReceiver) {
      ctx.addIssue({
        code: 'custom',
        path: ['receiverFullName'],
        message: 'ذمة المرسل وذمة المستلم يجب أن تكونا مختلفتين',
      });
    }

    // Same-currency fee bounds
    const senderFeeSameCurr = !data.senderFeeCurrencyId || data.senderFeeCurrencyId === data.currencyId;
    if (
      senderFeeSameCurr &&
      data.senderFeeDirection === 'BY_SYSTEM' &&
      data.senderFeeAmount > data.amount
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['senderFeeAmount'],
        message: 'عمولة المرسل المخصومة لا يمكن أن تتجاوز المبلغ',
      });
    }

    const effReceiverCurr = data.receiverCurrencyId || data.currencyId;
    const isSameCurrencyPayout = effReceiverCurr === data.currencyId;
    const receiverFeeSameCurr =
      !data.receiverFeeCurrencyId || data.receiverFeeCurrencyId === effReceiverCurr;
    if (
      isSameCurrencyPayout &&
      receiverFeeSameCurr &&
      data.receiverFeeDirection === 'FOR_SYSTEM' &&
      data.receiverFeeAmount > data.amount
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['receiverFeeAmount'],
        message: 'عمولة المستلم المخصومة لا يمكن أن تتجاوز المبلغ',
      });
    }
  });

export const reasonSchema = z.object({
  reason: z.string().trim().min(3, 'السبب مطلوب (3 أحرف على الأقل)').max(255),
});

export type CreateTransferFormValues = z.infer<typeof createTransferSchema>;
export type ReasonFormValues = z.infer<typeof reasonSchema>;