import { ArrowUpRight } from "papu-guest-icons";
import type { Ref } from "react";
import type { MenuItem } from "@/guest-api/types";
import { formatMenuPrice, menuSections } from "@/lib/menu";
import type { Language } from "./catalog";
import { copy } from "./copy";
import "./menu-reader.css";

const soldOut = {
  pl: "Wyprzedane",
  en: "Sold out",
  uk: "Розпродано",
  ru: "Распродано",
  ar: "نفدت الكمية",
};

export const localizedDish = (dish: MenuItem, language: Language) => {
  const text = language === "pl" ? null : dish.translations?.[language];
  return {
    name: text?.name || dish.name,
    description: text?.description || dish.description,
    summary: text?.summary || text?.description || dish.summary || dish.description,
  };
};

export const MenuPrice = ({ dish, language }: { dish: MenuItem; language: Language }) => {
  const price = formatMenuPrice(dish, language);
  if (!price && !dish.soldOut) return null;
  return (
    <span className="papu-menu-meta">
      {price && <bdi className="papu-menu-price">{price}</bdi>}
      {dish.soldOut && <span className="papu-menu-sold-out">{soldOut[language]}</span>}
    </span>
  );
};

interface MenuListProps {
  items: MenuItem[];
  language: Language;
  heading?: Ref<HTMLHeadingElement>;
  register?: (id: string, button: HTMLButtonElement | null) => void;
  onOpen?: (item: MenuItem, button: HTMLButtonElement) => void;
}

/** The guest catalog and the live, non-interactive merchant preview share this layout. */
export const MenuList = ({ items, language, heading, register, onOpen }: MenuListProps) => (
  <>
    <header className="papu-dessert-heading">
      <h2 id="papu-dessert-title" ref={heading} tabIndex={-1}>
        {copy[language].menuTitle}
      </h2>
    </header>
    {menuSections(items, language).map((section) => (
      <div key={section.category} className="papu-menu-section">
        {section.heading && <h3 dir="auto">{section.heading}</h3>}
        <ul className="papu-dessert-list" role="list">
          {section.dishes.map((dish) => {
            const { name, summary } = localizedDish(dish, language);
            return (
              <li className="papu-dessert-item" key={dish.id}>
                <button
                  ref={(element) => register?.(dish.id, element)}
                  type="button"
                  className="papu-menu-open-detail"
                  aria-haspopup="dialog"
                  aria-describedby={summary ? dish.id + "-summary" : undefined}
                  aria-labelledby={dish.id + "-title"}
                  onClick={(event) => onOpen?.(dish, event.currentTarget)}
                >
                  {dish.photoUrl && (
                    <span className="papu-menu-thumbnail">
                      {/* eslint-disable-next-line @next/next/no-img-element -- venue uploads from Storage */}
                      <img
                        src={dish.photoUrl}
                        alt=""
                        width={589}
                        height={440}
                        decoding="async"
                        loading="lazy"
                      />
                      <ArrowUpRight size={16} aria-hidden="true" />
                    </span>
                  )}
                  <span className="papu-dessert-info">
                    <span id={dish.id + "-title"} className="papu-menu-item-heading">
                      <strong dir="auto">{name}</strong>
                      <MenuPrice dish={dish} language={language} />
                    </span>
                    {summary && (
                      <span id={dish.id + "-summary"} dir="auto">
                        {summary}
                      </span>
                    )}
                  </span>
                  {!dish.photoUrl && <ArrowUpRight size={16} aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    ))}
  </>
);
