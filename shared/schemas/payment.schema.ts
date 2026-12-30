import { z } from 'zod';
import { sumDecimals, toDecimal } from '../utils/money';

export const paymentAllocationSchema = z.object({
  transferId: z.string().uuid('اختر الحوالة'),
  allocatedAmount: z.coerce.number().positive('مبلغ التوزيع يجب أن يكون أكبر من صفر'),
});

export const createPaymentSchema = z
  .object({
    partyId: z.string().uuid('اختر الطرف'),
    currencyId: z.string().uuid('اختر العملة'),
    direction: z.enum(['RECEIPT', 'PAYOUT']),
    method: z.string().trim().min(1, 'اختر طريقة الدفع').default('CASH'),
    amount: z.coerce.number().positive('المبلغ يجب أن يكون أكبر من صفر'),
    paidAt: z.string().optional(),
    notes: z.string().trim().max(500).optional().or(z.literal('')),
    allocations: z.array(paymentAllocationSchema).default([]),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    data.allocations.forEach((item, index) => {
      if (seen.has(item.transferId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['allocations', index, 'transferId'],
          message: 'لا يمكن تكرار نفس الحوالة في التوزيع',
        });
      }
      seen.add(item.transferId);
    });

    const totalAllocated = sumDecimals(data.allocations.map((a) => a.allocatedAmount));
    if (totalAllocated.gt(toDecimal(data.amount))) {
      ctx.addIssue({
        code: 'custom',
        path: ['allocations'],
        message: 'مجموع المبالغ الموزعة يتجاوز قيمة السند',
      });
    }
  });

export type CreatePaymentFormValues = z.infer<typeof createPaymentSchema>;