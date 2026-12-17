import type { Locale } from "@/i18n/config";

/**
 * Pricing configuration.
 *
 * ⚠️  Every value marked `PLACEHOLDER` is a stand-in. Replace it before launch.
 * Text is defined per locale so each tier stays in one place.
 */

type Localized<T> = Record<Locale, T>;

export interface PricingTier {
  id: string;
  /** Highlights the card and shows the "Most popular" badge. */
  featured?: boolean;
  name: Localized<string>;
  description: Localized<string>;
  /** `null` hides the price until a public amount is set. */
  price: {
    amount: string;
    currency: string;
    period: Localized<string>;
  } | null;
  features: Localized<string[]>;
  cta: {
    label: Localized<string>;
    href: string;
  };
}

export const pricingTiers: PricingTier[] = [
  {
    id: "essentials",
    name: { ar: "الأساسية", en: "Essentials", pl: "Podstawowy" }, // PLACEHOLDER
    description: {
      ar: "قائمة رقمية والمزيد من تقييمات Google عبر ملصق واحد.",
      en: "A digital menu and more Google reviews, from one sticker.", // PLACEHOLDER
      pl: "Cyfrowe menu i więcej opinii Google z jednej naklejki.", // PLACEHOLDER
    },
    price: null,
    features: {
      ar: [
        "قائمة رقمية ولوحة تحكم",
        "ملصقات برمز QR للطاولات",
        "رابط للتقييم على Google",
        "تحديثات غير محدودة للقائمة",
      ],
      // PLACEHOLDER
      en: [
        "Digital menu with admin dashboard",
        "QR code stickers for your tables",
        "Google review link",
        "Unlimited menu updates",
      ],
      // PLACEHOLDER
      pl: [
        "Cyfrowe menu z panelem administracyjnym",
        "Naklejki z kodem QR na stoliki",
        "Link do opinii Google",
        "Nielimitowane zmiany w menu",
      ],
    },
    cta: { label: { ar: "ابدأ الآن", en: "Get started", pl: "Zacznij" }, href: "#contact" },
  },
  {
    id: "all-in-one",
    featured: true,
    name: { ar: "المتكاملة", en: "All-in-one", pl: "Wszystko w jednym" }, // PLACEHOLDER
    description: {
      ar: "قوائم وتقييمات وبرنامج ولاء يشجّع زوارك على العودة.",
      en: "Menus, reviews and a loyalty programme that brings regulars back.", // PLACEHOLDER
      pl: "Menu, opinie i program lojalnościowy, dzięki któremu goście wracają.", // PLACEHOLDER
    },
    price: null,
    features: {
      ar: [
        "كل مزايا الباقة الأساسية",
        "بطاقات ولاء بمكافآت من اختيارك",
        "ملصق NFC عند نقطة البيع",
        "أولوية في الدعم",
      ],
      // PLACEHOLDER
      en: [
        "Everything in Essentials",
        "Loyalty cards with your own rewards",
        "NFC tag for your counter",
        "Priority support",
      ],
      // PLACEHOLDER
      pl: [
        "Wszystko z planu Podstawowego",
        "Karty lojalnościowe z Twoimi nagrodami",
        "Tag NFC przy ladzie",
        "Priorytetowe wsparcie",
      ],
    },
    cta: { label: { ar: "ابدأ الآن", en: "Get started", pl: "Zacznij" }, href: "#contact" },
  },
  {
    id: "ask-us",
    name: { ar: "تحتاج إلى مساعدة؟", en: "Not sure? Ask us", pl: "Nie wiesz? Zapytaj" },
    description: {
      ar: "هل تتساءل عن المزايا المناسبة لمكانك أو تدير عدة فروع؟ حدّثنا عن نشاطك وسنساعدك على الاختيار دون أي التزام.",
      en: "Not sure which features fit your venue, or have several locations? Tell us about your business and we'll help you choose, with no commitment.",
      pl: "Nie wiesz, które funkcje pasują do Twojego lokalu, albo masz kilka lokalizacji? Opowiedz nam o swoim biznesie, a pomożemy wybrać, bez zobowiązań.",
    },
    price: null,
    features: {
      ar: ["محادثة قصيرة حول مكانك", "عرض حي لأدوات PapuPay", "توصية تناسب احتياجاتك"],
      en: [
        "A short conversation about your venue",
        "A live walkthrough of PapuPay",
        "A recommendation that fits your setup",
      ],
      pl: [
        "Krótka rozmowa o Twoim lokalu",
        "Prezentacja PapuPay na żywo",
        "Rekomendacja dopasowana do Ciebie",
      ],
    },
    cta: { label: { ar: "تواصل معنا", en: "Ask us", pl: "Zapytaj nas" }, href: "#contact" },
  },
];
