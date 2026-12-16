import type { FieldErrors } from "react-hook-form";
import { z } from "zod";

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email address is required.")
    .email("Please enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export type LoginActionState = {
  error: string | null;
  errors?: FieldErrors<LoginFormValues>;
};

export const initialLoginActionState: LoginActionState = {
  error: null,
};
