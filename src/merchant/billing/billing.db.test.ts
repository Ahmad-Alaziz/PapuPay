import { randomUUID } from "node:crypto";
import type Stripe from "stripe";
import { describe, expect, it, vi } from "vitest";
import { db } from "@/merchant/db";
import { openBilling } from "./checkout";
import { processBillingEvent } from "./webhook";

// Uses only the dedicated, migrated PostgreSQL test database. All Stripe calls are local doubles.
const url = process.env.PAPUPAY_CARDS_TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;

describe.skipIf(!url)("venue billing on PostgreSQL", () => {
  it("starts one trial, serializes checkout and reconciles each signed event only once", async () => {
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
    try {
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
      const create = vi.fn(async () => session);
      const retrieve = vi.fn(async () => sub);
      const stripe = {
        prices: { retrieve: async () => price },
        customers: { create: async () => ({ id: customer }) },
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

      await db.membership.updateMany({ where: { userId: user.id }, data: { role: "MANAGER" } });
      expect(await openBilling(stripe, settings, request)).toBeNull();
      await db.membership.updateMany({ where: { userId: user.id }, data: { role: "OWNER" } });
      const checkout = () => openBilling(stripe, settings, request);
      expect(await Promise.all([checkout(), checkout()])).toEqual([session.url, session.url]);
      expect(create).toHaveBeenCalledTimes(1);

      // The buyer returned before Stripe delivered the webhook. Another click
      // must not open a second payable session.
      session.status = "complete";
      expect(await checkout()).toBeNull();
      expect(create).toHaveBeenCalledTimes(1);

      const event = {
        id: "evt_" + slug,
        type: "customer.subscription.updated",
        livemode: false,
        data: { object: sub },
      } as unknown as Stripe.Event;
      const reconcile = () => processBillingEvent(stripe, settings, event);
      await Promise.all([reconcile(), reconcile()]);
      expect(retrieve).toHaveBeenCalledTimes(1);
      expect(await db.billingEvent.count({ where: { venueId } })).toBe(1);
      expect(await billing()).toMatchObject({
        status: "active",
        subscriptionId: sub.id,
        checkoutSessionId: null,
      });
      expect(await checkout()).toBeNull();
      // A stale event carries an old payload. The current subscription is authoritative.
      const deliver = (suffix: string) =>
        processBillingEvent(stripe, settings, { ...event, id: event.id + suffix });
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
    } finally {
      await db.auditLog.deleteMany({ where: { organizationId: org.id } });
      await db.membership.deleteMany({ where: { organizationId: org.id } });
      await db.venue.deleteMany({ where: { organizationId: org.id } });
      await db.organization.delete({ where: { id: org.id } });
      await db.user.delete({ where: { id: user.id } });
    }
  });
});
