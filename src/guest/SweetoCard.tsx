import { useId, useState, type ReactNode } from "react";
import { Gift, RotateCcw, ScanLine } from "papu-guest-icons";
import { GuestMotion } from "./GuestMotion";
import { useVenue } from "./VenueContext";
import { PapayaMark } from "./PapayaMark";
import type { Language } from "./catalog";
import "./sweeto-card.css";

const words = {
  pl: {
    title: "Karta na pieczątki",
    stamps: "Pieczątki",
    ready: "Nagroda do odbioru",
    empty: "Zbierz komplet pieczątek",
    saved: "Zapisane pieczątki",
    back: "Pokaż przy kasie",
    front: "Pokaż pieczątki",
    code: "Numer karty",
    remaining: (n: number, unit: string) => `${n} ${unit} do nagrody`,
    units: ["pieczątka", "pieczątki", "pieczątek"],
  },
  ar: {
    title: "بطاقة الأختام",
    stamps: "الأختام",
    ready: "مكافأتك جاهزة للاستلام",
    empty: "اجمع أختامك",
    saved: "آخر رصيد محفوظ",
    back: "اعرض الرمز عند الدفع",
    front: "اعرض الأختام",
    code: "رقم البطاقة",
    remaining: (n: number, unit: string) =>
      n === 1
        ? "بقي ختم واحد للمكافأة"
        : n === 2
          ? "بقي ختمان للمكافأة"
          : `بقي للمكافأة ${n} ${unit}`,
    units: ["ختم", "أختام", "ختمًا"],
  },
  en: {
    title: "Stamp card",
    stamps: "Stamps",
    ready: "Reward ready to claim",
    empty: "Collect your stamps",
    saved: "Last saved stamps",
    back: "Show at checkout",
    front: "Show stamps",
    code: "Card number",
    remaining: (n: number, unit: string) => `${n} ${unit} to your reward`,
    units: ["stamp", "stamps", "stamps"],
  },
  ru: {
    title: "Карта отметок",
    stamps: "Отметки",
    ready: "Награда готова",
    empty: "Соберите все отметки",
    saved: "Сохранённые отметки",
    back: "Показать на кассе",
    front: "Показать отметки",
    code: "Номер карты",
    remaining: (n: number, unit: string) => `Ещё ${n} ${unit} до награды`,
    units: ["отметка", "отметки", "отметок"],
  },
  uk: {
    title: "Картка зі штампами",
    stamps: "Штампи",
    ready: "Винагорода готова",
    empty: "Зберіть усі штампи",
    saved: "Збережені штампи",
    back: "Показати на касі",
    front: "Показати штампи",
    code: "Номер картки",
    remaining: (n: number, unit: string) => `До винагороди ще ${n} ${unit}`,
    units: ["штамп", "штампи", "штампів"],
  },
};

interface FaceProps {
  language: Language;
  stamps: number;
  goal: number;
  unissued?: boolean;
  stale?: boolean;
  earnedKey?: string;
}

export const SweetoCardFace = ({
  language,
  stamps,
  goal,
  stale,
  unissued,
  earnedKey,
}: FaceProps) => {
  const { venue } = useVenue();
  const t = words[language];
  const remaining = Math.max(0, goal - stamps);
  const plural = new Intl.PluralRules(language).select(remaining);
  const unit = t.units[plural === "one" ? 0 : plural === "few" ? 1 : 2];
  const summary = stale
    ? t.saved
    : unissued
      ? t.empty
      : remaining
        ? t.remaining(remaining, unit)
        : t.ready;
  const logo = venue.logoWhiteUrl || venue.logoUrl;
  return (
    <div className="sweeto-physical-card">
      <div className="sweeto-card-print">
        <PapayaMark className="sweeto-card-engraving" />
        <div className="sweeto-card-brand">
          {logo ? <img src={logo} alt={venue.name} /> : <strong>{venue.name}</strong>}
        </div>
        <div className="sweeto-card-balance" role="status" aria-atomic="true">
          <span className="sweeto-sr-only">{t.stamps} </span>
          <strong>
            {stamps} <small>/ {goal}</small>
          </strong>
          <span>{summary}</span>
        </div>
      </div>
      <ol className="sweeto-card-impressions" aria-hidden="true">
        {Array.from({ length: goal }, (_, i) => (
          <li
            key={i}
            data-earned={i < stamps || undefined}
            data-final={i === goal - 1 || undefined}
          >
            {i < stamps ? (
              <GuestMotion playKey={i === stamps - 1 ? earnedKey : undefined} />
            ) : i === goal - 1 ? (
              <Gift strokeWidth={1.7} />
            ) : (
              i + 1
            )}
            {i === goal - 1 && stamps === goal && !stale && (
              <span
                key={earnedKey}
                className="sweeto-reward-foil"
                data-arrived={earnedKey ? true : undefined}
              />
            )}
          </li>
        ))}
      </ol>
    </div>
  );
};

export const SweetoMemberCard = ({
  code,
  qr,
  initiallyAtCounter = false,
  earnedRevision,
  ...face
}: FaceProps & {
  code: string;
  qr: ReactNode;
  initiallyAtCounter?: boolean;
  earnedRevision?: string;
}) => {
  const [side, setSide] = useState({
    checkout: initiallyAtCounter,
    earnedRevision,
  });
  const atCounter = side.checkout && side.earnedRevision === earnedRevision;
  const [hasTurned, setHasTurned] = useState(false);
  const id = useId();
  const { venue } = useVenue();
  const t = words[face.language];
  return (
    <div className="sweeto-card-holder">
      <div id={id} className="sweeto-card-stage">
        <div className="sweeto-card-turn" data-checkout={atCounter || undefined}>
          <div className="sweeto-card-panel" inert={atCounter} aria-hidden={atCounter}>
            <SweetoCardFace
              {...face}
              earnedKey={
                hasTurned && side.earnedRevision === earnedRevision ? undefined : face.earnedKey
              }
            />
          </div>
          <div
            className="sweeto-card-panel sweeto-card-reverse"
            inert={!atCounter}
            aria-hidden={!atCounter}
          >
            <div className="sweeto-code-side">
              <div className="sweeto-code-identity">
                {venue.logoWhiteUrl || venue.logoUrl ? (
                  <img src={venue.logoWhiteUrl || venue.logoUrl} alt={venue.name} />
                ) : (
                  <span>{venue.name}</span>
                )}

                <strong>{t.back}</strong>
                <span>
                  {t.code}
                  <bdi>{code}</bdi>
                </span>
              </div>
              <div className="sweeto-code-window">{qr}</div>
            </div>
          </div>
        </div>
      </div>
      <button
        type="button"
        className="sweeto-turn-button"
        aria-controls={id}
        onClick={() => {
          setHasTurned(true);
          setSide({ checkout: !atCounter, earnedRevision });
        }}
      >
        {atCounter ? t.front : t.back}
        {atCounter ? (
          <RotateCcw aria-hidden="true" size={20} />
        ) : (
          <ScanLine aria-hidden="true" size={20} />
        )}
      </button>
    </div>
  );
};
