import QRCode from "qrcode";
import { Download, ArrowUpRight } from "lucide-react";
import type { DashboardLocale } from "@/merchant/i18n";
import { Panel } from "./form";

const labels = {
  en: [
    "QR codes & NFC",
    "All guest services",
    "Menu only",
    "Guest card at checkout",
    "Write the same HTTPS link to an NFC tag. Test a sample on iPhone and Android before printing. Apple configures App Clip cards separately.",
  ],
  pl: [
    "Kody QR i NFC",
    "Wszystkie usługi",
    "Tylko menu",
    "Karta gościa przy kasie",
    "Zapisz ten sam link HTTPS na tagu NFC. Przed drukiem przetestuj próbkę na iPhonie i Androidzie. Karty App Clip konfiguruje się osobno w Apple.",
  ],
  uk: [
    "QR-коди та NFC",
    "Усі послуги",
    "Лише меню",
    "Картка гостя на касі",
    "Запишіть те саме посилання HTTPS на мітку NFC. Перевірте зразок на iPhone та Android перед друком. Картки App Clip налаштовуються окремо в Apple.",
  ],
  ru: [
    "QR-коды и NFC",
    "Все услуги",
    "Только меню",
    "Карта гостя на кассе",
    "Запишите ту же HTTPS-ссылку на метку NFC. Перед печатью проверьте образец на iPhone и Android. Карточки App Clip настраиваются отдельно в Apple.",
  ],
  ar: [
    "رموز QR وNFC",
    "جميع الخدمات",
    "قائمة الطعام",
    "بطاقة الضيف عند الدفع",
    "اكتب رابط HTTPS نفسه على وسم NFC. اختبر عينة على آيفون وأندرويد قبل الطباعة. يُضبط عرض App Clip بشكل منفصل لدى Apple.",
  ],
};

export const VenueCodes = async ({
  slug,
  locale,
  menu,
  card,
}: {
  slug: string;
  locale: DashboardLocale;
  menu: boolean;
  card: boolean;
}) => {
  const [title, tableLabel, menuLabel, cardLabel, note] = labels[locale];
  const links = [
    ["table", tableLabel],
    ...(menu ? [["menu", menuLabel]] : []),
    ...(card ? [["counter", cardLabel]] : []),
  ];
  const codes = await Promise.all(
    links.map(async ([target, label]) => {
      const url = `https://papupay.com/go/${slug}/${target}`;
      const svg = await QRCode.toString(url, {
        type: "svg",
        margin: 4,
        errorCorrectionLevel: "Q",
        width: 1024,
      });
      return {
        target,
        label,
        url,
        src: "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64"),
      };
    }),
  );
  return (
    <Panel id="venue-links" title={title} description={note}>
      <ul className="divide-y divide-border">
        {codes.map(({ target, label, url, src }) => (
          <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4" key={target}>
            {/* eslint-disable-next-line @next/next/no-img-element -- same vector as the downloadable artwork */}
            <img
              alt=""
              width={100}
              height={100}
              className="rounded-xl border border-border"
              src={src}
            />
            <div className="grid min-w-0 flex-1 gap-1">
              <strong className="text-leaf">{label}</strong>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                dir="ltr"
                className="text-xs text-muted-foreground underline underline-offset-2 [overflow-wrap:anywhere]"
              >
                {url} <ArrowUpRight size={13} className="inline" aria-hidden />
              </a>
            </div>
            <a
              download={`${slug}-${target}.svg`}
              href={src}
              className="inline-flex items-center gap-2 rounded-full bg-leaf px-4 py-3 text-sm font-bold text-white"
              aria-label={label + " · SVG"}
            >
              <Download aria-hidden size={16} /> SVG
            </a>
          </li>
        ))}
      </ul>
    </Panel>
  );
};
