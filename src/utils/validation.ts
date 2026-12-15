import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const signupSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60, 'Name too long'),
  email: z.string().trim().email('Invalid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number')
    .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character'),
  location: z.string().trim().min(2, 'Location is required').max(100, 'Location too long'),
});

export const binIdSchema = z
  .string()
  .trim()
  .min(1, 'Bin ID is required')
  .max(64, 'Bin ID too long')
  .regex(/^[A-Za-z0-9_-]+$/, 'Bin ID contains invalid characters');

export const deliveryInfoSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(100),
  phone: z.string().trim().regex(/^[0-9+\- ]{7,15}$/, 'Invalid phone number'),
  address: z.string().trim().min(5, 'Address is too short').max(200),
  city: z.string().trim().min(2, 'City is required').max(100),
  state: z.string().trim().max(100).default(''),
  pincode: z.string().trim().regex(/^[0-9]{4,10}$/, 'Invalid PIN code'),
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  location: z.string().trim().min(2).max(100).optional(),
  avatar: z.string().max(16).optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
export type DeliveryInfoInput = z.infer<typeof deliveryInfoSchema>;
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
