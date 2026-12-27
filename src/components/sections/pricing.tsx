import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Section, SectionHeading } from "@/components/section";
import { Reveal } from "@/components/motion/reveal";
import { pilotOffer } from "@/content/pricing";
import { sectionIds } from "@/lib/site";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

interface Props {
  locale: Locale;
  pricing: Dictionary["pricing"];
}

export const Pricing = ({ locale, pricing }: Props) => {
  const { currency, monthly, annual, trialDays } = pilotOffer;
  const unit = locale === "pl" ? "zł" : currency;
  return (
    <Section id={sectionIds.pricing} aria-labelledby="pricing-title">
      <SectionHeading
        id="pricing-title"
        eyebrow={pricing.eyebrow}
        title={pricing.title}
        intro={pricing.intro}
        align="center"
      />
      <Reveal className="mx-auto mt-10 grid max-w-4xl overflow-hidden rounded-[2rem] bg-white shadow-[0_24px_70px_-44px_#173d2b66] md:grid-cols-[5fr_6fr]">
        <div className="flex flex-col items-start bg-leaf p-7 text-cream sm:p-10">
          <h3 className="rounded-lg bg-lime px-3 py-1 text-sm font-bold text-leaf">
            {trialDays} {pricing.trial}
          </h3>
          <p className="mt-7 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <bdi className="font-heading text-6xl font-extrabold tracking-tight">
              {monthly} {unit}
            </bdi>
            <span className="font-semibold">{pricing.month}</span>
          </p>
          <p className="mt-2 text-lg font-bold">
            {pricing.or}{" "}
            <bdi>
              {annual} {unit}
            </bdi>{" "}
            {pricing.year}
          </p>
          <p className="mt-3 mb-8 text-sm leading-relaxed text-cream/85">{pricing.terms}</p>
          <Button asChild size="lg" className="mt-auto w-full">
            <a href={`#${sectionIds.contact}`}>
              {pricing.cta}
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </a>
          </Button>
        </div>
        <div className="self-center p-7 sm:p-10">
          <ul className="space-y-4 font-semibold text-leaf">
            {pricing.features.map((feature) => (
              <li key={feature} className="flex items-start gap-3">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-lime">
                  <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                </span>
                {feature}
              </li>
            ))}
          </ul>
          <p className="mt-6 border-t border-leaf/15 pt-5 text-sm leading-relaxed text-muted-foreground">
            {pricing.hardware}
          </p>
        </div>
      </Reveal>
    </Section>
  );
};
