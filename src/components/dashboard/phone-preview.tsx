import { BatteryFull, BookOpen, Signal, Stamp, Star, Wifi, type LucideIcon } from "lucide-react";
import type { DashboardDictionary } from "@/merchant/i18n";
import { draftChecklist, type VenueDraft } from "@/merchant/venues";
import { themePresets } from "@/merchant/venue-rules";
import { SwapTarget } from "./preview-swap";

const fontStacks: Record<string, string> = {
  bricolage: "var(--font-outfit), system-ui, sans-serif",
  "dm-sans": "system-ui, sans-serif",
  manrope: "var(--font-manrope), system-ui, sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  system: "system-ui, -apple-system, sans-serif",
};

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
  /** The programme's goal and reward in the guest's language, once set up. */
  loyalty: { stampsRequired: number; reward: string } | null;
  t: DashboardDictionary["venue"];
}

/**
 * A rough sketch of the guest home screen from the draft, using the theme's
 * colours. It helps merchants see their changes; it isn't the real app. Each
 * part swipes to its new content when a save changes it.
 */
export const PhonePreview = ({ name, draft, loyalty, t }: PhonePreviewProps) => {
  const theme = themePresets[draft.themePreset];
  const ready = draftChecklist(draft);
  const loyaltyDetail = loyalty
    ? `${t.preview.stamps(loyalty.stampsRequired)} → ${loyalty.reward}`
    : undefined;
  const actions: {
    key: "menu" | "loyalty" | "reviews" | "wifi";
    icon: LucideIcon;
    on: boolean;
    detail?: string;
    value: string;
  }[] = [
    {
      key: "menu",
      icon: BookOpen,
      on: ready.menu,
      value: Object.values(draft.menuPdf)
        .map((pdf) => pdf?.id ?? "")
        .join("|"),
    },
    {
      key: "loyalty",
      icon: Stamp,
      on: Boolean(loyalty),
      detail: loyaltyDetail,
      value: loyaltyDetail ?? "",
    },
    { key: "reviews", icon: Star, on: ready.reviews, value: draft.reviewUrl },
    {
      key: "wifi",
      icon: Wifi,
      on: ready.wifi,
      value: draft.wifi ? `${draft.wifi.ssid}|${draft.wifi.security}` : "",
    },
  ];
  // Over a photo the status bar is white, as in the App Clip.
  const statusInk = draft.banner ? "#ffffff" : theme.ink;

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
            style={{ background: theme.background }}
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

            <SwapTarget
              part="theme"
              value={`${draft.themePreset}|${draft.font ?? ""}`}
              style={{ color: theme.ink, fontFamily: fontStacks[draft.font ?? theme.font] }}
            >
              <SwapTarget
                part="banner"
                value={`${draft.banner?.id ?? ""}|${draft.logoWhite?.id ?? ""}`}
                frameClassName="aspect-[5/4]"
                className="relative grid size-full place-items-center"
                style={{ background: theme.surface }}
              >
                {draft.banner ? (
                  // eslint-disable-next-line @next/next/no-img-element -- user upload from Storage
                  <img
                    src={draft.banner.url}
                    alt=""
                    className="absolute inset-0 size-full object-cover"
                  />
                ) : (
                  <span className="pt-6 text-xs font-semibold opacity-60">
                    {t.preview.noBanner}
                  </span>
                )}
                {draft.banner ? (
                  // Keeps the status bar readable on bright photos.
                  <span className="absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-black/35 to-transparent" />
                ) : null}
                {draft.banner && draft.logoWhite ? (
                  // eslint-disable-next-line @next/next/no-img-element -- user upload from Storage
                  <img
                    src={draft.logoWhite.url}
                    alt=""
                    className="absolute top-10 left-4 h-7 max-w-[60%] object-contain"
                  />
                ) : null}
              </SwapTarget>

              <div className="px-4 pt-4 pb-8">
                <SwapTarget
                  part="identity"
                  value={`${draft.logo?.id ?? ""}|${name}|${draft.address}`}
                  frameClassName="-mx-1.5 rounded-xl"
                  className="px-1.5 py-1"
                >
                  {draft.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element -- user upload from Storage
                    <img
                      src={draft.logo.url}
                      alt=""
                      className="mb-2 h-8 max-w-[70%] object-contain object-left"
                    />
                  ) : null}
                  <p className="text-lg leading-tight font-bold">{name}</p>
                  {draft.address ? (
                    <p className="mt-0.5 text-xs" style={{ color: theme.muted }}>
                      {draft.address}
                    </p>
                  ) : null}
                </SwapTarget>
                <ul className="mt-4 grid gap-2">
                  {actions.map(({ key, icon: Icon, on, detail, value }) => (
                    <li key={key}>
                      <SwapTarget part={key} value={`${on}|${value}`} frameClassName="rounded-xl">
                        {/* Styled inside the swiping layer: the swipe animates opacity, which would undo the dimming. */}
                        <div
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold"
                          style={
                            on
                              ? { background: theme.surface, color: theme.ink }
                              : {
                                  border: `1px dashed ${theme.muted}`,
                                  color: theme.muted,
                                  opacity: 0.55,
                                }
                          }
                        >
                          <Icon
                            className="size-3.5 shrink-0"
                            style={{ color: on ? theme.accent : undefined }}
                          />
                          <span className="min-w-0">
                            {t.preview[key]}
                            {detail ? (
                              <span
                                className="block truncate text-[0.65rem] font-medium"
                                style={{ color: theme.muted }}
                              >
                                {detail}
                              </span>
                            ) : null}
                          </span>
                        </div>
                      </SwapTarget>
                    </li>
                  ))}
                </ul>
              </div>
            </SwapTarget>

            {/* Home indicator. */}
            <div
              className="absolute bottom-2 left-1/2 h-1 w-[5.5rem] -translate-x-1/2 rounded-full opacity-40"
              style={{ background: theme.ink }}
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
