import { useEffect, useState } from "react";
import { guestRequest } from "./api";
import type { Language } from "./catalog";
import type { WifiSettings } from "./wifiPayload";

// The Wi-Fi tile. A web page can't join a network itself (no browser allows
// it), so a tap copies the password and says which network to pick; the
// note it shows is the whole experience, with no separate page.

const notes = {
  en: {
    copied: (ssid: string) => `Password copied. Join “${ssid}” in Settings → Wi-Fi and paste it.`,
    open: (ssid: string) => `Join “${ssid}” in Settings → Wi-Fi. No password needed.`,
    manual: (ssid: string, password: string) => `Join “${ssid}” with the password ${password}`,
    unavailable: "Ask the team for the guest Wi-Fi.",
  },
  pl: {
    copied: (ssid: string) =>
      `Hasło skopiowane. Wybierz „${ssid}” w Ustawieniach → Wi-Fi i wklej je.`,
    open: (ssid: string) => `Wybierz „${ssid}” w Ustawieniach → Wi-Fi. Bez hasła.`,
    manual: (ssid: string, password: string) => `Połącz się z „${ssid}”, hasło: ${password}`,
    unavailable: "Zapytaj obsługę o Wi-Fi dla gości.",
  },
  ru: {
    copied: (ssid: string) =>
      `Пароль скопирован. Выберите «${ssid}» в Настройках → Wi-Fi и вставьте его.`,
    open: (ssid: string) => `Выберите «${ssid}» в Настройках → Wi-Fi. Пароль не нужен.`,
    manual: (ssid: string, password: string) => `Подключитесь к «${ssid}», пароль: ${password}`,
    unavailable: "Уточните гостевой Wi-Fi у сотрудников.",
  },
  uk: {
    copied: (ssid: string) =>
      `Пароль скопійовано. Виберіть «${ssid}» у Параметрах → Wi-Fi і вставте його.`,
    open: (ssid: string) => `Виберіть «${ssid}» у Параметрах → Wi-Fi. Пароль не потрібен.`,
    manual: (ssid: string, password: string) => `Підключіться до «${ssid}», пароль: ${password}`,
    unavailable: "Запитайте в персоналу про гостьовий Wi-Fi.",
  },
} satisfies Record<Language, object>;

/** Loads the venue's guest network (when it has one) and joins it on a tap. */
export const useWifiJoin = (apiBase: string | null, enabled: boolean, language: Language) => {
  const [wifi, setWifi] = useState<WifiSettings | null>(null);
  const [note, setNote] = useState<{ text: string; key: number } | null>(null);

  useEffect(() => {
    if (!apiBase || !enabled) return;
    const controller = new AbortController();
    void guestRequest<{ wifi: WifiSettings | null }>(`${apiBase}/venue/wifi`, {
      signal: controller.signal,
    })
      .then(({ wifi: next }) => !controller.signal.aborted && setWifi(next))
      .catch(() => undefined);
    return () => controller.abort();
  }, [apiBase, enabled]);

  useEffect(() => {
    if (!note) return;
    const id = window.setTimeout(() => setNote(null), 7000);
    return () => window.clearTimeout(id);
  }, [note]);

  const join = async () => {
    const text = notes[language];
    const show = (message: string) => setNote({ text: message, key: Date.now() });
    if (!wifi) return show(text.unavailable);
    if (wifi.security === "nopass") return show(text.open(wifi.ssid));
    try {
      await navigator.clipboard.writeText(wifi.password);
      show(text.copied(wifi.ssid));
    } catch {
      show(text.manual(wifi.ssid, wifi.password));
    }
  };

  return { ssid: wifi?.ssid ?? null, note, dismiss: () => setNote(null), join };
};
