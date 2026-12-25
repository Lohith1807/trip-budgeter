import { z } from 'zod';

export const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().max(120).optional().default(''),
    phone: z.string().trim().max(30).optional().default(''),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
    defaultCurrency: z.enum(['INR']).optional().default('INR'),
    upiHandle: z.string().trim().max(100).optional().default(''),
  })
  .refine((d) => Boolean(d.email?.trim() || d.phone?.trim()), {
    message: 'Provide either a phone number or an email',
    path: ['phone'],
  });

export const loginSchema = z
  .object({
    identifier: z.string().trim().min(1).max(120).optional(),
    email: z.string().trim().min(1).max(120).optional(),
    phone: z.string().trim().min(1).max(30).optional(),
    password: z.string().min(1),
    turnstileToken: z.string().trim().max(2048).optional(),
    'cf-turnstile-response': z.string().trim().max(2048).optional(),
  })
  .refine((d) => Boolean(d.identifier || d.email || d.phone), {
    message: 'Enter your phone number or email',
    path: ['identifier'],
  });

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(30).optional(),
  defaultCurrency: z.enum(['INR']).optional(),
  upiHandle: z.string().trim().max(100).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});
