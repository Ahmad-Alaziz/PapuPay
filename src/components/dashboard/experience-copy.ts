import type { DashboardLocale } from "@/merchant/i18n/config";

export const experienceCopy = (locale: DashboardLocale) => {
  const t = (pl: string, en: string, uk: string, ru: string) => ({ pl, en, uk, ru })[locale];
  return {
    title: t("Widok gościa", "Guest experience", "Вигляд для гостей", "Экран гостя"),
    intro: t(
      "Wybierz, co goście zobaczą po zeskanowaniu kodu. Wi-Fi pojawi się po dodaniu sieci lub linku.",
      "Choose what guests see after scanning. Wi-Fi appears once you add a network or link.",
      "Виберіть, що побачать гості після сканування. Wi-Fi з’явиться після додавання мережі або посилання.",
      "Выберите, что увидят гости после сканирования. Wi-Fi появится после добавления сети или ссылки.",
    ),
    inbox: t("Sugestie gości", "Private feedback", "Пропозиції гостей", "Предложения гостей"),
    empty: t(
      "Tutaj zobaczysz wiadomości od gości.",
      "Messages from guests will appear here.",
      "Тут з’являться повідомлення гостей.",
      "Здесь появятся сообщения гостей.",
    ),
    older: t("Starsze", "Older", "Старіші", "Старые"),
    newer: t("Nowsze", "Newer", "Новіші", "Новые"),
    photo: t("Zdjęcie główne", "Cover photo", "Головне фото", "Главное фото"),
    full: t("Pełne zdjęcie", "Full photo", "Повне фото", "На весь екран"),
    cutout: t("PNG bez tła", "Transparent PNG", "Прозорий PNG", "Прозрачный PNG"),
    portal: t(
      "Link do Wi-Fi (opcjonalnie)",
      "Wi-Fi portal link (optional)",
      "Посилання на Wi-Fi (за бажанням)",
      "Ссылка на Wi-Fi (необязательно)",
    ),
    portalHint: t(
      "Link HTTPS otwiera się zamiast danych sieci.",
      "An HTTPS link opens in place of the network details.",
      "HTTPS-посилання відкриється замість даних мережі.",
      "HTTPS-ссылка откроется вместо данных сети.",
    ),
    dishes: t("Dania ze zdjęciami", "Photo menu", "Страви з фото", "Блюда с фото"),
    dishesHint: t(
      "Goście zobaczą te pozycje przed menu PDF. Dodawaj tylko potwierdzone informacje o alergenach.",
      "Guests see these dishes before the PDF. Only include verified allergen information.",
      "Гості побачать страви перед PDF. Додавайте лише перевірені дані про алергени.",
      "Гости увидят блюда перед PDF. Добавляйте только проверенные данные об аллергенах.",
    ),
    add: t("Dodaj pozycję", "Add dish", "Додати страву", "Добавить блюдо"),
    name: t("Nazwa", "Name", "Назва", "Название"),
    description: t("Opis", "Description", "Опис", "Описание"),
    allergens: t("Alergeny", "Allergens", "Алергени", "Аллергены"),
    save: t("Zapisz zmiany", "Save changes", "Зберегти зміни", "Сохранить изменения"),
    success: t("Zapisano", "Saved", "Збережено", "Сохранено"),
    failed: t(
      "Sprawdź dane i spróbuj ponownie.",
      "Check the fields and try again.",
      "Перевірте дані та спробуйте ще раз.",
      "Проверьте данные и повторите попытку.",
    ),
  };
};
