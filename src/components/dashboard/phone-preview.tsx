import { BatteryFull, Signal, Wifi } from "lucide-react";
import type { DashboardDictionary } from "@/merchant/i18n";
import type { DashboardLocale } from "@/merchant/i18n/config";
import { draftChecklist, type VenueDraft } from "@/merchant/venues";
import { themePresets } from "@/merchant/venue-rules";
import { VenuePreviewScreen } from "./venue-preview-screen";

/** The phone's hardware buttons, so the frame reads as a phone at a glance. */
const sideButtons = [
  { side: "left", top: "5.25rem", height: "1.5rem" },
  { side: "left", top: "7.75rem", height: "2.6rem" },
  { side: "left", top: "10.75rem", height: "2.6rem" },
  { side: "right", top: "8.5rem", height: "4rem" },
] as const;

export interface PhonePreviewProps {
  name: string;
  draft: VenueDraft;
  /** The programme's goal, name and reward in the merchant's language, once set up. */
  loyalty: { stampsRequired: number; programName: string; reward: string } | null;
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
      <div aria-hidden="true" className="relative">
        {sideButtons.map(({ side, top, height }) => (
          <span
            key={`${side}-${top}`}
            className={
              side === "left"
                ? "absolute -left-[3px] w-[3px] rounded-l-[2px] bg-[#2a312d]"
                : "absolute -right-[3px] w-[3px] rounded-r-[2px] bg-[#2a312d]"
            }
            style={{ top, height }}
          />
        ))}
        <div className="rounded-[2.75rem] bg-[#151a17] p-[0.5rem] shadow-[0_30px_60px_-30px_rgb(23_61_43/0.65),inset_0_0_0_1.5px_#3a433e]">
          <div
            className="relative overflow-hidden rounded-[2.3rem]"
            style={{ background: preset.background }}
          >
            {/* Status bar and Dynamic Island, above whatever the screen shows. */}
            <div
              className="absolute inset-x-0 top-0 z-10 flex h-9 items-center justify-between px-6 pt-0.5 text-[0.62rem] font-semibold tracking-tight"
              style={{ color: statusInk }}
            >
              <span className="w-10">9:41</span>
              <span className="flex w-10 items-center justify-end gap-[3px]">
                <Signal className="size-3" strokeWidth={2.5} />
                <Wifi className="size-3" strokeWidth={2.5} />
                <BatteryFull className="size-3.5" strokeWidth={2} />
              </span>
            </div>
            <div className="absolute top-2 left-1/2 z-10 h-[1.15rem] w-[4.5rem] -translate-x-1/2 rounded-full bg-black" />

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

            {/* Home indicator. */}
            <div
              className="absolute bottom-2 left-1/2 h-1 w-[5.5rem] -translate-x-1/2 rounded-full opacity-40"
              style={{ background: preset.ink }}
            />
          </div>
        </div>
      </div>
      <figcaption className="mt-4 text-center leading-relaxed">
        <span className="block text-sm font-semibold text-leaf">{t.previewTitle}</span>
        <span className="block text-xs text-muted-foreground">{t.previewNote}</span>
      </figcaption>
    </figure>
  );
};
