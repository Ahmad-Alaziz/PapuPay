import "server-only";
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { keyedHash } from "@/merchant/secrets";

/** A random 256-bit token for a link or cookie, and the hash we store instead of it. */
export const newToken = () => {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
};

export const hashToken = (token: string) => {
  return createHash("sha256").update(token).digest("hex");
};

/** Tokens we issue are always 43 base64url characters; reject anything else before touching the database. */
export const isWellFormedToken = (value: unknown): value is string => {
  return typeof value === "string" && /^[\w-]{43}$/.test(value);
};

export const minutes = (count: number) => count * 60 * 1000;
export const days = (count: number) => count * 24 * 60 * 60 * 1000;

/** A six-digit sign-in code, tied to its sign-in link's token so it can't be reused for another. */
export const newSignInCode = (tokenHash: string) => {
  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  return { code, hash: hashSignInCode(tokenHash, code) };
};

export const hashSignInCode = (tokenHash: string, code: string) => {
  return keyedHash("sign-in-code", `${tokenHash}:${code}`);
};

export const sameHash = (a: string, b: string) => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

export const isWellFormedCode = (value: unknown): value is string => {
  return typeof value === "string" && /^\d{6}$/.test(value);
};
