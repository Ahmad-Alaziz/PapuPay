"use client";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { instagramHandle } from "@/merchant/instagram";
import { BookOpen, Heart, Send, Camera, Wifi, Star, Plus, Trash2 } from "lucide-react";
import { saveGuestOptions, saveMenuItems } from "@/merchant/actions/venue-settings";
import type { GuestOptions, MenuEntry } from "@/merchant/guest-options";
import type { DashboardDictionary, DashboardLocale } from "@/merchant/i18n";
import { experienceCopy } from "./experience-copy";
import { Panel, Field, Notice } from "./form";
import { useGuestDraft } from "./preview-swap";
import { menuLanguages, type MenuLanguage } from "@/merchant/venue-rules";
import { AssetUpload } from "./asset-upload";

interface Props {
  venueId: string;
  locale: DashboardLocale;
}
interface Photo {
  id: string;
  url: string;
  contentType: string;
  byteSize: number;
}
const SaveForm = ({
  locale,
  children,
  save,
}: {
  locale: DashboardLocale;
  children: ReactNode;
  save: () => Promise<{ ok: boolean }>;
}) => {
  const [busy, start] = useTransition();
  const [status, setStatus] = useState<boolean | null>(null);
  const text = experienceCopy(locale);
  return (
    <form
      className="grid gap-5"
      onChange={() => setStatus(null)}
      onSubmit={(event) => {
        event.preventDefault();
        start(async () => {
          try {
            setStatus((await save()).ok);
          } catch {
            setStatus(false);
          }
        });
      }}
    >
      <fieldset className="grid min-w-0 gap-4" disabled={busy}>
        {children}
      </fieldset>
      {status !== null && (
        <Notice tone={status ? "success" : "error"}>{status ? text.success : text.failed}</Notice>
      )}
      <button
        type="submit"
        className="justify-self-start rounded-full bg-leaf px-6 py-3 font-semibold text-white disabled:opacity-50"
        disabled={busy}
      >
        {text.save}
      </button>
    </form>
  );
};

export const GuestOptionsForm = ({
  locale,
  venueId,
  initial,
  labels,
}: { initial: GuestOptions; labels: DashboardDictionary["nav"] } & Props) => {
  const t = experienceCopy(locale);
  const [value, setValue] = useState(initial);
  const { update } = useGuestDraft();
  useEffect(() => update(value), [update, value]);
  const icons = {
    menu: BookOpen,
    loyalty: Heart,
    instagram: Camera,
    feedback: Send,
    wifi: Wifi,
    reviews: Star,
  };
  return (
    <Panel id="services" title={t.title} description={t.intro}>
      <SaveForm locale={locale} save={() => saveGuestOptions(venueId, value)}>
        <div className="divide-y divide-border">
          {(Object.keys(icons) as (keyof typeof icons)[]).map((key) => {
            const Icon = icons[key];
            return (
              <label
                key={key}
                className="flex cursor-pointer items-center gap-3 py-3 font-semibold text-leaf"
              >
                <Icon size={20} aria-hidden />
                {key === "instagram" ? "Instagram" : key === "feedback" ? t.inbox : labels[key]}
                <input
                  type="checkbox"
                  className="peer sr-only"
                  role="switch"
                  checked={value.features[key]}
                  onChange={(event) =>
                    setValue({
                      ...value,
                      features: { ...value.features, [key]: event.target.checked },
                    })
                  }
                />
                <span
                  aria-hidden
                  className="ml-auto w-12 shrink-0 rounded-full bg-neutral-300 p-1 transition-colors peer-checked:bg-leaf peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-checked:[&>span]:translate-x-5"
                >
                  <span className="block size-5 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none" />
                </span>
              </label>
            );
          })}
        </div>
        <Field
          id="instagram"
          label="Instagram"
          dir="ltr"
          maxLength={512}
          placeholder="@username"
          value={value.instagram}
          hint={
            {
              en: "Enter a handle or profile URL. Leave empty to hide it.",
              pl: "Wpisz nazwę użytkownika lub link do profilu. Puste pole ukrywa link.",
              uk: "Введіть ім’я користувача або посилання на профіль. Порожнє поле приховує його.",
              ru: "Введите имя пользователя или ссылку на профиль. Оставьте поле пустым, чтобы скрыть ссылку.",
              ar: "أدخل اسم الحساب أو رابط الملف الشخصي. اتركه فارغًا لإخفائه.",
            }[locale]
          }
          onChange={(event) => setValue({ ...value, instagram: event.target.value })}
          aria-invalid={Boolean(value.instagram && !instagramHandle(value.instagram))}
        />
        {value.instagram && !instagramHandle(value.instagram) && (
          <p role="alert" className="text-sm text-destructive">
            {
              {
                en: "Use an Instagram profile, such as @username.",
                pl: "Wpisz profil, np. @username.",
                ru: "Укажите профиль, например @username.",
                uk: "Вкажіть профіль, наприклад @username.",
                ar: "أدخل حساب إنستغرام مثل ‎@username.",
              }[locale]
            }
          </p>
        )}
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">{t.photo}</legend>
          <div className="flex flex-wrap gap-2">
            {(["full", "cutout"] as const).map((mode) => (
              <label
                key={mode}
                className="flex cursor-pointer items-center gap-2 rounded-2xl border border-border px-4 py-3 text-sm font-semibold has-checked:border-leaf has-checked:bg-secondary"
              >
                <input
                  className="accent-leaf"
                  type="radio"
                  name="cover"
                  checked={value.bannerMode === mode}
                  onChange={() => setValue({ ...value, bannerMode: mode })}
                />
                {t[mode]}
              </label>
            ))}
          </div>
        </fieldset>
        <Field
          id="portal"
          label={t.portal}
          type="url"
          pattern="https://.+"
          maxLength={2048}
          placeholder="https://"
          value={value.wifiUrl}
          hint={t.portalHint}
          onChange={(event) => setValue({ ...value, wifiUrl: event.target.value })}
        />
      </SaveForm>
    </Panel>
  );
};

type Row = MenuEntry & { photo: Photo | null };
export const MenuEditor = ({
  venueId,
  locale,
  initial,
  upload,
}: { initial: Row[]; upload: DashboardDictionary["venue"]["upload"] } & Props) => {
  const t = experienceCopy(locale);
  const [rows, setRows] = useState(initial);
  const [language, setLanguage] = useState<MenuLanguage>("pl");
  const shortLabel = {
    en: "Short description",
    pl: "Krótki opis",
    ar: "وصف قصير",
    uk: "Короткий опис",
    ru: "Краткое описание",
  }[locale];
  const change = (id: string, fields: Partial<Row>) =>
    setRows((previous) => previous.map((row) => (row.id === id ? { ...row, ...fields } : row)));
  return (
    <Panel id="dishes" title={t.dishes} description={t.dishesHint}>
      <SaveForm
        locale={locale}
        save={() =>
          saveMenuItems(
            venueId,
            rows.map(
              ({ id, name, summary, translations, description, kcal, allergens, photoId }) => ({
                summary,
                translations,
                id,
                name,
                description,
                kcal,
                allergens,
                photoId,
              }),
            ),
          )
        }
      >
        <div className="flex flex-wrap gap-1 rounded-2xl bg-secondary p-1.5">
          {menuLanguages.map((code) => (
            <button
              type="button"
              key={code}
              aria-pressed={language === code}
              className="flex-1 rounded-xl px-2 py-2 text-sm font-bold uppercase text-leaf aria-pressed:bg-white aria-pressed:shadow-sm"
              onClick={() => setLanguage(code)}
            >
              {code}
            </button>
          ))}
        </div>
        {rows.map((row, index) => {
          const translation = language === "pl" ? row : row.translations?.[language];
          const updateText = (key: "name" | "summary" | "description", value: string) => {
            if (language === "pl") {
              change(row.id, { [key]: value });
              return;
            }
            change(row.id, {
              translations: {
                ...row.translations,
                [language]: {
                  name: translation?.name ?? "",
                  summary: translation?.summary ?? "",
                  description: translation?.description ?? "",
                  [key]: value,
                },
              },
            });
          };
          return (
            <div key={row.id} className="grid gap-4 rounded-3xl border border-border p-4">
              <div className="flex items-center justify-between">
                <strong>
                  {index + 1}. {translation?.name || row.name}
                </strong>
                <button
                  type="button"
                  className="rounded-full p-3 text-destructive hover:bg-destructive/10"
                  aria-label={upload.remove + " " + row.name}
                  onClick={() => setRows(rows.filter((r) => r.id !== row.id))}
                >
                  <Trash2 size={18} />
                </button>
              </div>
              <AssetUpload
                kind="MENU_IMAGE"
                venueId={venueId}
                labels={upload}
                title={row.name || t.dishes}
                current={row.photo}
                onPhoto={(photo) => change(row.id, { photo, photoId: photo?.id ?? null })}
                hint="PNG, JPEG, WebP · 5 MB"
                accept="image/png,image/jpeg,image/webp"
              />
              <Field
                id={row.id}
                label={t.name}
                required={language === "pl"}
                maxLength={100}
                value={translation?.name ?? ""}
                onChange={(e) => updateText("name", e.target.value)}
              />
              <Field
                id={row.id + "-summary"}
                label={shortLabel}
                maxLength={180}
                value={translation?.summary ?? ""}
                onChange={(e) => updateText("summary", e.target.value)}
              />
              <label className="grid gap-2 text-sm font-semibold">
                {t.description}
                <textarea
                  className="min-h-24 rounded-2xl border border-border bg-white/70 p-4 text-base font-normal"
                  maxLength={700}
                  dir="auto"
                  value={translation?.description ?? ""}
                  onChange={(e) => updateText("description", e.target.value)}
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-[7rem_1fr]">
                <Field
                  id={row.id + "-kcal"}
                  label="kcal"
                  type="number"
                  min={0}
                  max={99999}
                  value={row.kcal ?? ""}
                  onChange={(e) =>
                    change(row.id, { kcal: e.target.value === "" ? null : Number(e.target.value) })
                  }
                />
                <Field
                  id={row.id + "-allergens"}
                  label={t.allergens}
                  maxLength={300}
                  value={row.allergens}
                  onChange={(e) => change(row.id, { allergens: e.target.value })}
                />
              </div>
            </div>
          );
        })}
        <button
          type="button"
          className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-leaf/40 p-4 font-semibold text-leaf hover:bg-secondary"
          disabled={rows.length >= 80}
          onClick={() => {
            setLanguage("pl");
            setRows([
              ...rows,
              {
                id: crypto.randomUUID(),
                photo: null,
                photoId: null,
                name: "",
                description: "",
                allergens: "",
                kcal: null,
              },
            ]);
          }}
        >
          <Plus size={18} />
          {t.add}
        </button>
      </SaveForm>
    </Panel>
  );
};
