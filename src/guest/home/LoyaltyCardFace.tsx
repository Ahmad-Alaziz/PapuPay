"use client";

import { useState } from "react";
import { ArrowRight, Check, Gift } from "papu-guest-icons";
import type { Language } from "../catalog";
import { homeCopy } from "./copy";
import { stampGlyph, type StampIcon } from "./stamp-icons";
import "./loyalty-card-face.css";

// Up to this many stamps show as circles (in two rows past five); bigger goals show a bar.
const maxCircles = 10;
const oneRow = 5;

export interface LoyaltyCardFaceProps {
  language: Language;
  venueName: string;
  logoUrl?: string | null;
  /** The programme's name from the dashboard ("Aroma Coffee Club"). */
  programName?: string | null;
  /** What the guest earns ("a free coffee"). */
  reward?: string | null;
  goal: number;
  /** Null before the guest has a card: the face then invites them to get one. */
  stamps: number | null;
  rewardAvailable?: boolean;
  /** Changes when a new stamp lands, to animate the newest one. */
  freshKey?: string | number;
  /** Shows "Get your card" before the guest has one (off where a join button follows). */
  invite?: boolean;
  /** What an earned stamp shows (the merchant's choice); the finger heart by default. */
  stampIcon?: StampIcon;
}

interface CardLogoProps {
  logoUrl?: string | null;
}

/** The venue's logo as uploaded (transparency kept), or a check when it has none or fails. */
const CardLogo = ({ logoUrl }: CardLogoProps) => {
  const [failed, setFailed] = useState(false);
  return logoUrl && !failed ? (
    <img src={logoUrl} alt="" draggable={false} onError={() => setFailed(true)} />
  ) : (
    <Check size={16} strokeWidth={2.4} />
  );
};

interface EarnedStampProps {
  icon: StampIcon;
  logoUrl?: string | null;
}

const EarnedStamp = ({ icon, logoUrl }: EarnedStampProps) => {
  return icon === "logo" ? <CardLogo logoUrl={logoUrl} /> : stampGlyph(icon, 19);
};

/** The loyalty card, as it appears on the home screen, the card screen and the wallets. */
export const LoyaltyCardFace = ({
  language,
  venueName,
  logoUrl,
  programName,
  reward,
  goal,
  stamps,
  rewardAvailable = false,
  freshKey,
  invite = true,
  stampIcon = "finger-heart",
}: LoyaltyCardFaceProps) => {
  const t = homeCopy[language];
  const earned = Math.min(Math.max(stamps ?? 0, 0), goal);
  const title = programName?.trim() || venueName;
  const footer = rewardAvailable
    ? t.rewardReady
    : reward?.trim()
      ? t.rewardAfter(goal, reward.trim())
      : null;

  return (
    <div
      className="lcf"
      data-reward={rewardAvailable || undefined}
      data-empty={stamps === null || undefined}
    >
      <div className="lcf-head">
        <span className="lcf-logo" data-image={logoUrl ? "" : undefined} aria-hidden="true">
          <CardLogo logoUrl={logoUrl} />
        </span>
        <span className="lcf-names">
          <strong>{title}</strong>
          {/* The programme's own words are its name; this line always says what the card is. */}
          <span>Loyalty card</span>
        </span>
        {stamps === null ? (
          invite && (
            <span className="lcf-cta">
              {t.getCard}
              <ArrowRight size={14} strokeWidth={2.2} aria-hidden="true" />
            </span>
          )
        ) : (
          <span className="lcf-count" aria-label={t.progress(earned, goal)}>
            {earned}/{goal}
          </span>
        )}
      </div>

      {goal <= maxCircles ? (
        <ol
          className="lcf-stamps"
          data-rows={goal > oneRow ? 2 : 1}
          style={{
            gridTemplateColumns: `repeat(${goal > oneRow ? Math.ceil(goal / 2) : goal}, minmax(0, 1fr))`,
          }}
        >
          {Array.from({ length: goal }, (_, index) => {
            const isEarned = index < earned;
            const isLast = index === goal - 1;
            return (
              <li
                key={isEarned && index === earned - 1 ? `fresh-${freshKey}` : index}
                data-earned={isEarned || undefined}
                data-fresh={
                  (isEarned && index === earned - 1 && freshKey !== undefined) || undefined
                }
                aria-hidden="true"
              >
                {isEarned ? (
                  <EarnedStamp icon={stampIcon} logoUrl={logoUrl} />
                ) : isLast ? (
                  <Gift size={15} strokeWidth={1.9} />
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="lcf-progress" aria-hidden="true">
          <span style={{ width: `${(earned / goal) * 100}%` }} />
          <Gift size={15} strokeWidth={1.9} />
        </div>
      )}

      {footer && (
        <p className="lcf-footer">
          <Gift size={13} strokeWidth={2} aria-hidden="true" />
          <span>{footer}</span>
        </p>
      )}
    </div>
  );
};
