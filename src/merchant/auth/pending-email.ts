import "server-only";
import { cookies } from "next/headers";
import { emailSchema } from "@/merchant/validation";

// Remembers which address the sign-in code screen is for, without putting the
// address in the URL (where it would end up in history and logs).

const name = "papupay_sign_in_email";
const options = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/dashboard/login",
} as const;

export const rememberPendingEmail = async (email: string, maxAgeSeconds: number) => {
  (await cookies()).set(name, email, { ...options, maxAge: maxAgeSeconds });
};

export const forgetPendingEmail = async () => {
  (await cookies()).delete({ name, ...options });
};

/** The address a code was just requested for, if any. */
export const pendingSignInEmail = async () => {
  const parsed = emailSchema.safeParse((await cookies()).get(name)?.value);
  return parsed.success ? parsed.data : null;
};
