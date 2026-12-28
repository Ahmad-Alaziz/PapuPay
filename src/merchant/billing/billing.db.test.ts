import { randomUUID } from "node:crypto";
import Stripe from "stripe";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { db } from "@/merchant/db";
import { openBilling } from "./checkout";
import { processBillingEvent } from "./webhook";

// Uses only the dedicated, migrated PostgreSQL test database. All Stripe calls are local doubles.
const url = process.env.PAPUPAY_CARDS_TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;

describe.skipIf(!url)("venue billing on PostgreSQL", () => {
  const setup = async () => {
    const slug = "pay-" + randomUUID().slice(0, 8);
    const email = slug + "@example.test";
    const user = await db.user.create({ data: { email } });
    const org = await db.organization.create({
      data: {
        name: slug,
        slug,
        memberships: { create: { userId: user.id, role: "OWNER" } },
      },
    });
    onTestFinished(async () => {
      await db.auditLog.deleteMany({ where: { organizationId: org.id } });
      await db.membership.deleteMany({ where: { organizationId: org.id } });
      await db.venue.deleteMany({ where: { organizationId: org.id } });
      await db.organization.delete({ where: { id: org.id } });
      await db.user.delete({ where: { id: user.id } });
    });
    const venue = await db.venue.create({ data: { organizationId: org.id, name: slug, slug } });
    const venueId = venue.id;
    const billing = () => db.venueBilling.findUnique({ where: { venueId } });
    const live = (status: "LIVE" | "DRAFT") =>
      db.venue.update({ where: { id: venueId }, data: { status } });
    expect(await billing()).toBeNull();
    await live("LIVE");
    const first = await billing();
    expect(first?.activatedAt).toBeInstanceOf(Date);
    await live("DRAFT");
    await live("LIVE");
    expect((await billing())?.activatedAt).toEqual(first?.activatedAt);
    // Payment is due immediately once the venue's original trial has ended.
    await db.venueBilling.update({
      where: { venueId },
      data: { activatedAt: new Date(Date.now() - 31 * 86_400_000) },
    });

    const customer = "cus_" + slug;
    const settings = {
      price: { month: "price_month", year: "price_year" },
      portal: "bpc_test",
      origin: "http://localhost",
      live: false,
      key: "unused",
      secret: "unused",
    };
    const price = {
      id: settings.price.month,
      active: true,
      livemode: false,
      currency: "pln",
      tax_behavior: "exclusive",
      unit_amount: 7900,
      billing_scheme: "per_unit",
      recurring: { interval: "month", interval_count: 1, usage_type: "licensed" },
    };
    const metadata = { papupayVenueId: venueId, papupayAttempt: first!.checkoutAttempt };
    const session = {
      id: "cs_" + slug,
      status: "open",
      customer,
      metadata,
      url: "https://checkout.example.test",
      livemode: false,
      line_items: { data: [{ price }] },
    };
    const sub = {
      id: "sub_" + slug,
      customer,
      metadata,
      livemode: false,
      status: "active",
      items: { data: [{ price, quantity: 1, current_period_end: 1800000000 }] },
    };
    const createCustomer = vi.fn(async () => ({ id: customer }));
    const create = vi.fn(async () => session);
    const retrieve = vi.fn(async () => sub);
    const stripe = {
      prices: {
        retrieve: async (id: string) =>
          id === settings.price.year
            ? {
                ...price,
                id,
                unit_amount: 79000,
                recurring: { ...price.recurring, interval: "year" },
              }
            : price,
      },
      customers: { create: createCustomer },
      checkout: { sessions: { create, retrieve: async () => session } },
      subscriptions: { retrieve },
      billingPortal: {
        sessions: { create: async () => ({ url: "https://portal.example.test" }) },
      },
    } as unknown as Stripe;
    const request = {
      actorId: user.id,
      organizationId: org.id,
      venueId,
      email,
      action: "month",
      path: "/billing",
    } as const;

    return {
      billing,
      live,
      settings,
      stripe,
      request,
      create,
      createCustomer,
      retrieve,
      session,
      sub,
      slug,
    };
  };

  it("uses a fresh Checkout key after a definitive 400 and keeps the customer", async () => {
    const { billing, settings, stripe, request, create, createCustomer, session } = await setup();
    const error = new Stripe.errors.StripeInvalidRequestError({
      type: "invalid_request_error",
      statusCode: 400,
      message: "Missing tax origin",
    });
    create.mockRejectedValueOnce(error);
    await expect(openBilling(stripe, settings, request)).rejects.toBe(error);
    const next = await billing();
    expect(next).toMatchObject({ customerId: session.customer, checkoutSessionId: null });
    expect(next!.checkoutAttempt).not.toBe(session.metadata.papupayAttempt);

    // Reusing the rejected key for a different plan would fail at Stripe.
    const retry = { ...request, action: "year", email: "other@example.test" } as const;
    expect(await openBilling(stripe, settings, retry)).toBe(session.url);
    expect(createCustomer).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        customer: session.customer,
        automatic_tax: { enabled: true },
        line_items: [{ price: settings.price.year, quantity: 1 }],
        metadata: { ...session.metadata, papupayAttempt: next!.checkoutAttempt },
      }),
      { idempotencyKey: "papupay:checkout:" + next!.checkoutAttempt },
    );
  });

  it("preserves the Checkout key across ambiguous failures, even after expiry", async () => {
    const { billing, settings, stripe, request, create, createCustomer, session } = await setup();
    const checkout = () => openBilling(stripe, settings, request);
    expect(await checkout()).toBe(session.url);
    session.status = "expired";
    create.mockRejectedValueOnce(new Stripe.errors.StripeConnectionError());
    await expect(checkout()).rejects.toBeInstanceOf(Stripe.errors.StripeConnectionError);
    const replacement = await billing();
    expect(replacement!.checkoutSessionId).toBeNull();
    expect(replacement!.checkoutAttempt).not.toBe(session.metadata.papupayAttempt);
    const key = "papupay:checkout:" + replacement!.checkoutAttempt;
    expect(create).toHaveBeenLastCalledWith(expect.anything(), { idempotencyKey: key });

    for (const error of [
      new Stripe.errors.StripeInvalidRequestError({
        statusCode: 409,
        type: "invalid_request_error",
      }),
      new Stripe.errors.StripeIdempotencyError({ statusCode: 400, type: "idempotency_error" }),
      new Stripe.errors.StripeInvalidRequestError({
        statusCode: 400,
        type: "invalid_request_error",
        code: "idempotency_key_in_use",
      }),
      new Stripe.errors.StripeInvalidRequestError({
        statusCode: 400,
        type: "invalid_request_error",
        headers: { "stripe-should-retry": "true" },
      }),
      new Stripe.errors.StripeAPIError({ statusCode: 500, type: "api_error" }),
      new Error("No response"),
    ]) {
      create.mockRejectedValueOnce(error);
      await expect(checkout()).rejects.toBe(error);
      expect(create).toHaveBeenLastCalledWith(expect.anything(), { idempotencyKey: key });
      expect((await billing())?.checkoutAttempt).toBe(replacement!.checkoutAttempt);
    }
    expect(createCustomer).toHaveBeenCalledTimes(1);
  });

  it.each(["active", "incomplete"])("resumes a decline and completes as %s", async (status) => {
    const { billing, live, settings, stripe, request, create, retrieve, session, sub, slug } =
      await setup();
    const { actorId: userId, venueId } = request;
    const { metadata } = session;
    await db.membership.updateMany({ where: { userId }, data: { role: "MANAGER" } });
    expect(await openBilling(stripe, settings, request)).toBeNull();
    await db.membership.updateMany({ where: { userId }, data: { role: "OWNER" } });
    const checkout = () => openBilling(stripe, settings, request);
    expect(await Promise.all([checkout(), checkout()])).toEqual([session.url, session.url]);
    expect(create).toHaveBeenCalledTimes(1);

    // A declined first card can leave both an incomplete subscription and
    // an open Checkout. Reopening Billing must resume that exact session.
    const declined = { ...sub, status: "incomplete" };
    retrieve.mockResolvedValueOnce(declined);
    await processBillingEvent(stripe, settings, {
      id: "evt_declined_" + slug,
      type: "customer.subscription.created",
      livemode: false,
      data: { object: declined },
    } as unknown as Stripe.Event);
    expect(await billing()).toMatchObject({
      checkoutSessionId: session.id,
      checkoutAttempt: metadata.papupayAttempt,
      subscriptionId: null,
      status: null,
    });
    expect(await checkout()).toBe(session.url);
    expect(await openBilling(stripe, settings, { ...request, action: "portal" })).toBeNull();
    expect(create).toHaveBeenCalledTimes(1);
    retrieve.mockClear();

    // The buyer returned before Stripe delivered the webhook. Another click
    // must not open a second payable session.
    Object.assign(session, { status: "complete", subscription: sub.id });
    expect(await checkout()).toBeNull();
    expect(create).toHaveBeenCalledTimes(1);

    const event = {
      id: "evt_" + slug,
      type: "customer.subscription.updated",
      livemode: false,
      data: { object: sub },
    } as unknown as Stripe.Event;
    const reconcile = () => processBillingEvent(stripe, settings, event);
    retrieve.mockResolvedValueOnce({ ...sub, status });
    await Promise.all([reconcile(), reconcile()]);
    expect(retrieve).toHaveBeenCalledTimes(1);
    expect(await db.billingEvent.count({ where: { venueId } })).toBe(1);
    expect(await billing()).toMatchObject({
      status,
      subscriptionId: sub.id,
      checkoutSessionId: null,
    });
    expect(await checkout()).toBeNull();
    // A stale event carries an old payload. The current subscription is authoritative.
    const deliver = (suffix: string) =>
      processBillingEvent(stripe, settings, { ...event, id: event.id + suffix });
    if (status === "incomplete") {
      expect(await openBilling(stripe, settings, { ...request, action: "portal" })).toBe(
        "https://portal.example.test",
      );
      await deliver("-initial-paid");
      expect((await billing())?.status).toBe("active");
    }
    retrieve.mockResolvedValueOnce({ ...sub, status: "past_due" });
    await deliver("-failed");
    const failed = await billing();
    expect(failed?.status).toBe("past_due");
    expect(failed?.pastDueSince).toBeInstanceOf(Date);
    expect(await checkout()).toBeNull();
    await deliver("-paid");
    expect(await billing()).toMatchObject({ status: "active", pastDueSince: null });
    await live("DRAFT");
    expect(await openBilling(stripe, settings, { ...request, action: "portal" })).toBe(
      "https://portal.example.test",
    );
  });
});
