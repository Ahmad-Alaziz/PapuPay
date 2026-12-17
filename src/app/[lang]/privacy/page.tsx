import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";

const policy = {
  en: {
    title: "PapuPay privacy policy",
    introduction:
      "This policy explains how Ahmad Alaziz, who operates PapuPay, handles information in the PapuPay app, App Clip and guest website.",
    sections: [
      {
        title: "Browsing and loyalty cards",
        text: "You can browse a venue without creating an account. When you create a loyalty card, PapuPay stores a card identifier, a session credential, and the card’s balance and activity, including stamps, rewards and their dates. Depending on the venue’s rules, the venue may record purchase information such as a receipt reference or amount to award stamps. Venue staff can read the card and its status when you present the checkout code.",
      },
      {
        title: "Private feedback",
        text: "If you send a suggestion, PapuPay stores the message, venue and submission time for the venue team. No contact details or card number are required. Please leave sensitive information out of your note.",
      },
      {
        title: "Wallet passes and security",
        text: "If you save a pass, PapuPay shares the information needed to display it with your chosen wallet provider. Apple Wallet can register a device and push token so PapuPay can send pass updates. PapuPay also processes technical request information to operate the service, prevent abuse and troubleshoot problems. This information supports the service you request and our legitimate interest in keeping it secure.",
      },
      {
        title: "Service providers and external links",
        text: "PapuPay uses Vercel for hosting and Supabase for its database and file storage. Mailjet handles contact messages submitted through the website. PapuPay counts taps on a venue’s review link in aggregate for the venue. Links to other services, such as Google Maps or Google reviews, open those services under their own privacy policies.",
      },
      {
        title: "Retention and your choices",
        text: "Guest session credentials can remain valid for up to one year. PapuPay keeps loyalty and Wallet records for as long as needed to provide those services, resolve disputes, protect against misuse or meet legal obligations. Removing a pass from your wallet and clearing local account data are separate from asking PapuPay to delete server records. You can contact us to request access, correction or deletion, or to exercise other applicable privacy rights. You can also lodge a complaint with your local data protection authority.",
      },
    ],
    contact: "Contact PapuPay about privacy",
  },
  pl: {
    title: "Polityka prywatności PapuPay",
    introduction:
      "Ta polityka wyjaśnia, w jaki sposób Ahmad Alaziz, prowadzący PapuPay, przetwarza dane w aplikacji PapuPay, App Clip i serwisie dla gości.",
    sections: [
      {
        title: "Przeglądanie i karty lojalnościowe",
        text: "Informacje o lokalu możesz przeglądać bez zakładania konta. Gdy zakładasz kartę lojalnościową, PapuPay zapisuje identyfikator karty, dane sesji, saldo oraz historię karty, w tym pieczątki, nagrody i ich daty. W zależności od zasad lokalu obsługa może zapisać informacje o zakupie, takie jak numer paragonu lub kwotę, aby naliczyć pieczątki. Obsługa lokalu może odczytać kartę i jej stan po okazaniu kodu przy kasie.",
      },
      {
        title: "Prywatne sugestie",
        text: "Po wysłaniu sugestii PapuPay zapisuje treść wiadomości, lokal i czas wysłania dla zespołu lokalu. Nie wymagamy danych kontaktowych ani numeru karty. Nie podawaj w wiadomości wrażliwych informacji.",
      },
      {
        title: "Karty w portfelu i bezpieczeństwo",
        text: "Jeśli zapiszesz kartę w portfelu, PapuPay przekazuje wybranemu dostawcy dane potrzebne do jej wyświetlenia. Apple Wallet może zarejestrować urządzenie i token powiadomień, aby PapuPay mógł wysyłać aktualizacje karty. PapuPay przetwarza również dane techniczne zapytań w celu obsługi usługi, zapobiegania nadużyciom i rozwiązywania problemów. Przetwarzanie umożliwia świadczenie usługi na Twoje żądanie oraz służy naszemu uzasadnionemu interesowi w zapewnieniu jej bezpieczeństwa.",
      },
      {
        title: "Dostawcy usług i linki zewnętrzne",
        text: "PapuPay korzysta z Vercel do hostingu oraz z Supabase jako dostawcy bazy danych i przechowywania plików. Mailjet obsługuje wiadomości wysłane przez formularz kontaktowy. PapuPay zlicza zbiorczo kliknięcia w link do opinii, aby udostępnić tę statystykę lokalowi. Linki do innych usług, np. Map Google lub opinii Google, prowadzą do serwisów objętych ich własnymi politykami prywatności.",
      },
      {
        title: "Przechowywanie danych i Twoje prawa",
        text: "Dane dostępu do sesji gościa mogą być ważne przez okres do jednego roku. PapuPay przechowuje dane kart i portfela przez czas potrzebny do świadczenia tych usług, rozstrzygania sporów, ochrony przed nadużyciami lub wypełnienia obowiązków prawnych. Usunięcie karty z portfela i wyczyszczenie danych lokalnych nie usuwa zapisów z serwera. Możesz skontaktować się z nami, aby wnioskować o dostęp do danych, ich sprostowanie, usunięcie lub skorzystanie z innych przysługujących Ci praw. Możesz również złożyć skargę do właściwego organu ochrony danych.",
      },
    ],
    contact: "Kontakt z PapuPay w sprawie prywatności",
  },
} as const;

export const generateMetadata = async ({
  params,
}: PageProps<"/[lang]/privacy">): Promise<Metadata> => {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return {
    title: policy[lang].title,
    description: policy[lang].introduction,
    alternates: {
      canonical: `/${lang}/privacy`,
      languages: { en: "/en/privacy", pl: "/pl/privacy" },
    },
  };
};

const PrivacyPage = async ({ params }: PageProps<"/[lang]/privacy">) => {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const copy = policy[lang];

  return (
    <article className="mx-auto max-w-3xl space-y-8 px-6 py-24">
      <header className="space-y-4">
        <h1 className="font-heading text-4xl font-extrabold text-leaf">{copy.title}</h1>
        <p className="leading-relaxed text-muted-foreground">{copy.introduction}</p>
      </header>
      {copy.sections.map(({ title, text }) => (
        <section key={title} className="space-y-2">
          <h2 className="font-heading text-xl font-bold text-leaf">{title}</h2>
          <p className="leading-relaxed text-muted-foreground">{text}</p>
        </section>
      ))}
      <a className="inline-block font-semibold text-leaf underline" href={`/${lang}#contact`}>
        {copy.contact}
      </a>
    </article>
  );
};

export default PrivacyPage;
