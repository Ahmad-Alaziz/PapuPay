import { pilotOffer } from "@/content/pricing";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { ContentArea, ContentSkeleton } from "@/components/dashboard/app-shell";
import { Notice, PageHeading } from "@/components/dashboard/form";
import { startBilling } from "@/merchant/actions/billing";
import { billingCopy } from "@/merchant/billing/copy";
import { billingState, canManageBilling, canSubscribe, plans } from "@/merchant/billing/rules";
import { stripeSettings } from "@/merchant/billing/stripe";
import { db } from "@/merchant/db";
import { getDashboardDictionary } from "@/merchant/i18n";
import { intlLocale } from "@/merchant/i18n/config";
import { requireVenue } from "@/merchant/venues";
import { BillingButton, RefreshBilling } from "./controls";

type Props = PageProps<"/dashboard/[org]/[venue]/billing">;

export default function BillingPage(props: Props) {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <Billing {...props} />
    </Suspense>
  );
}

const Billing = async ({ params, searchParams }: Props) => {
  const { org, venue: slug } = await params;
  const { context, venue } = await requireVenue(org, slug);
  if (context.role !== "OWNER") notFound();

  const { locale, t } = await getDashboardDictionary();
  const copy = billingCopy(locale);
  const settings = stripeSettings();
  const row = await db.venueBilling.findUnique({ where: { venueId: venue.id } });
  const { state, date } = billingState(row, slug, new Date());
  const canPay = canManageBilling(context, slug);
  const available = !!settings && canPay;
  const showPlans = slug !== "demo" && (!row || canSubscribe(row, venue.status));
  const { checkout } = await searchParams;
  const pending = checkout === "return" && !!row?.checkoutSessionId;
  const price = (key: keyof typeof plans) =>
    new Intl.NumberFormat(intlLocale[locale], {
      style: "currency",
      currency: pilotOffer.currency,
      maximumFractionDigits: 0,
    }).format(plans[key] / 100);
  const action = startBilling.bind(null, venue.id);
  const interval = row?.interval;

  return (
    <ContentArea>
      <PageHeading eyebrow={venue.name} title={t.nav.billing} />
      <div className="grid gap-5">
        <section className="flex items-center gap-4 rounded-[2rem] bg-secondary p-6 text-leaf">
          <CalendarDays aria-hidden="true" className="size-7 shrink-0" />
          <div>
            <h2 className="font-heading text-xl font-bold">
              {copy.state[state]}{" "}
              {date && (
                <time dateTime={date.toISOString()}>
                  {date.toLocaleDateString(intlLocale[locale], {
                    dateStyle: "long",
                    timeZone: "Europe/Warsaw",
                  })}
                </time>
              )}
            </h2>
            {!showPlans && (interval === "month" || interval === "year") && (
              <p className="mt-1 text-sm">
                {copy[interval]} · {price(interval)} · {copy.net}
              </p>
            )}
          </div>
        </section>
        {slug !== "demo" && (
          <>
            {!canPay && <Notice tone="warning">{copy.readonly}</Notice>}
            {!settings && <Notice tone="warning">{copy.disabled}</Notice>}
            {settings && !settings.live && <Notice tone="warning">{copy.test}</Notice>}
            {checkout === "error" && <Notice tone="error">{copy.error}</Notice>}
            {pending && (
              <>
                <RefreshBilling />
                <Notice tone="warning">{copy.pending}</Notice>
              </>
            )}
          </>
        )}
        {showPlans && (
          <>
            <form action={action} className="grid gap-4 sm:grid-cols-2">
              {(["month", "year"] as const).map((key) => (
                <section
                  key={key}
                  className="flex flex-col justify-between gap-5 rounded-[2rem] border border-border bg-card p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-semibold">{copy[key]}</h2>
                    {key === "year" && (
                      <span className="rounded-full bg-peach px-3 py-1 text-xs font-bold text-leaf">
                        {copy.saving}
                      </span>
                    )}
                  </div>
                  <p className="font-heading text-4xl font-extrabold tracking-tight text-leaf">
                    {price(key)}
                  </p>
                  {canPay && (
                    <BillingButton
                      action={key}
                      label={copy.choose}
                      interval={copy[key]}
                      disabled={!available || venue.status !== "LIVE" || !row || pending}
                    />
                  )}
                </section>
              ))}
            </form>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {copy.net} {copy.invoice}
            </p>
          </>
        )}
        {row?.subscriptionId && canPay && (
          <form action={action} className="grid justify-items-start gap-4">
            <p className="text-sm leading-relaxed text-muted-foreground">{copy.portal}</p>
            <BillingButton action="portal" label={copy.manage} disabled={!available} />
          </form>
        )}
      </div>
    </ContentArea>
  );
};
