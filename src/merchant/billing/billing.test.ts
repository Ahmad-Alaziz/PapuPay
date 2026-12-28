import type Stripe from "stripe";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/stripe/webhook/route";
import type { VenueBilling } from "@/generated/prisma/client";
import { checkoutParams } from "./checkout";
import { billingState, canManageBilling, canSubscribe, remainingTrial, trialEnd } from "./rules";
import { matchesPlan, stripeClient, stripeSettings } from "./stripe";
import { eventTarget, subscriptionUpdate } from "./webhook";

const env = {
  NODE_ENV: "test",
  VERCEL_ENV: "preview",
  STRIPE_SECRET_KEY: "sk_test_fixture",
  STRIPE_WEBHOOK_SECRET: "whsec_fixture",
  STRIPE_PRICE_MONTHLY: "price_month",
  STRIPE_PRICE_ANNUAL: "price_year",
  STRIPE_PORTAL_CONFIGURATION: "bpc_test",
} as const;
const origin = "https://example.test";
const settings = stripeSettings(env, origin)!;
const activatedAt = new Date("2026-03-01T10:00:00Z");
const row: VenueBilling = {
  venueId: "test",
  activatedAt,
  updatedAt: activatedAt,
  customerId: "cus_test",
  subscriptionId: null,
  status: null,
  interval: null,
  periodEnd: null,
  cancelAt: null,
  pastDueSince: null,
  checkoutAttempt: "test",
  checkoutSessionId: "cs_test",
};
const price = {
  id: "price_month",
  active: true,
  livemode: false,
  currency: "pln",
  tax_behavior: "exclusive",
  unit_amount: 7900,
  billing_scheme: "per_unit",
  recurring: { interval: "month", interval_count: 1, usage_type: "licensed" },
} as Stripe.Price;
const subscription = {
  id: "sub_test",
  status: "active",
  customer: row.customerId,
  livemode: false,
  metadata: { papupayVenueId: row.venueId, papupayAttempt: row.checkoutAttempt },
  items: { data: [{ price, quantity: 1, current_period_end: 1800000000 }] },
} as unknown as Stripe.Subscription;

describe("PapuPay subscription boundaries", () => {
  it("only lets the venue owner pay, never demo or platform access", () => {
    const owner = { role: "OWNER", viaPlatformAdmin: false };
    expect(canManageBilling(owner, "cafe")).toBe(true);
    expect(canManageBilling(owner, "demo")).toBe(false);
    expect(canManageBilling({ ...owner, viaPlatformAdmin: true }, "cafe")).toBe(false);
    for (const role of ["STAFF", "MANAGER"])
      expect(canManageBilling({ ...owner, role }, "cafe")).toBe(false);
    expect(canSubscribe(row, "DRAFT")).toBe(false);
    expect(canSubscribe(null, "LIVE")).toBe(false);
    for (const status of [
      "active",
      "past_due",
      "paused",
      "unpaid",
      "incomplete",
      "trialing",
      "unknown",
    ]) {
      expect(canSubscribe({ ...row, status, subscriptionId: "sub_test" }, "LIVE")).toBe(false);
    }
    expect(canSubscribe({ ...row, status: "canceled", subscriptionId: "sub_test" }, "LIVE")).toBe(
      true,
    );
  });

  it("rejects incomplete or mixed environment configuration", () => {
    const live = { ...env, STRIPE_SECRET_KEY: "sk_live_fixture" };
    expect(stripeSettings({ ...env, STRIPE_WEBHOOK_SECRET: "" }, origin)).toBeNull();
    expect(
      stripeSettings({ ...env, STRIPE_PRICE_ANNUAL: env.STRIPE_PRICE_MONTHLY }, origin),
    ).toBeNull();
    expect(stripeSettings(live, origin)).toBeNull();
    expect(stripeSettings({ ...live, VERCEL_ENV: "production" }, "http://localhost")).toBeNull();
    expect(stripeSettings({ ...live, VERCEL_ENV: "production" }, origin)?.live).toBe(true);
  });

  it("applies the same deployment restrictions to limited Stripe keys", () => {
    const sandbox = { ...env, STRIPE_SECRET_KEY: "rk_test_fixture" };
    const live = { ...env, STRIPE_SECRET_KEY: "rk_live_fixture" };
    expect(stripeSettings(sandbox, origin)?.live).toBe(false);
    expect(stripeSettings({ ...sandbox, VERCEL_ENV: "production" }, origin)).toBeNull();
    expect(stripeSettings(live, origin)).toBeNull();
    expect(stripeSettings({ ...live, VERCEL_ENV: "production" }, "http://localhost")).toBeNull();
    expect(stripeSettings({ ...live, VERCEL_ENV: "production" }, origin)?.live).toBe(true);
    expect(stripeSettings({ ...env, STRIPE_SECRET_KEY: "pk_test_fixture" }, origin)).toBeNull();
    const temporary = { ...env, STRIPE_SECRET_KEY: "rkcs_test_fixture" };
    expect(stripeSettings(temporary, origin)?.live).toBe(false);
    expect(stripeSettings({ ...temporary, VERCEL_ENV: "production" }, origin)).toBeNull();
    expect(stripeSettings({ ...env, STRIPE_SECRET_KEY: "rkcs_live_fixture" }, origin)).toBeNull();
  });

  it("checks the price, currency, billing period and tax behaviour", () => {
    expect(matchesPlan(price, "month", settings)).toBe(true);
    expect(matchesPlan(price, "year", settings)).toBe(false);
    for (const change of [
      { unit_amount: 79000 },
      { currency: "eur" },
      { tax_behavior: "inclusive" },
      { livemode: true },
      { id: "price_other" },
    ]) {
      expect(matchesPlan({ ...price, ...change } as Stripe.Price, "month", settings)).toBe(false);
    }
  });

  it("charges no earlier than 30 full days from initial activation", () => {
    const end = new Date("2026-03-31T10:00:00Z");
    expect(trialEnd(activatedAt)).toEqual(end);
    expect(remainingTrial(activatedAt, end)).toEqual({});
    expect(remainingTrial(activatedAt, new Date(+end - 1))).toEqual({ trial_period_days: 1 });
    expect(remainingTrial(activatedAt, new Date(+end - 36 * 3600000))).toEqual({
      trial_period_days: 2,
    });
    const params = checkoutParams(
      row,
      "year",
      settings,
      "cus_test",
      row.checkoutAttempt,
      origin,
      activatedAt,
    );
    expect(params).toMatchObject({
      mode: "subscription",
      customer: "cus_test",
      line_items: [{ price: "price_year", quantity: 1 }],
      subscription_data: { trial_end: +end / 1000, metadata: subscription.metadata },
      tax_id_collection: { enabled: true, required: "if_supported" },
      automatic_tax: { enabled: true },
      customer_update: { name: "auto", address: "auto" },
    });
  });

  it("ties a subscription to one venue, customer and outstanding checkout", () => {
    expect(subscriptionUpdate(row, subscription, settings, activatedAt)?.status).toBe("active");
    for (const change of [
      { customerId: "cus_other" },
      { venueId: "other" },
      { checkoutSessionId: null },
      { checkoutAttempt: "new" },
    ]) {
      expect(
        subscriptionUpdate({ ...row, ...change }, subscription, settings, activatedAt),
      ).toBeNull();
    }
    expect(
      subscriptionUpdate(
        { ...row, subscriptionId: "sub_new", checkoutSessionId: null },
        subscription,
        settings,
        activatedAt,
      ),
    ).toBeNull();
  });

  it("does not extend grace on retries and clears it on recovery", () => {
    const later = new Date(+activatedAt + 86400000);
    const failed = { ...subscription, status: "past_due" } as Stripe.Subscription;
    const pastDue = { ...row, ...subscriptionUpdate(row, failed, settings, activatedAt)! };
    expect(subscriptionUpdate(pastDue, failed, settings, later)?.pastDueSince).toEqual(activatedAt);
    expect(billingState(pastDue, "cafe", later).state).toBe("grace");
    expect(billingState(pastDue, "cafe", new Date(+activatedAt + 7 * 86400000)).state).toBe(
      "overdue",
    );
    expect(subscriptionUpdate(pastDue, subscription, settings, later)?.pastDueSince).toBeNull();
    expect(billingState(row, "demo", later).state).toBe("demo");
  });
});

describe("signed Stripe events", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("verifies the raw body, rejects tampering, skips unrelated objects and fails closed", async () => {
    for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
    const payload = JSON.stringify({
      id: "evt_fixture",
      type: "customer.created",
      livemode: false,
      data: { object: {} },
    });
    const header = stripeClient(settings).webhooks.generateTestHeaderString({
      payload,
      secret: settings.secret,
    });
    const request = (body: string) =>
      POST(new Request(origin, { method: "POST", body, headers: { "stripe-signature": header } }));
    expect((await request(payload)).status).toBe(200);
    expect((await request(payload + " ")).status).toBe(400);
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    expect((await request(payload)).status).toBe(503);
  });
  it("extracts expanded and unexpanded invoice references", () => {
    const object = {
      customer: { id: "cus_test" },
      parent: { subscription_details: { subscription: "sub_test" } },
    };
    expect(
      eventTarget({ type: "invoice.payment_failed", data: { object } } as unknown as Stripe.Event),
    ).toEqual({ customer: "cus_test", subscription: "sub_test" });
  });
});
