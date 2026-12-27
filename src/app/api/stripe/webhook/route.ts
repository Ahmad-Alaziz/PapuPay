import { stripeClient, stripeSettings } from "@/merchant/billing/stripe";
import { processBillingEvent } from "@/merchant/billing/webhook";

export const POST = async (request: Request) => {
  const settings = stripeSettings();
  if (!settings) return new Response(null, { status: 503 });
  const signature = request.headers.get("stripe-signature");
  if (!signature) return new Response(null, { status: 400 });

  const stripe = stripeClient(settings);
  let event;
  try {
    event = stripe.webhooks.constructEvent(await request.text(), signature, settings.secret);
  } catch {
    return new Response(null, { status: 400 });
  }
  try {
    await processBillingEvent(stripe, settings, event);
    return new Response(null, { status: 200 });
  } catch {
    // Stripe retries on non-2xx. Never persist or log the raw event.
    console.error("Could not reconcile Stripe event", event.id);
    return new Response(null, { status: 500 });
  }
};
