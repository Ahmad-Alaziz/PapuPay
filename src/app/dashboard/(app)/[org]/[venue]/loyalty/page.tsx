import { Suspense } from "react";
import Link from "next/link";
import { ContentSkeleton } from "@/components/dashboard/app-shell";
import { Field, Notice, Panel, pickMessage } from "@/components/dashboard/form";
import { GuestCardPreview, WizardProgress, describeRuleItems, formatMoney } from "@/components/dashboard/loyalty-views";
import { VenueSettingsPage } from "@/components/dashboard/venue-settings-page";
import { Button } from "@/components/ui/button";
import type { DashboardLocale as Locale } from "@/merchant/i18n/config";
import { saveLoyaltyStep } from "@/merchant/actions/loyalty";
import type { DashboardDictionary } from "@/merchant/i18n";
import { getDashboardDictionary } from "@/merchant/i18n";
import { getLoyalty, wizardSteps, type LoyaltyDraft, type WizardStep } from "@/merchant/loyalty";
import { defaultRules, earnMethods, limits, type ProgramLanguage } from "@/merchant/loyalty-rules";
import { paths } from "@/merchant/paths";
import { getVenueDraft, requireVenue } from "@/merchant/venues";

export default function LoyaltyPage(props: PageProps<"/dashboard/[org]/[venue]/loyalty">) {
  return (
    <Suspense fallback={<ContentSkeleton wide />}>
      <Loyalty {...props} />
    </Suspense>
  );
}

type StepProps = {
  venue: { id: string; slug: string; name: string };
  /** This venue's loyalty page address. */
  base: string;
  loyalty: LoyaltyDraft | null;
  t: DashboardDictionary;
  locale: Locale;
};

async function Loyalty({ params, searchParams }: PageProps<"/dashboard/[org]/[venue]/loyalty">) {
  const { org, venue: venueSlug } = await params;
  const { context, venue } = await requireVenue(org, venueSlug);
  const [{ locale, t }, query, draft, loyalty] = await Promise.all([
    getDashboardDictionary(),
    searchParams,
    getVenueDraft(venue.id),
    getLoyalty(venue.id),
  ]);
  const requested = typeof query.step === "string" ? (query.step as WizardStep) : undefined;
  const step: WizardStep =
    requested && wizardSteps.includes(requested) && (loyalty || requested === "reward")
      ? requested
      : loyalty?.completed.has("expiry")
        ? "review"
        : "reward";
  const base = paths.venue(context.organization.slug, venue.slug, "loyalty");
  const props: StepProps = { venue, base, loyalty, t, locale };

  return (
    <VenueSettingsPage
      locale={locale}
      t={t}
      context={context}
      venue={venue}
      section="loyalty"
      title={t.loyalty.title}
      body={t.loyalty.body}
      notice={pickMessage(t.venue.notices, query.notice)}
      error={pickMessage(t.loyalty.errors, query.error)}
      draft={draft}
    >
      <WizardProgress current={step} completed={loyalty?.completed ?? new Set()} base={base} t={t.loyalty} />
      {step === "reward" ? <RewardStep {...props} /> : null}
      {step === "earning" && loyalty ? <EarningStep {...props} loyalty={loyalty} /> : null}
      {step === "limits" && loyalty ? <LimitsStep {...props} loyalty={loyalty} /> : null}
      {step === "expiry" && loyalty ? <ExpiryStep {...props} loyalty={loyalty} /> : null}
      {step === "review" && loyalty ? (
        <ReviewStep {...props} loyalty={loyalty} theme={draft.themePreset} />
      ) : null}
    </VenueSettingsPage>
  );
}

function StepForm({
  venueId,
  step,
  base,
  t,
  children,
  submit,
}: {
  venueId: string;
  step: WizardStep;
  base: string;
  t: DashboardDictionary["loyalty"];
  children: React.ReactNode;
  submit?: string;
}) {
  const previous = wizardSteps[wizardSteps.indexOf(step) - 1];
  return (
    <form action={saveLoyaltyStep} className="grid gap-6">
      <input type="hidden" name="venueId" value={venueId} />
      <input type="hidden" name="step" value={step} />
      {children}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" size="lg">
          {submit ?? t.next}
        </Button>
        {previous ? (
          <Link
            href={`${base}?step=${previous}`}
            className="text-sm font-semibold underline-offset-4 hover:underline"
          >
            {t.back}
          </Link>
        ) : null}
      </div>
    </form>
  );
}

function LanguageFields({ language, loyalty, t }: { language: ProgramLanguage; loyalty: LoyaltyDraft | null; t: DashboardDictionary["loyalty"] }) {
  const text = loyalty?.copy[language];
  const required = language === "pl";
  return (
    <fieldset className="grid gap-4 rounded-2xl bg-muted/50 p-5">
      <legend className="sr-only">{t.languages[language]}</legend>
      <p aria-hidden="true" className="text-sm font-bold">
        {t.languages[language]}
      </p>
      <Field
        id={`${language}-name`}
        name={`${language}.name`}
        lang={language}
        label={t.reward.nameLabel}
        placeholder={required ? t.reward.namePlaceholder : undefined}
        defaultValue={text?.name}
        required={required}
        maxLength={limits.name.max}
      />
      <Field
        id={`${language}-reward`}
        name={`${language}.reward`}
        lang={language}
        label={t.reward.rewardLabel}
        placeholder={required ? t.reward.rewardPlaceholder : undefined}
        defaultValue={text?.reward}
        required={required}
        maxLength={limits.reward.max}
      />
      <Field
        id={`${language}-description`}
        name={`${language}.description`}
        lang={language}
        label={t.reward.descriptionLabel}
        placeholder={required ? t.reward.descriptionPlaceholder : undefined}
        defaultValue={text?.description}
        maxLength={limits.description.max}
      />
    </fieldset>
  );
}

function RewardStep({ venue, base, loyalty, t }: StepProps) {
  const copy = t.loyalty.reward;
  return (
    <StepForm venueId={venue.id} step="reward" base={base} t={t.loyalty}>
      <Panel id="reward-title" title={copy.title} description={copy.body}>
        <div className="grid gap-5">
          <Field
            id="stamps-required"
            name="stampsRequired"
            type="number"
            inputMode="numeric"
            label={copy.stampsLabel}
            hint={copy.stampsHint}
            defaultValue={loyalty?.rules.stampsRequired ?? defaultRules.stampsRequired}
            min={limits.stamps.min}
            max={limits.stamps.max}
            required
            className="max-w-xs"
          />
          <p className="text-sm leading-relaxed text-muted-foreground">{copy.languageNote}</p>
          <div className="grid gap-4 lg:grid-cols-2">
            <LanguageFields language="pl" loyalty={loyalty} t={t.loyalty} />
            <LanguageFields language="en" loyalty={loyalty} t={t.loyalty} />
          </div>
          <details className="group" open={Boolean(loyalty?.copy.ru || loyalty?.copy.uk)}>
            <summary className="cursor-pointer text-sm font-semibold underline-offset-4 hover:underline">
              {copy.moreLanguages}
            </summary>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <LanguageFields language="ru" loyalty={loyalty} t={t.loyalty} />
              <LanguageFields language="uk" loyalty={loyalty} t={t.loyalty} />
            </div>
          </details>
        </div>
      </Panel>
    </StepForm>
  );
}

function EarningStep({ venue, base, loyalty, t }: StepProps & { loyalty: LoyaltyDraft }) {
  const copy = t.loyalty.earning;
  const { rules } = loyalty;
  return (
    <StepForm venueId={venue.id} step="earning" base={base} t={t.loyalty}>
      <Panel id="earning-title" title={copy.title} description={copy.body}>
        <fieldset className="grid gap-3">
          <legend className="sr-only">{copy.title}</legend>
          {earnMethods.map((method) => (
            <label
              key={method}
              className="grid cursor-pointer gap-1 rounded-2xl border border-border bg-white/60 p-5 has-[:checked]:border-leaf has-[:checked]:ring-3 has-[:checked]:ring-leaf/15 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-leaf"
            >
              <span className="flex items-center gap-3">
                <input type="radio" name="earnMethod" value={method} defaultChecked={rules.earnMethod === method} className="size-4 accent-leaf" />
                <span className="font-semibold">{copy.methods[method].label}</span>
                {method === "PER_PURCHASE" ? (
                  <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-bold">{copy.recommended}</span>
                ) : null}
              </span>
              <span className="pl-7 text-sm leading-relaxed text-muted-foreground">{copy.methods[method].body}</span>
              {method === "PER_AMOUNT" ? (
                <Field
                  id="amount-per-stamp"
                  name="amountPerStamp"
                  inputMode="decimal"
                  label={copy.amountLabel}
                  hint={copy.amountHint}
                  defaultValue={rules.amountPerStampMinor ? String(rules.amountPerStampMinor / 100).replace(".", ",") : ""}
                  placeholder="20"
                  className="mt-3 max-w-xs pl-7"
                />
              ) : null}
            </label>
          ))}
        </fieldset>
        <label className="mt-6 flex items-start gap-3 rounded-2xl bg-muted/50 p-5">
          <input type="checkbox" name="requireReceipt" defaultChecked={rules.requireReceipt} className="mt-1 size-4 accent-leaf" />
          <span>
            <span className="block font-semibold">{copy.receiptLabel}</span>
            <span className="text-sm leading-relaxed text-muted-foreground">{copy.receiptHint}</span>
          </span>
        </label>
      </Panel>
    </StepForm>
  );
}

function LimitsStep({ venue, base, loyalty, t }: StepProps & { loyalty: LoyaltyDraft }) {
  const copy = t.loyalty.limits;
  const { rules } = loyalty;
  return (
    <StepForm venueId={venue.id} step="limits" base={base} t={t.loyalty}>
      <Panel id="limits-title" title={copy.title} description={copy.body}>
        <div className="grid gap-6 sm:grid-cols-2">
          {rules.earnMethod === "PER_PURCHASE" ? (
            <div className="grid content-start gap-2">
              <p className="text-sm font-semibold">{copy.perTransactionLabel}</p>
              <p className="rounded-2xl bg-muted/60 px-4 py-3 text-sm leading-relaxed">1 · {copy.perTransactionFixed}</p>
            </div>
          ) : (
            <Field
              id="max-per-transaction"
              name="maxPerTransaction"
              type="number"
              inputMode="numeric"
              label={copy.perTransactionLabel}
              placeholder={copy.noLimit}
              defaultValue={rules.maxPerTransaction ?? ""}
              min={limits.perTransaction.min}
              max={limits.perTransaction.max}
            />
          )}
          <Field
            id="max-per-day"
            name="maxPerDay"
            type="number"
            inputMode="numeric"
            label={copy.perDayLabel}
            hint={copy.perDayHint}
            placeholder={copy.noLimit}
            defaultValue={rules.maxPerDay ?? ""}
            min={limits.perDay.min}
            max={limits.perDay.max}
          />
        </div>
      </Panel>
    </StepForm>
  );
}

function ExpiryStep({ venue, base, loyalty, t }: StepProps & { loyalty: LoyaltyDraft }) {
  const copy = t.loyalty.expiry;
  const { rules } = loyalty;
  const option =
    "grid cursor-pointer gap-1 rounded-2xl border border-border bg-white/60 p-5 has-[:checked]:border-leaf has-[:checked]:ring-3 has-[:checked]:ring-leaf/15 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-leaf";
  return (
    <StepForm venueId={venue.id} step="expiry" base={base} t={t.loyalty}>
      <Panel id="expiry-title" title={copy.title} description={copy.body}>
        <fieldset className="grid gap-3">
          <legend className="sr-only">{copy.title}</legend>
          <label className={option}>
            <span className="flex items-center gap-3">
              <input type="radio" name="expiry" value="never" defaultChecked={!rules.expiryMonths} className="size-4 accent-leaf" />
              <span className="font-semibold">{copy.never}</span>
            </span>
            <span className="pl-7 text-sm text-muted-foreground">{copy.neverHint}</span>
          </label>
          <label className={option}>
            <span className="flex items-center gap-3">
              <input type="radio" name="expiry" value="months" defaultChecked={Boolean(rules.expiryMonths)} className="size-4 accent-leaf" />
              <span className="font-semibold">{copy.after}</span>
            </span>
            <span className="pl-7 text-sm leading-relaxed text-muted-foreground">{copy.afterHint}</span>
            <Field
              id="expiry-months"
              name="expiryMonths"
              type="number"
              inputMode="numeric"
              label={copy.monthsLabel}
              defaultValue={rules.expiryMonths ?? 12}
              min={limits.expiryMonths.min}
              max={limits.expiryMonths.max}
              className="mt-3 max-w-[10rem] pl-7"
            />
          </label>
        </fieldset>
      </Panel>
    </StepForm>
  );
}

function ReviewStep({ venue, base, loyalty, t, locale, theme }: StepProps & { loyalty: LoyaltyDraft; theme: Parameters<typeof GuestCardPreview>[0]["theme"] }) {
  const copy = t.loyalty.review;
  const dateFormat = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" });
  const hasVersions = loyalty.versions.length > 0;
  return (
    <StepForm venueId={venue.id} step="review" base={base} t={t.loyalty} submit={copy.done}>
      {hasVersions && loyalty.rulesChanged ? <Notice tone="warning">{copy.changedNotice}</Notice> : null}
      <Panel id="review-title" title={copy.title} description={copy.body}>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <div>
            <h3 className="font-semibold">{copy.rulesTitle}</h3>
            <ul className="mt-3 divide-y divide-border">
              {describeRuleItems(loyalty.rules, loyalty.copy, locale, t.loyalty).map(({ text: line, step: target }) => {
                return (
                  <li key={line} className="flex items-start justify-between gap-4 py-3 text-sm leading-relaxed first:pt-0">
                    <span>{line}</span>
                    {target ? (
                      <Link
                        href={`${base}?step=${target}`}
                        className="shrink-0 font-semibold underline-offset-4 hover:underline"
                      >
                        {t.loyalty.edit}
                      </Link>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
          <div>
            <h3 className="mb-3 font-semibold">{copy.previewTitle}</h3>
            <GuestCardPreview copy={loyalty.copy} rules={loyalty.rules} locale={locale} theme={theme} venueName={venue.name} t={t.loyalty} />
          </div>
        </div>
      </Panel>
      <Panel id="versions-title" title={copy.versionsTitle}>
        {hasVersions ? (
          <ul className="divide-y divide-border">
            {loyalty.rulesChanged ? (
              <li className="py-3 text-sm font-semibold text-papaya-ink first:pt-0">{copy.unpublishedChanges}</li>
            ) : null}
            {loyalty.versions.map((version) => (
              <li key={version.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm first:pt-0">
                <span className="font-semibold">{copy.version(version.version)}</span>
                <span className="text-muted-foreground">
                  {t.loyalty.summary.goal(version.stampsRequired, (version.reward as Record<string, string>)[locale] ?? (version.reward as Record<string, string>).pl)}
                  {version.earnMethod === "PER_AMOUNT" && version.amountPerStampMinor
                    ? ` · ${formatMoney(version.amountPerStampMinor, version.currency, locale)}`
                    : ""}
                  {" · "}
                  {dateFormat.format(version.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">{copy.versionsEmpty}</p>
        )}
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{copy.draftNote}</p>
      </Panel>
    </StepForm>
  );
}
