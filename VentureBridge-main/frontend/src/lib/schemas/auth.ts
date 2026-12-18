import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(128, "Use at most 128 characters.")
  .refine((v) => /[A-Za-z]/.test(v), "Include at least one letter.")
  .refine((v) => /\d/.test(v), "Include at least one number.");

const email = z.string().trim().toLowerCase().min(1, "Enter your email.").email("Enter a valid email.").max(254);
const fullName = z.string().trim().min(2, "Enter at least 2 characters.").max(80, "Use at most 80 characters.");

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password.").max(128),
});
export type LoginValues = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  full_name: fullName,
  email,
  password: passwordSchema,
  role: z.enum(["entrepreneur", "investor", "mentor"], { required_error: "Choose a role." }),
});
export type RegisterValues = z.infer<typeof registerSchema>;

export const forgotSchema = z.object({ email });
export type ForgotValues = z.infer<typeof forgotSchema>;

export const resetSchema = z
  .object({ new_password: passwordSchema, confirm: z.string().min(1, "Confirm your password.") })
  .refine((v) => v.new_password === v.confirm, { path: ["confirm"], message: "Passwords do not match." });
export type ResetValues = z.infer<typeof resetSchema>;

export const changePasswordSchema = z
  .object({
    current_password: z.string().min(1, "Enter your current password.").max(128),
    new_password: passwordSchema,
    confirm: z.string().min(1, "Confirm your new password."),
  })
  .refine((v) => v.new_password === v.confirm, { path: ["confirm"], message: "Passwords do not match." });
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

export const nameSchema = z.object({ full_name: fullName });
export type NameValues = z.infer<typeof nameSchema>;
