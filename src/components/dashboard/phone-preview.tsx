import type { DashboardDictionary } from "@/merchant/i18n";
import type { DashboardLocale } from "@/merchant/i18n/config";
import type { VenueDraft } from "@/merchant/venues";
import { guestVenueSettings } from "@/merchant/guest-catalog";
import { fallbackReviewUrl, guestBrand } from "@/guest-api/venues";
import { validReviewLink } from "@/merchant/venue-rules";
import { PreviewMode } from "@/components/product/iphone-demo";
import { ProductPhone } from "@/components/product/product-phone";
import { VenuePreviewScreen } from "./venue-preview-screen";

interface PhonePreviewProps {
  venue: { slug: string; name: string };
  draft: VenueDraft;
  loyaltyGoal: number | null;
  language: DashboardLocale;
  t: DashboardDictionary["venue"];
}

export const PhonePreview = ({ venue, draft, loyaltyGoal, language, t }: PhonePreviewProps) => {
  const settings = guestVenueSettings(venue, draft);
  const brand = guestBrand(settings);
  const balance = loyaltyGoal
    ? { stamps: Math.min(2, loyaltyGoal - 1), goal: loyaltyGoal, rewardAvailable: false }
    : null;

  return (
    <figure className="mx-auto w-full max-w-[16.5rem]">
      <PreviewMode language={language}>
        <ProductPhone background={brand.theme.background}>
          <VenuePreviewScreen
            language={language}
            balance={balance}
            venue={{
              ...brand,
              reviewUrl: validReviewLink(settings.reviewUrl ?? "") ?? fallbackReviewUrl(brand),
              menuPdf: settings.menuPdf,
              wifi:
                draft.features.wifi &&
                draft.wifi &&
                (draft.wifi.security === "NOPASS" || draft.wifi.hasPassword)
                  ? { ssid: draft.wifi.ssid }
                  : undefined,
            }}
          />
        </ProductPhone>
      </PreviewMode>
      <figcaption className="mt-4 text-center leading-relaxed">
        <span className="block text-sm font-semibold text-leaf">{t.previewTitle}</span>
        <span className="block text-xs text-muted-foreground">{t.previewNote}</span>
      </figcaption>
    </figure>
  );
};
