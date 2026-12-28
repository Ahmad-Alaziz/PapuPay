import { CardSkeleton } from "./GuestSkeleton";
import { useEffect, useId, useRef, useState } from "react";
import { ArrowRight, RefreshCw } from "papu-guest-icons";
import type { Language } from "./catalog";
import { guestRequest, type LoyaltyCard } from "./api";
import { useVenue } from "./VenueContext";
import "./restore.css";

const copy = {
  pl: {
    loading: "Sprawdzamy kartę…",
    code: "Kod karty",
    stamps: "pieczątek",
    open: "Otwórz moją kartę",
    keepCurrent: "Zachowaj obecną kartę",
    invalid: "Ten link już nie działa",
    invalidBody: "Otwórz link z najnowszej karty w Portfelu lub poproś obsługę o pomoc.",
    error: "Nie udało się połączyć. Spróbuj ponownie.",
    retry: "Spróbuj ponownie",
    replace: "W tej przeglądarce masz inną kartę. Po otwarciu przełączymy się na kartę poniżej.",
  },
  ar: {
    loading: "جارٍ التحقّق من بطاقتك…",
    code: "رمز البطاقة",
    stamps: "أختام",
    open: "افتح بطاقتي",
    keepCurrent: "احتفظ بالبطاقة الحالية",
    invalid: "انتهت صلاحية الرابط",
    invalidBody: "افتح رابط أحدث بطاقة في المحفظة أو اطلب المساعدة من الفريق.",
    error: "تعذّر الاتصال. حاول مجدداً.",
    retry: "حاول مجدداً",
    replace: "توجد بطاقة مختلفة في هذا المتصفح. ستنتقل إلى البطاقة أدناه إذا فتحتها.",
  },
  en: {
    loading: "Checking your card…",
    code: "Card code",
    stamps: "stamps",
    open: "Open my card",
    keepCurrent: "Keep current card",
    invalid: "This link has expired",
    invalidBody: "Open the link in your latest Wallet pass or ask the team for help.",
    error: "Couldn’t connect. Please try again.",
    retry: "Try again",
    replace: "This browser has a different card. Opening this card will switch to the one below.",
  },
  ru: {
    loading: "Проверяем карту…",
    code: "Код карты",
    stamps: "отметок",
    open: "Открыть мою карту",
    keepCurrent: "Оставить текущую карту",
    invalid: "Эта ссылка больше не действует",
    invalidBody: "Откройте ссылку в последней версии карты в Wallet или обратитесь к сотруднику.",
    error: "Не удалось подключиться. Попробуйте ещё раз.",
    retry: "Попробовать снова",
    replace:
      "В этом браузере сохранена другая карта. После открытия мы переключимся на карту ниже.",
  },
  uk: {
    loading: "Перевіряємо картку…",
    code: "Код картки",
    stamps: "штампів",
    open: "Відкрити мою картку",
    keepCurrent: "Залишити поточну картку",
    invalid: "Термін дії посилання минув",
    invalidBody:
      "Відкрийте посилання в останній версії картки у Wallet або зверніться до персоналу.",
    error: "Не вдалося підключитися. Спробуйте ще раз.",
    retry: "Спробувати ще раз",
    replace:
      "У цьому браузері збережено іншу картку. Якщо продовжити, відкриється картка, показана нижче.",
  },
};
interface Preview {
  code: string;
  stamps: number;
  goal: number;
}
type RestoreCheck =
  | { status: "loading" | "invalid" | "error" }
  | { status: "ready"; preview: Preview; currentCode?: string };

const invalidStatus = (status: number) => {
  return [400, 401, 403, 404, 410].includes(status);
};

export const checkRestore = async (
  apiBase: string,
  token: string,
  signal: AbortSignal,
): Promise<RestoreCheck> => {
  const [target, session] = await Promise.allSettled([
    fetch(`${apiBase}/loyalty/restore/preview`, {
      method: "POST",
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
      cache: "no-store",
      credentials: "same-origin",
      signal,
    }),
    guestRequest<{ card: LoyaltyCard | null }>(`${apiBase}/loyalty/card`, {
      signal,
    }),
  ]);

  if (target.status === "fulfilled" && invalidStatus(target.value.status)) {
    return { status: "invalid" };
  }
  if (target.status !== "fulfilled" || !target.value.ok || session.status !== "fulfilled") {
    return { status: "error" };
  }
  const preview: Preview = await target.value.json();
  if (
    !preview ||
    typeof preview.code !== "string" ||
    !/^[A-Z0-9]{8}$/.test(preview.code) ||
    !Number.isSafeInteger(preview.goal) ||
    preview.goal < 1 ||
    !Number.isSafeInteger(preview.stamps) ||
    preview.stamps < 0 ||
    preview.stamps > preview.goal
  )
    return { status: "error" };
  if (
    !session.value ||
    !("card" in session.value) ||
    (session.value.card !== null && !/^[A-Z0-9]{8}$/.test(session.value.card?.code ?? ""))
  )
    return { status: "error" };
  return { status: "ready", preview, currentCode: session.value.card?.code };
};

interface CardSummaryProps {
  preview: Preview;
  language: Language;
}

const CardSummary = ({ preview, language }: CardSummaryProps) => {
  const t = copy[language];
  return (
    <dl className="papu-restore-summary">
      <div>
        <dt>{t.code}</dt>
        <dd>
          <bdi>{preview.code}</bdi>
        </dd>
      </div>
      <div>
        <dt>{t.stamps}</dt>
        <dd>
          {preview.stamps} / {preview.goal}
        </dd>
      </div>
    </dl>
  );
};

type ReadyCheck = Extract<RestoreCheck, { status: "ready" }>;

export const openMembership = async (
  apiBase: string,
  token: string,
  checked: ReadyCheck,
  signal: AbortSignal,
) => {
  if (checked.currentCode === checked.preview.code) return;
  const response = await fetch(`${apiBase}/loyalty/restore`, {
    method: "POST",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, expectedCurrentCode: checked.currentCode ?? null }),
    cache: "no-store",
    credentials: "same-origin",
    signal,
  });
  if (invalidStatus(response.status)) throw new Error("invalid");
  if (!response.ok) throw new Error(response.status === 409 ? "session_changed" : "unavailable");
  const result: { card?: LoyaltyCard } = await response.json();
  if (result.card?.code !== checked.preview.code) throw new Error("unavailable");
  const session = await guestRequest<{ card: LoyaltyCard | null }>(`${apiBase}/loyalty/card`, {
    signal,
  });
  if (session.card?.code !== checked.preview.code) throw new Error("unavailable");
};

export interface RestoreCardProps {
  language: Language;
  token: string;
  onRestored: () => void;
}

export const RestoreCard = ({ language, token, onRestored }: RestoreCardProps) => {
  const { apiBase } = useVenue();
  const [attempt, setAttempt] = useState(0);
  const [approvedCode, setApprovedCode] = useState<string | null>(null);
  const [check, setCheck] = useState<RestoreCheck>({ status: "loading" });
  const onSuccess = useRef(onRestored);
  const heading = useId();
  const t = copy[language];
  useEffect(() => {
    onSuccess.current = onRestored;
  }, [onRestored]);

  useEffect(() => {
    if (!token) {
      // Each recovery link is checked afresh: no token means an invalid link.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCheck({ status: "invalid" });
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    setCheck({ status: "loading" });
    const enter = async () => {
      try {
        const checked = await checkRestore(apiBase, token, signal);
        if (signal.aborted) return;
        if (
          checked.status !== "ready" ||
          (checked.currentCode &&
            checked.currentCode !== checked.preview.code &&
            checked.currentCode !== approvedCode)
        ) {
          setCheck(checked);
          return;
        }
        await openMembership(apiBase, token, checked, signal);
        if (!signal.aborted) onSuccess.current();
      } catch (error) {
        if (signal.aborted) return;
        if (error instanceof Error && error.message === "session_changed") {
          // Membership changed in another tab. Read the new identity before offering a switch.
          setApprovedCode(null);
          setAttempt((n) => n + 1);
        } else
          setCheck({
            status: error instanceof Error && error.message === "invalid" ? "invalid" : "error",
          });
      }
    };
    void enter();
    return () => controller.abort();
  }, [apiBase, token, attempt, approvedCode]);

  if (check.status === "loading")
    return (
      <div className="venue-skeleton-loyalty" role="status">
        <span className="sweeto-sr-only">{t.loading}</span>
        <CardSkeleton />
      </div>
    );
  return (
    <section className="papu-restore" aria-labelledby={heading}>
      {check.status === "invalid" ? (
        <>
          <h2 id={heading}>{t.invalid}</h2>
          <p>{t.invalidBody}</p>
        </>
      ) : check.status === "ready" ? (
        <>
          <h2 id={heading}>{t.open}</h2>
          <p>{t.replace}</p>
          <CardSummary preview={check.preview} language={language} />
          <button
            className="sweeto-button"
            type="button"
            onClick={() => setApprovedCode(check.currentCode ?? null)}
          >
            {t.open}
            <ArrowRight size={18} aria-hidden="true" />
          </button>
          <button className="papu-restore-keep" type="button" onClick={onRestored}>
            {t.keepCurrent}
          </button>
        </>
      ) : (
        <>
          <p role="alert" id={heading}>
            {t.error}
          </p>
          <button
            className="sweeto-button"
            type="button"
            onClick={() => {
              setApprovedCode(null);
              setAttempt((n) => n + 1);
            }}
          >
            {t.retry}
            <RefreshCw size={18} aria-hidden="true" />
          </button>
        </>
      )}
    </section>
  );
};
