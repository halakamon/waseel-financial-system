import { z } from 'zod';

export const createUserSchema = z.object({
  fullName: z.string().trim().min(2, 'الاسم الكامل مطلوب').max(120),
  email: z.string().trim().email('البريد الإلكتروني غير صالح'),
  phone: z.string().trim().max(40).optional().or(z.literal('')),
  password: z.string().min(8, 'كلمة المرور يجب أن تكون 8 أحرف على الأقل'),
  roleId: z.string().uuid('اختر الدور الوظيفي'),
});

export const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(40).optional().or(z.literal('')),
  roleId: z.string().uuid().optional(),
  isActive: z.boolean().optional(),
});

export type CreateUserFormValues = z.infer<typeof createUserSchema>;
export type UpdateUserFormValues = z.infer<typeof updateUserSchema>;