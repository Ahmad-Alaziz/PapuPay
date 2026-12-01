import { isStampIcon } from "@/guest/home/stamp-icons";
import type { ReactNode } from "react";
import type { OrganizationContext } from "@/merchant/auth/organization";
import type { DashboardDictionary, DashboardLocale } from "@/merchant/i18n";
import { getLoyalty } from "@/merchant/loyalty";
import type { VenueDraft } from "@/merchant/venues";
import { ContentArea } from "./app-shell";
import { Notice, PageHeading } from "./form";
import { PhonePreview } from "./phone-preview";
import { PreviewProvider } from "./preview-swap";

export interface VenueSettingsPageProps {
  locale: DashboardLocale;
  t: DashboardDictionary;
  /** Accepted for the callers' convenience; the layout already frames the page. */
  context?: OrganizationContext;
  venue: { id: string; slug: string; name: string; status?: "DRAFT" | "LIVE" };
  section?: string;
  title: string;
  body: string;
  notice?: string;
  error?: string;
  draft: VenueDraft;
  children: ReactNode;
}

/** Frame for each venue settings page: heading, result message, forms and the phone preview. */
export const VenueSettingsPage = async ({
  locale,
  t,
  venue,
  title,
  body,
  notice,
  error,
  draft,
  children,
}: VenueSettingsPageProps) => {
  const loyalty = await getLoyalty(venue.id);
  const loyaltyPreview =
    loyalty && loyalty.completed.has("reward")
      ? {
          stampsRequired: loyalty.rules.stampsRequired,
          programName: loyalty.copy.pl.name,
          reward: loyalty.copy.pl.reward,
          stampIcon: isStampIcon(loyalty.program.stampIcon) ? loyalty.program.stampIcon : undefined,
        }
      : null;
  return (
    <ContentArea wide>
      <PageHeading eyebrow={venue.name} title={title} body={body} />
      {/* Lets the forms tell the phone which part is updating. */}
      <PreviewProvider>
        <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_16.5rem]">
          <div className="grid min-w-0 content-start gap-6">
            {notice || error ? (
              <Notice tone={error ? "error" : "success"}>{error ?? notice}</Notice>
            ) : null}
            {children}
            {/* Saves are live; the note says whether guests can see this venue yet. */}
            <p className="text-sm leading-relaxed text-muted-foreground">
              {venue.status === "LIVE" ? t.venue.liveNote.live : t.venue.liveNote.offline}
            </p>
          </div>
          <aside className="xl:sticky xl:top-[calc(var(--strip-height)+3rem)] xl:self-start">
            <PhonePreview
              name={venue.name}
              draft={draft}
              loyalty={loyaltyPreview}
              language={locale}
              t={t.venue}
            />
          </aside>
        </div>
      </PreviewProvider>
    </ContentArea>
  );
};
