import { ChevronDown, Globe2 } from "lucide-react";
import type { Language } from "@/guest/catalog";

interface LanguagePillProps {
  language: Language;
}

/** The guest app's language switcher, as a picture of it (not interactive). */
export const LanguagePill = ({ language }: LanguagePillProps) => {
  return (
    <span className="papu-language">
      <Globe2 size={16} aria-hidden="true" />
      <span>{language.toUpperCase()}</span>
      <ChevronDown size={13} aria-hidden="true" />
    </span>
  );
};
