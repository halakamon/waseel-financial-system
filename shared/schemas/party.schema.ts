import { z } from 'zod';

export const partySchema = z.object({
  name: z.string().trim().min(2, 'الاسم مطلوب (حرفين على الأقل)').max(120),
  type: z.string().trim().min(1, 'نوع الطرف مطلوب'),
  phone: z.string().trim().max(40).optional().or(z.literal('')),
  nationalId: z.string().trim().max(50).optional().or(z.literal('')),
  address: z.string().trim().max(255).optional().or(z.literal('')),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
  isActive: z.boolean().optional(),
});

export type PartyFormValues = z.infer<typeof partySchema>;