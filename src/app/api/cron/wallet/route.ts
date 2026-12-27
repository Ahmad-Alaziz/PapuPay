import { timingSafeEqual } from "node:crypto";
import { retryWalletUpdates } from "@/merchant/cards/wallet-push";

export const maxDuration = 60;

export const GET = async (request: Request) => {
  const key = process.env.CRON_SECRET;
  const auth = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${key}`);
  if (!key || auth.length !== expected.length || !timingSafeEqual(auth, expected))
    return new Response(null, { status: 401 });
  const result = await retryWalletUpdates();
  return Response.json(result, {
    status: result.disabled ? 503 : 200,
    headers: { "Cache-Control": "no-store" },
  });
};
