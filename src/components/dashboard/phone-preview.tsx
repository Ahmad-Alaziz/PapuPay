import type { StampIcon } from "@/guest/home/stamp-icons";
import type { DashboardDictionary } from "@/merchant/i18n";
import type { DashboardLocale } from "@/merchant/i18n/config";
import { draftChecklist, type VenueDraft } from "@/merchant/venues";
import { themePresets } from "@/merchant/venue-rules";
import { ProductPhone } from "@/components/product/product-phone";
import { VenuePreviewScreen } from "./venue-preview-screen";

export interface PhonePreviewProps {
  name: string;
  draft: VenueDraft;
  /** The programme's goal, name and reward in the merchant's language, once set up. */
  loyalty: {
    stampsRequired: number;
    programName: string;
    reward: string;
    stampIcon?: StampIcon;
  } | null;
  language: DashboardLocale;
  t: DashboardDictionary["venue"];
}

/**
 * The guest home screen from the draft: the same component guests get, at a
 * phone's size. Each part swipes to its new content when a save changes it.
 */
export const PhonePreview = ({ name, draft, loyalty, language, t }: PhonePreviewProps) => {
  const preset = themePresets[draft.themePreset];
  const ready = draftChecklist(draft);
  // Over a photo the status bar is white, as on a phone.
  const statusInk = draft.banner ? "#ffffff" : preset.ink;
  const font = draft.font ?? preset.font;

  return (
    <figure className="mx-auto w-full max-w-[16.5rem]">
      <ProductPhone background={preset.background} statusInk={statusInk}>
        <VenuePreviewScreen
          language={language}
          themeKey={`${draft.themePreset}|${font}`}
          data={{
            name,
            address: draft.address,
            mapUrl: draft.mapUrl,
            logoUrl: draft.logo?.url,
            photoUrl: draft.banner?.url,
            theme: { ...preset, font },
            loyalty: loyalty
              ? {
                  goal: loyalty.stampsRequired,
                  programName: loyalty.programName,
                  reward: loyalty.reward,
                  stampIcon: loyalty.stampIcon,
                }
              : null,
            // An example card with a few stamps, so the merchant sees how it fills up.
            card: loyalty
              ? { stamps: Math.min(2, loyalty.stampsRequired - 1), rewardAvailable: false }
              : null,
            hasMenu: ready.menu,
            hasWifi: ready.wifi,
            hasReview: ready.reviews,
          }}
        />
      </ProductPhone>
      <figcaption className="mt-4 text-center leading-relaxed">
        <span className="block text-sm font-semibold text-leaf">{t.previewTitle}</span>
        <span className="block text-xs text-muted-foreground">{t.previewNote}</span>
      </figcaption>
    </figure>
  );
};
