import { useState } from "react";
import { Send, Check, Sparkles } from "papu-guest-icons";
import type { Language } from "./catalog";
import { guestRequest } from "./api";
import { useVenue } from "./VenueContext";

export const feedbackCopy = (language: Language) => {
  const t = (pl: string, en: string, uk: string, ru: string) => ({ pl, en, uk, ru })[language];
  return {
    title: t("Masz pomysł?", "Any ideas?", "Маєте ідею?", "Есть идея?"),
    body: t(
      "Co możemy poprawić? Wiadomość zobaczy tylko zespół lokalu.",
      "What could we improve? Only the venue team will see your note.",
      "Що ми можемо покращити? Повідомлення побачить лише команда закладу.",
      "Что можно улучшить? Сообщение увидит только команда заведения.",
    ),
    send: t("Wyślij sugestię", "Send feedback", "Надіслати", "Отправить"),
    thanks: t("Dziękujemy!", "Thank you!", "Дякуємо!", "Спасибо!"),
    received: t(
      "Twoja wiadomość trafiła do zespołu.",
      "The team received your message.",
      "Команда отримала ваше повідомлення.",
      "Команда получила ваше сообщение.",
    ),
    error: t(
      "Nie udało się wysłać. Spróbuj ponownie.",
      "Couldn’t send. Please try again.",
      "Не вдалося надіслати. Спробуйте ще раз.",
      "Не удалось отправить. Повторите попытку.",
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
      <div className="note-art" aria-hidden>
        <Sparkles />
        <span>{sent ? <Check /> : <Send />}</span>
        <Sparkles />
      </div>
      <div role="status">
        <h2>{sent ? t.thanks : t.title}</h2>
        <p id="note-intro">{sent ? t.received : t.body}</p>
      </div>
      {!sent && (
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy || !value.trim()) return;
            setState("sending");
            try {
              await Promise.all([
                guestRequest(apiBase + "/venue/feedback", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ message: value.trim() }),
                }),
                new Promise((resolve) => setTimeout(resolve, 480)),
              ]);
              setState("sent");
              setValue("");
            } catch {
              setState("failed");
            }
          }}
        >
          <textarea
            required
            rows={5}
            aria-labelledby="note-intro"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            disabled={busy}
            maxLength={1000}
          />
          <small>{value.length} / 1000</small>
          {state === "failed" && <p role="alert">{t.error}</p>}
          <button type="submit" className="sweeto-button" disabled={busy || !value.trim()}>
            {t.send}
            <Send size={18} />
          </button>
        </form>
      )}
    </section>
  );
};
