import { pilotOffer } from "@/content/pricing";
import type { VenueBilling } from "@/generated/prisma/client";

export const plans = { month: pilotOffer.monthly * 100, year: pilotOffer.annual * 100 } as const;
export type Interval = keyof typeof plans;
export type BillingAction = Interval | "portal";
const day = 86_400_000;
export const trialEnd = (activatedAt: Date) => new Date(+activatedAt + pilotOffer.trialDays * day);

// Checkout requires an absolute trial_end at least 48 hours away. Near the end,
// round the remainder up to whole days, so nobody is charged ahead of schedule.
export const remainingTrial = (activatedAt: Date, now: Date) => {
  const end = trialEnd(activatedAt);
  const remaining = +end - +now;
  if (remaining <= 0) return {};
  if (remaining < 2 * day + 60_000) return { trial_period_days: Math.ceil(remaining / day) };
  return { trial_end: Math.ceil(+end / 1000) };
};

export const canManageBilling = (
  actor: { role: string; viaPlatformAdmin: boolean },
  slug: string,
) => actor.role === "OWNER" && !actor.viaPlatformAdmin && slug !== "demo";

export const canSubscribe = (billing: VenueBilling | null, status: string) =>
  status === "LIVE" &&
  !!billing &&
  (billing.subscriptionId
    ? billing.status === "canceled" || billing.status === "incomplete_expired"
    : billing.status === null);

export const billingState = (
  billing: Pick<
    VenueBilling,
    "status" | "activatedAt" | "periodEnd" | "cancelAt" | "pastDueSince"
  > | null,
  slug: string,
  now: Date,
) => {
  if (slug === "demo") return { state: "demo", date: null } as const;
  if (!billing) return { state: "draft", date: null } as const;
  const { status, activatedAt, periodEnd, cancelAt, pastDueSince } = billing;
  if (status === "past_due" && pastDueSince) {
    const end = new Date(+pastDueSince + 7 * day);
    if (end > now) return { state: "grace", date: end } as const;
  }
  if (status === "past_due" || status === "unpaid")
    return { state: "overdue", date: null } as const;
  if (status === "active" || status === "trialing") {
    if (cancelAt) return { state: "ending", date: cancelAt } as const;
    return { state: status, date: periodEnd } as const;
  }
  if (status && status !== "canceled" && status !== "incomplete_expired") {
    return { state: "attention", date: null } as const;
  }
  const end = trialEnd(activatedAt);
  if (end > now) return { state: "trial", date: end } as const;
  return { state: status === "canceled" ? "canceled" : "due", date: null } as const;
};
