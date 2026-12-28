import { ArrowRight, CakeSlice, Gift, QrCode } from "papu-guest-icons";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { Language } from "./catalog";
import { guestRequest, isGuestServiceUnavailable, type LoyaltyCard } from "./api";
import { GuestLink, useVenue } from "./VenueContext";
import { SaveCard } from "./SaveCard";
import { WalletPocket } from "./WalletPocket";
import { AppleWalletLink, GoogleWalletButton } from "./WalletActions";
import {
  canOpenAppleWallet,
  readWalletAvailability,
  type WalletAvailability,
} from "./walletAvailability";
import { SweetoCardFace, SweetoMemberCard } from "./SweetoCard";
import "./guest-flow.css";
import "./wallet.css";

const QRCode = lazy(() => import("./QRCode").then(({ QRCode }) => ({ default: QRCode })));

const copy = {
  ar: {
    title: "احفظ بطاقتك",
    preview: "معاينة البطاقة",
    stamps: "الأختام",
    reward: "مكافأتك جاهزة",
    qr: "رمز QR لبطاقة الولاء عند الدفع",
    appleOtherDevice: "افتح البطاقة التي نزّلتها على آيفون أو ماك لإضافتها إلى محفظة Apple.",
    unavailable: "بطاقات المحفظة غير متاحة هنا. يمكنك عرض بطاقتك من المتصفح عند الصندوق.",
    browserOnly: "يمكنك جمع الأختام والمكافآت ببطاقتك في المتصفح.",
    requiresCard: "احصل على بطاقة الولاء أولاً ثم عُد لحفظها في محفظتك.",
    openCard: "افتح بطاقة الولاء",
    getCard: "احصل على بطاقتي",
    loading: "جارٍ التحقق من توفر المحفظة…",
    error: "تعذّر التحقق من توفر المحفظة. حاول بعد قليل.",
    serviceUnavailable: "بطاقات المحفظة غير متاحة مؤقتاً هنا.",
    retry: "حاول مجدداً",
  },
  en: {
    title: "Save your pass",
    preview: "Pass preview",
    stamps: "Stamps",
    reward: "Reward ready",
    qr: "Checkout QR code for your loyalty card",
    appleOtherDevice: "Open the downloaded pass on an iPhone or Mac to add it to Apple Wallet.",
    unavailable:
      "Wallet passes are unavailable at this venue. You can show your browser card at the counter.",
    browserOnly: "You can collect stamps and rewards with a card in your browser.",
    requiresCard: "Get your loyalty card first, then return here to save it to your wallet.",
    openCard: "Open loyalty card",
    getCard: "Get my card",
    loading: "Checking Wallet availability…",
    error: "Couldn’t check Wallet availability. Try again in a moment.",
    serviceUnavailable: "Wallet passes are temporarily unavailable at this venue.",
    retry: "Try again",
  },
  pl: {
    title: "Zapisz kartę",
    preview: "Podgląd karty",
    stamps: "Pieczątki",
    reward: "Nagroda do odbioru",
    qr: "Kod QR karty lojalnościowej do pokazania przy kasie",
    appleOtherDevice: "Otwórz pobraną kartę na iPhonie lub Macu, aby dodać ją do Portfela Apple.",
    unavailable:
      "Karty do portfela są niedostępne w tym lokalu. Możesz pokazać kartę z przeglądarki przy kasie.",
    browserOnly: "Zbieraj pieczątki i odbieraj nagrody z kartą w przeglądarce.",
    requiresCard:
      "Najpierw załóż kartę lojalnościową, a potem wróć tutaj, aby zapisać ją w portfelu.",
    openCard: "Otwórz kartę lojalnościową",
    getCard: "Załóż moją kartę",
    loading: "Sprawdzamy dostępność Portfela…",
    error: "Nie udało się sprawdzić dostępności Portfela. Spróbuj ponownie za chwilę.",
    serviceUnavailable: "Karty do Portfela są chwilowo niedostępne w tym lokalu.",
    retry: "Spróbuj ponownie",
  },
  ru: {
    title: "Сохраните карту",
    preview: "Предпросмотр карты",
    stamps: "Отметки",
    reward: "Награда готова",
    qr: "QR-код карты лояльности для предъявления на кассе",
    appleOtherDevice:
      "Откройте загруженную карту на iPhone или Mac, чтобы добавить её в Apple Wallet.",
    unavailable:
      "Сохранение в кошелёк недоступно в этом заведении. Вы можете показать карту из браузера на кассе.",
    browserOnly: "С картой в браузере можно собирать отметки и получать награды.",
    requiresCard:
      "Сначала получите карту лояльности, затем вернитесь сюда, чтобы сохранить её в кошельке.",
    openCard: "Открыть карту лояльности",
    getCard: "Получить карту",
    loading: "Проверяем доступность Wallet…",
    error: "Не удалось проверить доступность Wallet. Попробуйте ещё раз чуть позже.",
    serviceUnavailable: "Карты для Wallet временно недоступны в этом заведении.",
    retry: "Попробовать снова",
  },
  uk: {
    title: "Збережіть картку",
    preview: "Попередній перегляд картки",
    stamps: "Штампи",
    reward: "Винагорода готова",
    qr: "QR-код картки лояльності для каси",
    appleOtherDevice:
      "Відкрийте завантажену картку на iPhone або Mac, щоб додати її до Apple Wallet.",
    unavailable:
      "У цьому закладі картку не можна зберегти в гаманці. Покажіть на касі картку з браузера.",
    browserOnly: "З карткою в браузері можна збирати штампи й отримувати винагороди.",
    requiresCard:
      "Спочатку отримайте картку лояльності, потім поверніться сюди, щоб зберегти її в гаманці.",
    openCard: "Відкрити картку лояльності",
    getCard: "Отримати картку",
    loading: "Перевіряємо доступність Wallet…",
    error: "Не вдалося перевірити доступність Wallet. Спробуйте трохи згодом.",
    serviceUnavailable: "Картки для Wallet тимчасово недоступні в цьому закладі.",
    retry: "Спробувати ще раз",
  },
} satisfies Record<Language, object>;

export const Wallet = ({ language }: { language: Language }) => {
  const { venue, apiBase } = useVenue();
  const t = copy[language];
  const [wallet, setWallet] = useState<{
    apiBase: string;
    result: WalletAvailability | "loading" | "error" | "unavailable";
  }>();
  const [preview, setPreview] = useState<
    | {
        apiBase: string;
        card: LoyaltyCard | null;
      }
    | "failed"
  >();
  const [attempt, setAttempt] = useState(0);
  const [handoff, setHandoff] = useState(false);
  const handoffTimeout = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(handoffTimeout.current), []);

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setWallet({ apiBase, result: "loading" });

    void guestRequest<unknown>(`${apiBase}/loyalty/wallet`, { signal })
      .then((result) => {
        if (!signal.aborted)
          setWallet({
            apiBase,
            result: readWalletAvailability(result, apiBase),
          });
      })
      .catch((failure) => {
        if (!signal.aborted)
          setWallet({
            apiBase,
            result: isGuestServiceUnavailable(failure) ? "unavailable" : "error",
          });
      });
    void guestRequest<{ card: LoyaltyCard | null }>(`${apiBase}/loyalty/card`, {
      signal,
    })
      .then((result) => {
        if (!signal.aborted) setPreview({ apiBase, card: result.card });
      })
      .catch(() => {
        if (!signal.aborted) setPreview("failed");
      });

    return () => controller.abort();
  }, [apiBase, attempt]);

  const result = wallet?.apiBase === apiBase ? wallet.result : "loading";
  const providers = typeof result === "object" ? result : null;
  const status = typeof result === "string" ? result : result.status;
  const loaded = preview && preview !== "failed" && preview.apiBase === apiBase;
  const card = loaded ? preview.card : null;
  const appleDevice = canOpenAppleWallet(navigator.userAgent);
  const googleReady = providers?.googleStatus === "ready";
  const android = /Android/i.test(navigator.userAgent);
  const applePass = android ? null : providers?.passUrl;
  const canSave = Boolean(applePass) || googleReady;
  const requiresCard = status === "requires_card" || providers?.googleStatus === "requires_card";
  const cardNeeded = requiresCard || (!canSave && loaded && !card);
  const canRetry =
    !canSave &&
    !requiresCard &&
    (status === "error" || status === "unavailable" || providers?.googleStatus === "error");

  const showHandoff = () => {
    window.clearTimeout(handoffTimeout.current);
    setHandoff(true);
    handoffTimeout.current = window.setTimeout(() => setHandoff(false), 880);
  };

  return (
    <section className="sweeto-wallet papu-wallet" aria-labelledby="wallet-title">
      <header className="papu-flow-heading papu-wallet-heading">
        <h2 id="wallet-title">{t.title}</h2>
      </header>
      {!preview ? (
        <div className="guest-skeleton-pass" role="status">
          <span className="sweeto-sr-only">{t.loading}</span>
        </div>
      ) : preview === "failed" ? null : venue.id === "sweeto" ? (
        <div role="group" aria-label={t.preview}>
          {card ? (
            <SweetoMemberCard
              language={language}
              stamps={card.stamps}
              goal={card.goal}
              code={card.code}
              qr={
                <Suspense fallback={<span>{t.loading}</span>}>
                  <QRCode value={card.checkout} label={t.qr} />
                </Suspense>
              }
            />
          ) : (
            <SweetoCardFace
              language={language}
              stamps={0}
              goal={venue.loyalty?.stampsRequired ?? 6}
              unissued
            />
          )}
        </div>
      ) : (
        <div className="papu-wallet-stage" role="group" aria-label={t.preview}>
          <div className="papu-wallet-preview">
            <div className="papu-wallet-preview-brand">
              {venue.logoWhiteUrl ? (
                <img src={venue.logoWhiteUrl} alt={venue.name} />
              ) : (
                <strong>{venue.name}</strong>
              )}
            </div>
            {card && (
              <div className="papu-wallet-strip">
                {card.goal > 0 && card.goal <= 8 && (
                  <div className="papu-wallet-punches" aria-hidden="true">
                    {Array.from({ length: card.goal }, (_, index) => (
                      <span
                        key={index}
                        data-earned={index < card.stamps || undefined}
                        data-reward={index === card.goal - 1 || undefined}
                      >
                        {index === card.goal - 1 ? (
                          <Gift />
                        ) : index < card.stamps ? (
                          <CakeSlice />
                        ) : null}
                      </span>
                    ))}
                  </div>
                )}
                <p>
                  {card.rewardAvailable ? t.reward : `${t.stamps} ${card.stamps} / ${card.goal}`}
                </p>
              </div>
            )}
            <div className="papu-wallet-fields">
              {card ? (
                <div className="papu-wallet-barcode">
                  <Suspense
                    fallback={
                      <div className="papu-wallet-barcode-placeholder" aria-hidden="true" />
                    }
                  >
                    <QRCode key={card.checkout} value={card.checkout} label={t.qr} />
                  </Suspense>
                  <code>{card.code}</code>
                </div>
              ) : (
                <div className="papu-wallet-placeholder" aria-hidden="true">
                  <QrCode size={34} strokeWidth={1.35} />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {preview && status === "loading" && (
        <p className="sweeto-wallet-note" role="status">
          {t.loading}
        </p>
      )}
      {canRetry && (
        <>
          <p className="sweeto-wallet-note" role="alert">
            {status === "unavailable" ? t.serviceUnavailable : t.error}
          </p>
          <button
            className="sweeto-wallet-secondary"
            type="button"
            onClick={() => setAttempt((count) => count + 1)}
          >
            {t.retry}
          </button>
        </>
      )}
      {android && card && !googleReady && status !== "loading" ? (
        <SaveCard
          key={card.checkout}
          language={language}
          name={venue.name}
          code={card.code}
          checkout={card.checkout}
        />
      ) : canSave ? (
        <div className="papu-wallet-save">
          <WalletPocket handoff={handoff} />
          <div className="papu-wallet-actions">
            {applePass && (
              <AppleWalletLink
                language={language}
                passUrl={applePass}
                supported={appleDevice}
                onHandoff={showHandoff}
              />
            )}
            {googleReady && (
              <GoogleWalletButton
                key={`${apiBase}:${card?.checkout ?? ""}`}
                apiBase={apiBase}
                fallback={
                  card && (
                    <SaveCard
                      language={language}
                      name={venue.name}
                      code={card.code}
                      checkout={card.checkout}
                    />
                  )
                }
                language={language}
                onHandoff={showHandoff}
              />
            )}
          </div>
          {applePass && !appleDevice && <p className="sweeto-wallet-note">{t.appleOtherDevice}</p>}
        </div>
      ) : (
        !canRetry &&
        status !== "loading" && (
          <p className="sweeto-wallet-note">
            {requiresCard ? t.requiresCard : cardNeeded ? t.browserOnly : t.unavailable}
          </p>
        )
      )}
      {status !== "loading" && (!canSave || !card || venue.id !== "sweeto") && (
        <GuestLink
          view="card"
          className={
            canSave || canRetry ? "sweeto-wallet-secondary" : "sweeto-button sweeto-wallet-download"
          }
        >
          {cardNeeded ? t.getCard : t.openCard}
          <ArrowRight size={17} aria-hidden="true" />
        </GuestLink>
      )}
    </section>
  );
};
