import type { Language } from "../catalog";

interface HomeCopy {
  services: string;
  openInMaps: string;
  menuTitle: string;
  menuDetail: string;
  wifiTitle: string;
  wifiReady: string;
  wifiAskStaff: string;
  reviewTitle: string;
  reviewDetail: string;
  loyaltyFallback: string;
  getCard: string;
  rewardAfter: (stamps: number, reward: string) => string;
  rewardReady: string;
  progress: (stamps: number, goal: number) => string;
}

export const homeCopy: Record<Language, HomeCopy> = {
  pl: {
    services: "Usługi dla gości",
    openInMaps: "Otwórz w Mapach Google",
    menuTitle: "Menu",
    menuDetail: "Zobacz, co serwujemy",
    wifiTitle: "Wi-Fi",
    wifiReady: "Dołącz do sieci dla gości",
    wifiAskStaff: "Zapytaj obsługę",
    reviewTitle: "Opinia Google",
    reviewDetail: "Podziel się wrażeniami",
    loyaltyFallback: "Karta lojalnościowa",
    getCard: "Załóż kartę",
    rewardAfter: (stamps, reward) => `${reward} po ${stamps} pieczątkach`,
    rewardReady: "Nagroda czeka — pokaż kartę przy kasie",
    progress: (stamps, goal) => `${stamps} z ${goal} pieczątek`,
  },
  ar: {
    services: "خدمات الضيوف",
    openInMaps: "افتح في خرائط Google",
    menuTitle: "قائمة الطعام",
    menuDetail: "تصفّح القائمة",
    wifiTitle: "واي فاي",
    wifiReady: "اتصل بشبكة الضيوف",
    wifiAskStaff: "اطلب بيانات الدخول من الموظفين",
    reviewTitle: "تقييم Google",
    reviewDetail: "شاركنا تجربتك",
    loyaltyFallback: "بطاقة الولاء",
    getCard: "احصل على بطاقتك",
    rewardAfter: (stamps, reward) => `${reward} عند جمع ${stamps} أختام`,
    rewardReady: "مكافأتك جاهزة، اعرض بطاقتك عند الصندوق",
    progress: (stamps, goal) => `الأختام ${stamps} من ${goal}`,
  },
  en: {
    services: "Guest services",
    openInMaps: "Open in Google Maps",
    menuTitle: "Menu",
    menuDetail: "See what's on",
    wifiTitle: "Wi-Fi",
    wifiReady: "Join the guest network",
    wifiAskStaff: "Ask staff for access",
    reviewTitle: "Google review",
    reviewDetail: "Share your visit",
    loyaltyFallback: "Loyalty card",
    getCard: "Get your card",
    rewardAfter: (stamps, reward) => `${reward} after ${stamps} stamps`,
    rewardReady: "Reward ready — show your card at the counter",
    progress: (stamps, goal) => `${stamps} of ${goal} stamps`,
  },
  ru: {
    services: "Услуги для гостей",
    openInMaps: "Открыть в Google Картах",
    menuTitle: "Меню",
    menuDetail: "Посмотрите, что у нас есть",
    wifiTitle: "Wi-Fi",
    wifiReady: "Подключитесь к гостевой сети",
    wifiAskStaff: "Спросите у персонала",
    reviewTitle: "Отзыв в Google",
    reviewDetail: "Поделитесь впечатлениями",
    loyaltyFallback: "Карта лояльности",
    getCard: "Получить карту",
    rewardAfter: (stamps, reward) => `${reward} после ${stamps} отметок`,
    rewardReady: "Награда ждёт — покажите карту на кассе",
    progress: (stamps, goal) => `${stamps} из ${goal} отметок`,
  },
  uk: {
    services: "Послуги для гостей",
    openInMaps: "Відкрити в Google Картах",
    menuTitle: "Меню",
    menuDetail: "Подивіться, що в нас є",
    wifiTitle: "Wi-Fi",
    wifiReady: "Приєднайтеся до гостьової мережі",
    wifiAskStaff: "Запитайте в персоналу",
    reviewTitle: "Відгук у Google",
    reviewDetail: "Поділіться враженнями",
    loyaltyFallback: "Картка лояльності",
    getCard: "Отримати картку",
    rewardAfter: (stamps, reward) => `${reward} після ${stamps} штампів`,
    rewardReady: "Винагорода чекає — покажіть картку на касі",
    progress: (stamps, goal) => `${stamps} із ${goal} штампів`,
  },
};
