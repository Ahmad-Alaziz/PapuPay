import type { DashboardLocale } from "@/merchant/i18n/config";

export const experienceCopy = (locale: DashboardLocale) => {
  const t = (pl: string, en: string, uk: string, ru: string, ar: string) =>
    ({ pl, ar, en, uk, ru })[locale];
  return {
    title: t(
      "Widok gościa",
      "Guest experience",
      "Вигляд для гостей",
      "Экран гостя",
      "تجربة الضيوف",
    ),
    intro: t(
      "Wybierz, co goście zobaczą po zeskanowaniu kodu. Wi-Fi pojawi się po dodaniu sieci lub linku.",
      "Choose what guests see after scanning. Wi-Fi appears once you add a network or link.",
      "Виберіть, що побачать гості після сканування. Wi-Fi з’явиться після додавання мережі або посилання.",
      "Выберите, что увидят гости после сканирования. Wi-Fi появится после добавления сети или ссылки.",
      "اختر ما يراه ضيوفك بعد المسح. يظهر الواي فاي عند إضافة شبكة أو رابط.",
    ),
    inbox: t(
      "Sugestie gości",
      "Private feedback",
      "Пропозиції гостей",
      "Предложения гостей",
      "اقتراحات خاصة",
    ),
    empty: t(
      "Tutaj zobaczysz wiadomości od gości.",
      "Messages from guests will appear here.",
      "Тут з’являться повідомлення гостей.",
      "Здесь появятся сообщения гостей.",
      "ستظهر رسائل الضيوف هنا.",
    ),
    older: t("Starsze", "Older", "Старіші", "Старые", "الأقدم"),
    newer: t("Nowsze", "Newer", "Новіші", "Новые", "الأحدث"),
    photo: t("Zdjęcie główne", "Cover photo", "Головне фото", "Главное фото", "صورة الغلاف"),
    full: t("Pełne zdjęcie", "Full photo", "Повне фото", "На весь екран", "صورة كاملة"),
    cutout: t(
      "PNG bez tła",
      "Transparent PNG",
      "Прозорий PNG",
      "Прозрачный PNG",
      "صورة PNG بخلفية شفافة",
    ),
    portal: t(
      "Link do Wi-Fi (opcjonalnie)",
      "Wi-Fi portal link (optional)",
      "Посилання на Wi-Fi (за бажанням)",
      "Ссылка на Wi-Fi (необязательно)",
      "رابط بوابة الواي فاي (اختياري)",
    ),
    portalHint: t(
      "Link HTTPS otwiera się zamiast danych sieci.",
      "An HTTPS link opens in place of the network details.",
      "HTTPS-посилання відкриється замість даних мережі.",
      "HTTPS-ссылка откроется вместо данных сети.",
      "يفتح رابط HTTPS بدلاً من عرض بيانات الشبكة.",
    ),
    dishes: t("Dania ze zdjęciami", "Photo menu", "Страви з фото", "Блюда с фото", "قائمة بالصور"),
    dishesHint: t(
      "Goście zobaczą te pozycje przed menu PDF. Dodawaj tylko potwierdzone informacje o alergenach.",
      "Guests see these dishes before the PDF. Only include verified allergen information.",
      "Гості побачать страви перед PDF. Додавайте лише перевірені дані про алергени.",
      "Гости увидят блюда перед PDF. Добавляйте только проверенные данные об аллергенах.",
      "تظهر هذه الأطباق قبل ملف PDF. أضف فقط المعلومات المؤكدة عن مسببات الحساسية.",
    ),
    add: t("Dodaj pozycję", "Add dish", "Додати страву", "Добавить блюдо", "أضف طبقاً"),
    name: t("Nazwa", "Name", "Назва", "Название", "الاسم"),
    description: t("Opis", "Description", "Опис", "Описание", "الوصف"),
    allergens: t("Alergeny", "Allergens", "Алергени", "Аллергены", "مسببات الحساسية"),
    save: t(
      "Zapisz zmiany",
      "Save changes",
      "Зберегти зміни",
      "Сохранить изменения",
      "احفظ التغييرات",
    ),
    success: t("Zapisano", "Saved", "Збережено", "Сохранено", "تم الحفظ"),
    failed: t(
      "Sprawdź dane i spróbuj ponownie.",
      "Check the fields and try again.",
      "Перевірте дані та спробуйте ще раз.",
      "Проверьте данные и повторите попытку.",
      "راجع الحقول وحاول مجدداً.",
    ),
  };
};
