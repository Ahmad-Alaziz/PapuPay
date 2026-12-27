"use server";

import { redirect } from "next/navigation";
import { openBilling } from "@/merchant/billing/checkout";
import { canManageBilling } from "@/merchant/billing/rules";
import { stripeClient, stripeSettings } from "@/merchant/billing/stripe";
import { paths } from "@/merchant/paths";
import { requireVenueById } from "@/merchant/venues";

export const startBilling = async (venueId: string, data: FormData) => {
  const access = await requireVenueById(venueId);
  if (!access || !canManageBilling(access.context, access.venue.slug)) redirect(paths.home());
  const {
    context: { user, organization },
    venue,
  } = access;
  const path = paths.venue(organization.slug, venue.slug, "billing");
  const action = data.get("action");
  const settings = stripeSettings();
  if (!settings || (action !== "month" && action !== "year" && action !== "portal")) {
    redirect(path + "?checkout=error");
  }

  let url: string | null = null;
  try {
    url = await openBilling(stripeClient(settings), settings, {
      venueId: venue.id,
      organizationId: organization.id,
      actorId: user.id,
      email: user.email,
      action,
      path,
    });
  } catch {
    // Stripe failures can include customer details. Keep them out of logs and URLs.
    console.error("Could not start billing for venue", venue.id);
  }
  redirect(url ?? path + "?checkout=error");
};
