import { useState } from "react";
import { Check, Send } from "papu-guest-icons";
import { SuggestionBox } from "./GuestMotion";
import type { Language } from "./catalog";
import { guestRequest } from "./api";
import { GuestLink, useVenue } from "./VenueContext";

export const feedbackCopy = (language: Language) => {
  const t = (pl: string, en: string, uk: string, ru: string, ar: string) =>
    ({ pl, ar, en, uk, ru })[language];
  return {
    title: t("Masz pomysł?", "Any ideas?", "Маєте ідею?", "Есть идея?", "لديك اقتراح؟"),
    body: t(
      "Co możemy poprawić? Wiadomość zobaczy tylko zespół lokalu.",
      "What could we improve? Only the venue team will see your note.",
      "Що ми можемо покращити? Повідомлення побачить лише команда закладу.",
      "Что можно улучшить? Сообщение увидит только команда заведения.",
      "كيف يمكننا التحسين؟ فريق المكان وحده سيطّلع على رسالتك.",
    ),
    placeholder: t(
      "Twoja sugestia",
      "Your suggestion",
      "Ваша пропозиція",
      "Ваше предложение",
      "اكتب اقتراحك",
    ),
    sending: t("Wysyłanie…", "Sending…", "Надсилання…", "Отправка…", "جارٍ الإرسال…"),
    send: t("Wyślij sugestię", "Send feedback", "Надіслати", "Отправить", "أرسل اقتراحك"),
    done: t("Gotowe", "Done", "Готово", "Готово", "تم"),
    thanks: t("Dziękujemy!", "Thank you!", "Дякуємо!", "Спасибо!", "شكراً لك!"),
    received: t(
      "Twoja wiadomość trafiła do zespołu.",
      "The team received your message.",
      "Команда отримала ваше повідомлення.",
      "Команда получила ваше сообщение.",
      "وصلت رسالتك إلى الفريق.",
    ),
    error: t(
      "Nie udało się wysłać. Spróbuj ponownie.",
      "Couldn’t send. Please try again.",
      "Не вдалося надіслати. Спробуйте ще раз.",
      "Не удалось отправить. Повторите попытку.",
      "تعذّر الإرسال. حاول مجدداً.",
    ),
  };
};
export const Feedback = ({ language }: { language: Language }) => {
  const t = feedbackCopy(language);
  const { apiBase } = useVenue();
  const [value, setValue] = useState("");
  const [state, setState] = useState<"editing" | "sending" | "sent" | "failed">("editing");
  const sent = state === "sent";
  const busy = state === "sending";
  return (
    <section className="guest-note" data-state={state}>
      <SuggestionBox sent={sent} />
      <div role="status">
        <h2>{sent ? t.thanks : t.title}</h2>
        <p id="note-intro">{sent ? t.received : t.body}</p>
      </div>
      {sent ? (
        <GuestLink view="home" className="sweeto-button">
          {t.done}
          <Check size={18} />
        </GuestLink>
      ) : (
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy || !value.trim()) return;
            setState("sending");
            try {
              await guestRequest(apiBase + "/venue/feedback", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message: value.trim() }),
              });
              setState("sent");
              setValue("");
            } catch {
              setState("failed");
            }
          }}
        >
          <div className="note-field">
            <textarea
              required
              rows={4}
              aria-label={t.placeholder}
              aria-describedby="note-intro"
              placeholder={t.placeholder}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              disabled={busy}
              maxLength={1000}
            />
            <small>{value.length} / 1000</small>
          </div>
          {state === "failed" && <p role="alert">{t.error}</p>}
          <button type="submit" className="sweeto-button" disabled={busy || !value.trim()}>
            {busy ? t.sending : t.send}
            <Send size={18} />
          </button>
        </form>
      )}
    </section>
  );
};
