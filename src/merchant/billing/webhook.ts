import "server-only";
import { randomUUID } from "node:crypto";
import type Stripe from "stripe";
import type { VenueBilling } from "@/generated/prisma/client";
import { db } from "@/merchant/db";
import { lockedBilling } from "./checkout";
import { matchesPlan, type Settings } from "./stripe";

const stripeId = (value: string | { id: string } | null | undefined) =>
  typeof value === "string" ? value : value?.id;

export const eventTarget = (event: Stripe.Event) => {
  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed":
      return { customer: stripeId(event.data.object.customer), subscription: event.data.object.id };
    case "checkout.session.completed":
      return {
        customer: stripeId(event.data.object.customer),
        subscription: stripeId(event.data.object.subscription),
      };
    case "invoice.paid":
    case "invoice.payment_failed":
      return {
        customer: stripeId(event.data.object.customer),
        subscription: stripeId(event.data.object.parent?.subscription_details?.subscription),
      };
    default:
      return null;
  }
};

export const subscriptionUpdate = (
  row: VenueBilling,
  subscription: Stripe.Subscription,
  settings: Settings,
  now: Date,
) => {
  if (
    !row.customerId ||
    stripeId(subscription.customer) !== row.customerId ||
    subscription.livemode !== settings.live ||
    subscription.metadata.papupayVenueId !== row.venueId
  )
    return null;

  // A canceled subscription can still send events after the venue resubscribes.
  // Only a subscription for a currently pending checkout can replace the binding.
  const replacing = subscription.id !== row.subscriptionId;
  if (
    replacing &&
    (!row.checkoutSessionId || subscription.metadata.papupayAttempt !== row.checkoutAttempt)
  )
    return null;

  const item = subscription.items.data[0];
  const interval = item?.price.recurring?.interval;
  if (
    subscription.items.has_more ||
    subscription.items.data.length !== 1 ||
    item.quantity !== 1 ||
    (interval !== "month" && interval !== "year") ||
    !matchesPlan(item.price, interval === "month" ? "month" : "year", settings)
  )
    throw new Error("Unrecognized subscription plan");
  const periodEnd = new Date(item.current_period_end * 1000);
  return {
    subscriptionId: subscription.id,
    status: subscription.status,
    interval,
    periodEnd,
    cancelAt: subscription.cancel_at
      ? new Date(subscription.cancel_at * 1000)
      : subscription.cancel_at_period_end
        ? periodEnd
        : null,
    pastDueSince: subscription.status === "past_due" ? (row.pastDueSince ?? now) : null,
    ...(replacing ? { checkoutSessionId: null, checkoutAttempt: randomUUID() } : {}),
  };
};

export const processBillingEvent = async (
  stripe: Stripe,
  settings: Settings,
  event: Stripe.Event,
) => {
  if (event.account || event.livemode !== settings.live) return;
  const target = eventTarget(event);
  if (!target?.customer || !target.subscription) return;
  const { customer, subscription } = target;
  // Never look up a venue by caller-controlled metadata. Other products on this
  // account have no local Stripe customer binding.
  const binding = await db.venueBilling.findUnique({
    where: { customerId: customer },
    select: { venueId: true },
  });
  if (!binding) return;
  const { venueId } = binding;
  await db.$transaction(
    async (tx) => {
      const row = await lockedBilling(tx, venueId);
      if (row.venue.slug === "demo" || row.customerId !== customer) return;
      if (await tx.billingEvent.findUnique({ where: { id: event.id } })) return;
      // Deliveries can arrive out of order. Always read the current Stripe state
      // while holding the same per-venue lock as checkout.
      const current = await stripe.subscriptions.retrieve(subscription);
      const data = subscriptionUpdate(row, current, settings, new Date());
      if (!data) return;
      // A declined first payment can leave Checkout open for a retry. Keep
      // its link and attempt until the session actually finishes. An expired
      // link is replaced under this same lock by openBilling.
      if (
        row.checkoutSessionId &&
        current.id !== row.subscriptionId &&
        (current.status === "incomplete" || current.status === "incomplete_expired")
      ) {
        const session = await stripe.checkout.sessions.retrieve(row.checkoutSessionId);
        if (session.status !== "complete" || stripeId(session.subscription) !== current.id) return;
      }
      await tx.venueBilling.update({ where: { venueId }, data });
      await tx.billingEvent.create({ data: { id: event.id, venueId } });
    },
    { timeout: 10_000 },
  );
};
