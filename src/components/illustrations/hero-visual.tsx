import { Nfc } from "lucide-react";
import { IPhoneDemo } from "@/components/product/iphone-demo";
import { QrPattern } from "@/components/illustrations/qr-pattern";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";

export interface HeroVisualProps {
  copy: Dictionary["mockup"];
  locale: Locale;
}

export const HeroVisual = ({ copy, locale }: HeroVisualProps) => (
  <div className="relative mx-auto w-full max-w-[26rem] rounded-[2.5rem] bg-peach py-8">
    <div className="absolute inset-0 overflow-hidden rounded-[inherit]" aria-hidden="true">
      <div className="absolute -top-20 -left-20 size-80 rounded-full bg-papaya/35" />
      <div className="absolute -right-24 -bottom-24 size-80 rounded-full bg-lime/80" />
    </div>
    <div className="relative mx-auto w-[68%] max-w-[18rem]">
      <IPhoneDemo locale={locale} label={copy.label} />
    </div>
    <a
      href={`/showcase?lang=${locale}`}
      className="absolute bottom-14 -left-2 flex flex-col items-center gap-1 rounded-2xl bg-white p-3 text-leaf shadow-xl sm:-left-5"
    >
      <Nfc className="size-5" />
      <QrPattern className="size-[99px]" />
      <span className="text-[11px] font-bold">{copy.sticker}</span>
    </a>
  </div>
);
