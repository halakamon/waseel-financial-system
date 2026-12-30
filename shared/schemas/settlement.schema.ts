import { z } from 'zod';

export const settlementItemSchema = z
  .object({
    transferId: z.string().uuid().optional().or(z.literal('')),
    paymentId: z.string().uuid().optional().or(z.literal('')),
    settledAmount: z.coerce.number().positive('مبلغ التسوية يجب أن يكون أكبر من صفر'),
  })
  .refine(
    (item) => {
      const hasTransfer = Boolean(item.transferId);
      const hasPayment = Boolean(item.paymentId);
      return hasTransfer !== hasPayment;
    },
    { message: 'يجب ربط السطر إما بحوالة واحدة أو بدفعة واحدة فقط' },
  );

export const createSettlementSchema = z
  .object({
    partyId: z.string().uuid('اختر الطرف'),
    currencyId: z.string().uuid('اختر العملة'),
    settledAt: z.string().optional(),
    notes: z.string().trim().max(500).optional().or(z.literal('')),
    submitForApproval: z.boolean().default(false),
    items: z.array(settlementItemSchema).min(1, 'أضف بنداً واحداً على الأقل للتسوية'),
  })
  .superRefine((data, ctx) => {
    const transferIds = new Set<string>();
    const paymentIds = new Set<string>();

    data.items.forEach((item, index) => {
      if (item.transferId) {
        if (transferIds.has(item.transferId)) {
          ctx.addIssue({
            code: 'custom',
            path: ['items', index, 'transferId'],
            message: 'لا يمكن تكرار نفس الحوالة داخل التسوية',
          });
        }
        transferIds.add(item.transferId);
      }
      if (item.paymentId) {
        if (paymentIds.has(item.paymentId)) {
          ctx.addIssue({
            code: 'custom',
            path: ['items', index, 'paymentId'],
            message: 'لا يمكن تكرار نفس الدفعة داخل التسوية',
          });
        }
        paymentIds.add(item.paymentId);
      }
    });
  });

export type CreateSettlementFormValues = z.infer<typeof createSettlementSchema>;