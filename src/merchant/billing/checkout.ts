import "server-only";
import { randomUUID } from "node:crypto";
import Stripe from "stripe";
import type { Prisma, VenueBilling } from "@/generated/prisma/client";
import { audit } from "@/merchant/audit";
import { db } from "@/merchant/db";
import { canSubscribe, remainingTrial, type BillingAction, type Interval } from "./rules";
import { matchesPlan, type Settings } from "./stripe";

export const lockedBilling = async (tx: Prisma.TransactionClient, venueId: string) => {
  // Serialize checkout, double-clicks and webhook delivery for just this location.
  await tx.$queryRaw`SELECT venue_id FROM venue_billing WHERE venue_id = ${venueId}::uuid FOR UPDATE`;
  return tx.venueBilling.findUniqueOrThrow({
    where: { venueId },
    include: { venue: { select: { slug: true, organizationId: true, status: true } } },
  });
};

export const checkoutParams = (
  billing: VenueBilling,
  interval: Interval,
  settings: Settings,
  customer: string,
  attempt: string,
  returnUrl: string,
  now: Date,
): Stripe.Checkout.SessionCreateParams => {
  const metadata = { papupayVenueId: billing.venueId, papupayAttempt: attempt };
  return {
    mode: "subscription",
    customer,
    client_reference_id: billing.venueId,
    line_items: [{ price: settings.price[interval], quantity: 1 }],
    payment_method_collection: "always",
    automatic_tax: { enabled: true },
    billing_address_collection: "required",
    tax_id_collection: { enabled: true, required: "if_supported" },
    customer_update: { address: "auto", name: "auto" },
    metadata,
    subscription_data: { metadata, ...remainingTrial(billing.activatedAt, now) },
    success_url: returnUrl + "?checkout=return",
    cancel_url: returnUrl,
  };
};

interface Request {
  venueId: string;
  organizationId: string;
  actorId: string;
  email: string;
  action: BillingAction;
  path: string;
}

export const openBilling = async (stripe: Stripe, settings: Settings, request: Request) => {
  const { venueId, organizationId, actorId, email, action, path } = request;
  const returnUrl = settings.origin + path;
  const result = await db.$transaction(
    async (tx) => {
      const row = await lockedBilling(tx, venueId);
      if (row.venue.slug === "demo" || row.venue.organizationId !== organizationId) return null;
      const owner = await tx.membership.findUnique({
        where: { userId_organizationId: { userId: actorId, organizationId } },
      });
      if (owner?.role !== "OWNER" || (owner.venueId && owner.venueId !== venueId)) return null;

      const log = (event: string) =>
        audit(
          {
            action: event,
            actorId,
            organizationId,
            targetType: "venue",
            targetId: venueId,
            metadata: { action },
          },
          tx,
        );
      if (action === "portal") {
        // Keep cancellation and invoices accessible even if a venue is unpublished.
        if (!row.customerId || !row.subscriptionId) return null;
        const portal = await stripe.billingPortal.sessions.create({
          customer: row.customerId,
          configuration: settings.portal,
          return_url: returnUrl,
        });
        await log("billing.portal_opened");
        return portal.url;
      }
      if (!canSubscribe(row, row.venue.status)) return null;
      const price = await stripe.prices.retrieve(settings.price[action]);
      if (!price.active || !matchesPlan(price, action, settings)) return null;

      let attempt = row.checkoutAttempt;
      if (row.checkoutSessionId) {
        const session = await stripe.checkout.sessions.retrieve(row.checkoutSessionId, {
          expand: ["line_items"],
        });
        if (session.customer !== row.customerId || session.metadata?.papupayAttempt !== attempt)
          return null;
        if (session.status === "open") {
          if (session.line_items?.data[0]?.price?.id === price.id) return session.url;
          // Switching plans must never leave two payable links open.
          await stripe.checkout.sessions.expire(session.id);
        } else if (session.status !== "expired") {
          // A completed session might still be waiting for its signed webhook.
          return null;
        }
        attempt = randomUUID();
      }
      const customer =
        row.customerId ??
        (
          await stripe.customers.create(
            {
              email,
              metadata: { papupayVenueId: venueId },
            },
            { idempotencyKey: "papupay:customer:" + venueId },
          )
        ).id;
      let session: Stripe.Checkout.Session;
      try {
        session = await stripe.checkout.sessions.create(
          checkoutParams(row, action, settings, customer, attempt, returnUrl, new Date()),
          { idempotencyKey: "papupay:checkout:" + attempt },
        );
        if (!session.url || session.status !== "open" || session.livemode !== settings.live) {
          throw new Error("Checkout unavailable");
        }
      } catch (error) {
        // Stripe can cache an invalid request (e.g. missing tax origin). Only
        // retire the key if we know that no session could have been created.
        const rejected =
          error instanceof Stripe.errors.StripeInvalidRequestError &&
          error.statusCode === 400 &&
          error.rawType === "invalid_request_error" &&
          error.code !== "idempotency_key_in_use" &&
          error.headers?.["stripe-should-retry"] !== "true";
        await tx.venueBilling.update({
          where: { venueId },
          data: {
            customerId: customer,
            checkoutAttempt: rejected ? randomUUID() : attempt,
            checkoutSessionId: null,
          },
        });
        return { error };
      }
      await tx.venueBilling.update({
        where: { venueId },
        data: { customerId: customer, checkoutAttempt: attempt, checkoutSessionId: session.id },
      });
      await log("billing.checkout_created");
      return session.url;
    },
    { timeout: 20_000 },
  );
  // Commit the customer and retry key before propagating the Stripe failure.
  if (result !== null && typeof result === "object") throw result.error;
  return result;
};
