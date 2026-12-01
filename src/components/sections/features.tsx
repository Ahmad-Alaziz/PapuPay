import type { ReactNode } from "react";
import { BookOpen, Check, Stamp, Star, type LucideIcon } from "lucide-react";
import { Section, SectionHeading } from "@/components/section";
import { Reveal } from "@/components/motion/reveal";
import { Badge } from "@/components/ui/badge";
import { FeatureIndex } from "@/components/sections/feature-index";
import { LoyaltyFrame, MenuFrame, ReviewsFrame } from "@/components/sections/feature-frames";
import { sectionIds } from "@/lib/site";
import { cn } from "@/lib/utils";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";

interface FeatureCopy {
  tag: string;
  title: string;
  body: string;
  points: string[];
}

interface FeatureModuleProps {
  id: string;
  feature: FeatureCopy;
  Icon: LucideIcon;
  /** The frame's tint behind the product. */
  tint: string;
  badge?: string;
  children: ReactNode;
}

/** One tool: what it is and does, then the product doing it. */
const FeatureModule = ({ id, feature, Icon, tint, badge, children }: FeatureModuleProps) => {
  return (
    <article id={id} aria-labelledby={`${id}-title`} className="scroll-mt-28">
      <Reveal className="grid gap-6 md:grid-cols-[5fr_6fr] md:gap-10">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="h-6 gap-1.5 rounded-md bg-leaf px-2.5 font-mono tracking-wide text-cream uppercase">
              <Icon className="text-lime" aria-hidden="true" />
              {feature.tag}
            </Badge>
            {badge ? (
              <Badge
                variant="outline"
                className="h-6 border-papaya-ink/40 font-bold text-papaya-ink"
              >
                {badge}
              </Badge>
            ) : null}
          </div>
          <h3
            id={`${id}-title`}
            className="mt-4 text-3xl leading-tight font-bold text-balance sm:text-4xl"
          >
            {feature.title}
          </h3>
        </div>
        <div>
          <p className="text-lg leading-relaxed text-muted-foreground">{feature.body}</p>
          <ul className="mt-5 border-t border-leaf/15">
            {feature.points.map((point) => (
              <li
                key={point}
                className="flex gap-3 border-b border-leaf/15 py-3 font-semibold text-leaf"
              >
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-lime">
                  <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                </span>
                {point}
              </li>
            ))}
          </ul>
        </div>
      </Reveal>
      <Reveal
        delay={0.1}
        className={cn(
          "relative mt-8 grid min-h-[30rem] place-items-center overflow-hidden rounded-[2rem] px-5 py-10 sm:p-11",
          tint,
        )}
      >
        {children}
      </Reveal>
    </article>
  );
};

export interface FeaturesProps {
  locale: Locale;
  features: Dictionary["features"];
}

const moduleIds = { menu: "feature-menu", reviews: "feature-reviews", loyalty: "feature-loyalty" };

export const Features = ({ locale, features }: FeaturesProps) => {
  return (
    <Section id={sectionIds.features} aria-labelledby="features-title">
      <SectionHeading
        id="features-title"
        eyebrow={features.eyebrow}
        title={features.title}
        intro={features.intro}
      />
      <div className="mt-12 grid gap-10 lg:mt-16 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-16">
        <FeatureIndex
          label={features.indexLabel}
          note={features.indexNote}
          items={[
            { id: moduleIds.menu, label: features.menu.tag, dot: "bg-papaya" },
            { id: moduleIds.reviews, label: features.reviews.tag, dot: "bg-[#7cb342]" },
            { id: moduleIds.loyalty, label: features.loyalty.tag, dot: "bg-leaf" },
          ]}
        />
        <div className="space-y-20 sm:space-y-28">
          <FeatureModule
            id={moduleIds.menu}
            feature={features.menu}
            Icon={BookOpen}
            tint="bg-peach"
          >
            <MenuFrame copy={features.menu.mock} locale={locale} />
          </FeatureModule>
          <FeatureModule
            id={moduleIds.reviews}
            feature={features.reviews}
            Icon={Star}
            tint="bg-lime/70"
          >
            <ReviewsFrame copy={features.reviews.mock} locale={locale} />
          </FeatureModule>
          <FeatureModule
            id={moduleIds.loyalty}
            feature={features.loyalty}
            Icon={Stamp}
            tint="bg-papaya/85"
            badge={features.earlyAccess}
          >
            <LoyaltyFrame copy={features.loyalty.mock} locale={locale} />
          </FeatureModule>
        </div>
      </div>
    </Section>
  );
};
