import { pluralCount } from "./plural";
export const plStamps = pluralCount("pl", {
  one: "pieczątka",
  few: "pieczątki",
  many: "pieczątek",
});
export const ruStamps = pluralCount("ru", { one: "штамп", few: "штампа", many: "штампов" });
const ruMonths = pluralCount("ru", { one: "месяц", few: "месяца", many: "месяцев" });
export const ukStamps = pluralCount("uk", { one: "штамп", few: "штампи", many: "штампів" });
const ukMonths = pluralCount("uk", { one: "місяць", few: "місяці", many: "місяців" });

// The wizard preview and the guest card share these strings without shipping the whole dashboard.
export const loyaltySummary = {
  pl: {
    goal: (count: number, reward: string) => `Zbierz ${plStamps(count)} → ${reward}`,
    perPurchase: "1 pieczątka za zakup",
    perItem: "1 pieczątka za produkt",
    perAmount: (amount: string) => `1 pieczątka za każde ${amount} (liczą się tylko pełne kwoty)`,
    perTransaction: (count: number) => `Maksymalnie ${plStamps(count)} na transakcję`,
    perDay: (count: number) => `Maksymalnie ${plStamps(count)} dziennie`,
    neverExpire: "Pieczątki nigdy nie wygasają",
    expire: (months: number) => `Każda pieczątka wygasa ${months} mies. po zdobyciu`,
    receipt: "Pokaż paragon przy każdym zakupie",
    carryOver: "Nadmiarowe pieczątki przechodzą na kolejną nagrodę",
  },
  en: {
    goal: (stamps: number, reward: string) => `Collect ${stamps} stamps → ${reward}`,
    perPurchase: "1 stamp per purchase",
    perItem: "1 stamp per eligible item",
    perAmount: (amount: string) => `1 stamp for every ${amount} spent (only full amounts count)`,
    perTransaction: (count: number) =>
      `Up to ${count} ${count === 1 ? "stamp" : "stamps"} per transaction`,
    perDay: (count: number) => `Up to ${count} ${count === 1 ? "stamp" : "stamps"} per day`,
    neverExpire: "Stamps never expire",
    expire: (months: number) =>
      `Each stamp expires ${months} ${months === 1 ? "month" : "months"} after it's earned`,
    receipt: "Show your receipt with each purchase",
    carryOver: "Extra stamps carry over to the next reward",
  },
  ru: {
    goal: (count: number, reward: string) => `Соберите ${ruStamps(count)} → ${reward}`,
    perPurchase: "1 штамп за покупку",
    perItem: "1 штамп за товар",
    perAmount: (amount: string) => `1 штамп за каждые ${amount} (считаются только полные суммы)`,
    perTransaction: (count: number) => `Максимум ${ruStamps(count)} за покупку`,
    perDay: (count: number) => `Максимум ${ruStamps(count)} в день`,
    neverExpire: "Штампы бессрочные",
    expire: (count: number) => `Каждый штамп действует ${ruMonths(count)} со дня получения`,
    receipt: "Покажите чек при каждой покупке",
    carryOver: "Лишние штампы переходят на следующую награду",
  },
  uk: {
    goal: (count: number, reward: string) => `Зберіть ${ukStamps(count)} → ${reward}`,
    perPurchase: "1 штамп за покупку",
    perItem: "1 штамп за товар",
    perAmount: (amount: string) => `1 штамп за кожні ${amount} (рахуються лише повні суми)`,
    perTransaction: (count: number) => `Максимум ${ukStamps(count)} за покупку`,
    perDay: (count: number) => `Максимум ${ukStamps(count)} на день`,
    neverExpire: "Штампи не мають терміну дії",
    expire: (count: number) => `Кожен штамп діє ${ukMonths(count)} від дня отримання`,
    receipt: "Покажіть чек за кожну покупку",
    carryOver: "Зайві штампи переходять на наступну нагороду",
  },
  ar: {
    goal: (stamps: number, reward: string) => `اجمع ${stamps} أختام لتحصل على ${reward}`,
    perPurchase: "ختم لكل عملية شراء",
    perItem: "ختم لكل منتج مؤهل",
    perAmount: (amount: string) => `ختم لكل ${amount} تنفقها (تُحتسب المبالغ الكاملة فقط)`,
    perTransaction: (count: number) =>
      `حتى ${count} ${count === 1 ? "ختم" : count <= 10 ? "أختام" : "ختمًا"} في المعاملة`,
    perDay: (count: number) =>
      `حتى ${count} ${count === 1 ? "ختم" : count <= 10 ? "أختام" : "ختمًا"} يوميًا`,
    neverExpire: "لا تنتهي صلاحية الأختام",
    expire: (months: number) =>
      `تنتهي صلاحية كل ختم بعد ${months} ${months === 1 ? "شهر" : months <= 10 ? "أشهر" : "شهرًا"} من الحصول عليه`,
    receipt: "أبرز الإيصال عند كل عملية شراء",
    carryOver: "تُرحّل الأختام الإضافية إلى المكافأة التالية",
  },
};
