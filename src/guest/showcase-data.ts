import { demoTheme } from "@/components/product/demo-venue";
import type { MenuItem } from "@/guest-api/types";
import type { VenueStatus } from "./api";
import type { Language } from "./catalog";

type Labels = Record<Language, string>;
const cakes: Labels = { pl: "Ciasta", en: "Cakes", ar: "الكيك", uk: "Торти", ru: "Торты" };
const drinks: Labels = { pl: "Kawa", en: "Coffee", ar: "القهوة", uk: "Кава", ru: "Кофе" };

const sampleDish = (
  id: string,
  category: Labels,
  name: Labels,
  description: Labels,
  priceMinor: number,
  photoUrl: string | null,
  soldOut = false,
): MenuItem => {
  const text = (code: Language) => ({
    name: name[code],
    category: category[code],
    summary: "",
    description: description[code],
  });
  return {
    id,
    ...text("pl"),
    translations: { en: text("en"), ar: text("ar"), uk: text("uk"), ru: text("ru") },
    photoUrl,
    priceMinor,
    currency: "PLN",
    soldOut,
    kcal: null,
    allergens: "",
  };
};

// Entirely fictional menu. These sample prices never enter any venue's catalog.
export const showcaseVenue: VenueStatus = {
  id: "showcase",
  name: "Café Papaya",
  address: "",
  logoUrl: "",
  photoUrl: "/assets/guest-menu-cover.webp",
  theme: { ...demoTheme, customFont: demoTheme.font },
  features: { menu: true, loyalty: true, feedback: true, reviews: true, wifi: false },
  reviewUrl: null,
  menuItems: [
    sampleDish(
      "chocolate",
      cakes,
      {
        pl: "Ciasto czekoladowe",
        en: "Chocolate cake",
        uk: "Шоколадний торт",
        ru: "Шоколадный торт",
        ar: "كيكة الشوكولاتة",
      },
      {
        pl: "Z ciemną czekoladą i ciepłą polewą.",
        en: "Dark chocolate with a warm glaze.",
        uk: "З чорним шоколадом і теплою глазур’ю.",
        ru: "С тёмным шоколадом и тёплой глазурью.",
        ar: "شوكولاتة داكنة مع صلصة دافئة.",
      },
      2150,
      "/assets/guest-menu-cover.webp",
    ),
    sampleDish(
      "cheesecake",
      cakes,
      {
        pl: "Sernik baskijski",
        en: "Basque cheesecake",
        uk: "Баскський чизкейк",
        ru: "Баскский чизкейк",
        ar: "تشيز كيك الباسك",
      },
      {
        pl: "Kremowy środek, sos czekoladowy.",
        en: "Creamy centre with chocolate sauce.",
        uk: "Ніжна начинка з шоколадним соусом.",
        ru: "Нежная начинка с шоколадным соусом.",
        ar: "قلب كريمي مع صلصة الشوكولاتة.",
      },
      2400,
      "/assets/sweeto/san-sebastian.webp",
    ),
    sampleDish(
      "flat-white",
      drinks,
      { pl: "Flat white", en: "Flat white", uk: "Флет-вайт", ru: "Флэт уайт", ar: "فلات وايت" },
      {
        pl: "Podwójne espresso, mleko, 180 ml.",
        en: "Double espresso and milk, 180 ml.",
        uk: "Подвійне еспресо з молоком, 180 мл.",
        ru: "Двойной эспрессо с молоком, 180 мл.",
        ar: "إسبريسو مزدوج مع الحليب، ١٨٠ مل.",
      },
      1500,
      null,
    ),
    sampleDish(
      "iced-latte",
      drinks,
      {
        pl: "Latte na lodzie",
        en: "Iced latte",
        uk: "Лате з льодом",
        ru: "Латте со льдом",
        ar: "لاتيه مثلّج",
      },
      {
        pl: "Espresso, lód, mleko, 300 ml.",
        en: "Espresso, ice and milk, 300 ml.",
        uk: "Еспресо, лід і молоко, 300 мл.",
        ru: "Эспрессо, лёд и молоко, 300 мл.",
        ar: "إسبريسو وثلج وحليب، ٣٠٠ مل.",
      },
      1700,
      null,
      true,
    ),
  ],
};

export const showcaseCopy = (language: Language) => {
  const t = (pl: string, en: string, uk: string, ru: string, ar: string) =>
    ({ pl, en, uk, ru, ar })[language];
  return {
    demo: t("Demo", "Demo", "Демо", "Демо", "تجربة"),
    contact: t("Umów prezentację", "Book a demo", "Замовити показ", "Запросить показ", "احجز عرضًا"),
    trial: t(
      "30 dni gratis",
      "30 days free",
      "30 днів безплатно",
      "30 дней бесплатно",
      "٣٠ يومًا مجانًا",
    ),
    notice: t(
      "To tylko demo. Niczego nie wysyłamy ani nie publikujemy.",
      "This demo sends and publishes nothing.",
      "Це демо. Нічого не надсилається й не публікується.",
      "Это демо. Ничего не отправляется и не публикуется.",
      "هذه تجربة فقط. لن نرسل أو ننشر أي شيء.",
    ),
    stamp: t(
      "Symuluj skan obsługi",
      "Simulate staff scan",
      "Імітувати сканування",
      "Имитировать сканирование",
      "جرّب مسح الموظف",
    ),
    reward: t("Darmowa kawa", "Free coffee", "Безплатна кава", "Бесплатный кофе", "قهوة مجانية"),
    redeem: t(
      "Odbierz nagrodę w demo",
      "Redeem demo reward",
      "Отримати демонагороду",
      "Получить демонаграду",
      "استلم المكافأة التجريبية",
    ),
    redeemed: t(
      "Nagroda odebrana",
      "Reward redeemed",
      "Нагороду отримано",
      "Награда получена",
      "استلمت المكافأة",
    ),
    restart: t(
      "Spróbuj ponownie",
      "Try again",
      "Спробувати знову",
      "Попробовать ещё раз",
      "أعد المحاولة",
    ),
    review: t(
      "W lokalu ten przycisk otworzy formularz opinii Google.",
      "At a real venue this opens its Google review form.",
      "У закладі ця кнопка відкриє форму відгуку Google.",
      "В заведении эта кнопка откроет форму отзыва Google.",
      "في المقهى يفتح هذا الزر صفحة التقييم على Google.",
    ),
  };
};
