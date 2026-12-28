import { pilotOffer } from "@/content/pricing";
import "server-only";
import Stripe from "stripe";
import { appOrigin } from "@/merchant/auth/origin";
import { plans, type Interval } from "./rules";

export const stripeSettings = (env: NodeJS.ProcessEnv = process.env, origin = appOrigin()) => {
  const {
    STRIPE_SECRET_KEY: key,
    STRIPE_WEBHOOK_SECRET: secret,
    STRIPE_PRICE_MONTHLY: month,
    STRIPE_PRICE_ANNUAL: year,
    STRIPE_PORTAL_CONFIGURATION: portal,
  } = env;
  if (
    !key ||
    !/^(?:(?:sk|rk)_(?:live|test)|rkcs_test)_[a-zA-Z0-9]+$/.test(key) ||
    !secret ||
    !/^whsec_[a-zA-Z0-9]+$/.test(secret) ||
    !month ||
    !year ||
    month === year ||
    ![month, year].every((id) => /^price_[a-zA-Z0-9]+$/.test(id)) ||
    !portal ||
    !/^bpc_[a-zA-Z0-9]+$/.test(portal)
  )
    return null;
  const live = key.includes("_live_");
  if (live && (env.VERCEL_ENV !== "production" || !origin.startsWith("https://"))) return null;
  if (!live && env.VERCEL_ENV === "production") return null;
  return { key, secret, price: { month, year }, portal, live, origin };
};

export type Settings = NonNullable<ReturnType<typeof stripeSettings>>;

export const stripeClient = (settings: Settings) =>
  new Stripe(settings.key, {
    timeout: 3500,
    maxNetworkRetries: 0,
  });

export const matchesPlan = (price: Stripe.Price, interval: Interval, settings: Settings) => {
  return (
    price.id === settings.price[interval] &&
    price.livemode === settings.live &&
    price.currency === pilotOffer.currency.toLowerCase() &&
    price.tax_behavior === "exclusive" &&
    price.unit_amount === plans[interval] &&
    price.billing_scheme === "per_unit" &&
    !price.transform_quantity &&
    price.recurring?.interval === interval &&
    price.recurring.interval_count === 1 &&
    price.recurring.usage_type === "licensed"
  );
};
