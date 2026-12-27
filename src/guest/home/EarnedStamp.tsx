"use client";

import { useState } from "react";
import { Check } from "papu-guest-icons";
import { stampGlyph, type StampIcon } from "./stamp-icons";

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

export const EarnedStamp = ({ icon, logoUrl }: EarnedStampProps) => {
  return icon === "logo" ? <CardLogo logoUrl={logoUrl} /> : stampGlyph(icon, 19);
};
