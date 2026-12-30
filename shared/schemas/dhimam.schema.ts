import { z } from 'zod';

export const createAccountEntrySchema = z
  .object({
    entryType: z.enum(['OPENING_BALANCE', 'DIRECT_OBLIGATION', 'DHIMMA_TRANSFER']),
    partyId: z.string().uuid('اختر الطرف'),
    counterpartyId: z.string().uuid('اختر الطرف المستفيد').optional().or(z.literal('')),
    direction: z.enum(['RECEIVABLE', 'PAYABLE']).default('RECEIVABLE'),
    currencyId: z.string().uuid('اختر العملة'),
    amount: z.coerce.number().positive('المبلغ يجب أن يكون أكبر من صفر'),
    dueDate: z.string().optional().or(z.literal('')),
    notes: z.string().trim().max(500).optional().or(z.literal('')),
  })
  .refine(
    (d) => d.entryType !== 'DHIMMA_TRANSFER' || Boolean(d.counterpartyId),
    { path: ['counterpartyId'], message: 'اختر الطرف المستفيد للتحويل' },
  )
  .refine(
    (d) => d.entryType !== 'DHIMMA_TRANSFER' || d.partyId !== d.counterpartyId,
    { path: ['counterpartyId'], message: 'الطرف المحوِّل والطرف المستفيد يجب أن يكونا مختلفين' },
  );

export const depositCustodySchema = z.object({
  personPartyId: z.string().uuid('اختر حساب الشخص لإيداع الأمانة في ذمته'),
  amount: z.coerce.number().positive('المبلغ يجب أن يكون أكبر من صفر'),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
});

export type CreateAccountEntryFormValues = z.infer<typeof createAccountEntrySchema>;
export type DepositCustodyFormValues = z.infer<typeof depositCustodySchema>;