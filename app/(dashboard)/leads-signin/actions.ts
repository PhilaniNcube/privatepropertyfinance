"use server";

import config from "@payload-config";
import { login } from "@payloadcms/next/auth";
import { APIError } from "payload";
import { redirect, RedirectType } from "next/navigation";
import type { FieldErrors } from "react-hook-form";
import {
  loginSchema,
  type LoginActionState,
  type LoginFormValues,
} from "@/lib/leads/login-schema";

function getPublicAuthErrorMessage(error: unknown): string | null {
  if (error instanceof APIError) {
    return error.isPublic && error.message ? error.message : null;
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "isPublic" in error &&
    (error as { isPublic?: unknown }).isPublic === true &&
    "message" in error &&
    typeof (error as { message?: unknown }).message === "string"
  ) {
    const message = (error as { message: string }).message.trim();
    return message.length > 0 ? message : null;
  }

  return null;
}

export async function signInLeadUserAction(
  _previousState: LoginActionState,
  formData: FormData,
): Promise<LoginActionState> {
  const parsed = loginSchema.safeParse({
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  });

  if (!parsed.success) {
    const flattened = parsed.error.flatten().fieldErrors;
    const errors: FieldErrors<LoginFormValues> = {};
    if (flattened.email?.[0]) {
      errors.email = { type: "server", message: flattened.email[0] };
    }
    if (flattened.password?.[0]) {
      errors.password = { type: "server", message: flattened.password[0] };
    }

    return {
      error: "Please check your email and password.",
      errors,
    };
  }

  try {
    const result = await login({
      collection: "users",
      config,
      email: parsed.data.email,
      password: parsed.data.password,
    });

    if (!result.user) {
      return {
        error: "Invalid email or password.",
      };
    }
  } catch (error) {
    const publicMessage = getPublicAuthErrorMessage(error);
    if (publicMessage) {
      return {
        error: publicMessage,
      };
    }

    console.error("Lead dashboard sign-in failed:", error);
    return {
      error: "Could not complete sign-in. Please try again.",
    };
  }

  redirect("/leads", RedirectType.replace);
}
