"use server";

import { z } from "zod";
import { cardQrPattern, shortCodePattern, normalizeCardCode } from "@/merchant/counter";
import { canEditSettings } from "@/merchant/auth/organization";
import {
  openCardStore,
  type CounterAction,
  type CounterCard,
  type CounterResult,
} from "@/merchant/cards/store";
import { pushWalletUpdates } from "@/merchant/cards/wallet-push";
import { parseAmountMinor } from "@/merchant/loyalty-rules";
import { requireCounterVenueById } from "@/merchant/venues";
import { ApiError } from "@/guest-api/api-error";

// The Counter: staff scan a guest's card (or type its code) and stamp it,
// give a reward or, as owner or manager, undo a mistake. The card store
// enforces the rules the card joined under; these actions check who's asking.

export type CounterError =
  | "forbidden"
  | "invalid"
  | "card_not_found"
  | "nothing_to_stamp"
  | "amount_too_low"
  | "daily_limit_reached"
  | "receipt_required"
  | "receipt_already_used"
  | "reward_unavailable"
  | "event_not_found"
  | "event_already_reversed"
  | "correction_not_possible"
  | "card_changed"
  | "action_conflict"
  | "failed";

type Outcome<T> = ({ ok: true } & T) | { ok: false; error: CounterError };

/** A card's QR value ("pp_…") or the eight-character code printed under it. */
const presentedCode = z
  .string()
  .trim()
  .transform((value) => (value.startsWith("pp_") ? value : normalizeCardCode(value)))
  .pipe(z.union([z.string().regex(cardQrPattern), z.string().regex(shortCodePattern)]));

const actionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("stamp"),
    items: z.number().int().min(1).max(50).optional(),
    amount: z.string().max(20).optional(),
    receipt: z.string().trim().max(80).optional(),
  }),
  z.object({ kind: z.literal("redeem") }),
  z.object({
    kind: z.literal("reverse"),
    eventId: z.uuid(),
    reason: z.string().trim().min(3).max(160),
  }),
]);
export type CounterInput = z.input<typeof actionSchema>;

const failure = (error: unknown): { ok: false; error: CounterError } => {
  if (error instanceof ApiError) return { ok: false, error: error.message as CounterError };
  console.error("Counter action failed", error instanceof Error ? error.message : error);
  return { ok: false, error: "failed" };
};

export const lookupCard = async (
  venueId: string,
  presented: string,
): Promise<Outcome<{ card: CounterCard }>> => {
  const access = await requireCounterVenueById(venueId);
  if (!access) return { ok: false, error: "forbidden" };
  const code = presentedCode.safeParse(presented);
  if (!code.success) return { ok: false, error: "card_not_found" };
  try {
    return { ok: true, card: await openCardStore(access.venue.id).lookup(code.data) };
  } catch (error) {
    return failure(error);
  }
};

export const cardAction = async (
  venueId: string,
  presented: string,
  actionId: string,
  input: CounterInput,
  expectedEventId: string | null,
): Promise<Outcome<CounterResult>> => {
  const access = await requireCounterVenueById(venueId);
  if (!access) return { ok: false, error: "forbidden" };
  const code = presentedCode.safeParse(presented);
  const id = z.uuid().safeParse(actionId);
  const parsed = actionSchema.safeParse(input);
  const revision = z.uuid().nullable().safeParse(expectedEventId);
  if (!code.success || !id.success || !parsed.success || !revision.success)
    return { ok: false, error: "invalid" };
  const { context } = access;
  if (parsed.data.kind === "reverse" && !canEditSettings(context.role))
    return { ok: false, error: "forbidden" };

  let action: CounterAction;
  if (parsed.data.kind === "stamp") {
    const amountMinor = parsed.data.amount ? parseAmountMinor(parsed.data.amount) : undefined;
    if (amountMinor === null) return { ok: false, error: "amount_too_low" };
    action = {
      kind: "stamp",
      items: parsed.data.items,
      amountMinor,
      receipt: parsed.data.receipt || null,
    };
  } else {
    action = parsed.data;
  }

  const store = openCardStore(access.venue.id);
  try {
    const result = await store.act(
      code.data,
      id.data,
      action,
      {
        id: context.user.id,
        role: context.role,
      },
      revision.data,
    );
    pushWalletUpdates(store);
    return { ok: true, ...result };
  } catch (error) {
    return failure(error);
  }
};
