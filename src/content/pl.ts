import type { Dictionary } from "./en";

/**
 * Polish copy for the PapuPay landing page.
 * Must match the shape of `en.ts` (enforced by the `Dictionary` type).
 */
export const pl: Dictionary = {
  meta: {
    title:
      "PapuPay: cyfrowe menu, opinie Google i karty lojalnościowe dla restauracji, barów i kawiarni",
    description:
      "Menu, opinie Google i karta lojalnościowa pod jednym kodem QR. Przy kasie obsługa skanuje kartę gościa i dodaje pieczątkę.",
    ogAlt: "PapuPay: menu, opinie i stali goście jednym dotknięciem.",
  },

  nav: {
    skip: "Przejdź do treści",
    home: "PapuPay, strona główna",
    main: "Nawigacja główna",
    footer: "Stopka",
    links: {
      features: "Funkcje",
      benefits: "Korzyści",
      pricing: "Cennik",
      faq: "FAQ",
    },
    contact: "Kontakt",
    openMenu: "Otwórz menu",
    closeMenu: "Zamknij menu",
    language: "Język",
  },

  hero: {
    title: ["Menu", "Opinie", "Karty lojalnościowe"],
    subtitle:
      "Gość skanuje kod QR lub zbliża telefon do naklejki NFC. Może zobaczyć menu, wystawić opinię albo otworzyć kartę lojalnościową. Przy kasie obsługa skanuje kartę i dodaje pieczątkę.",
    primaryCta: "Skontaktuj się",
    secondaryCta: "Wypróbuj demo",
    highlights: ["Cyfrowe menu z panelem", "Link do opinii Google", "Karty lojalnościowe"],
  },

  mockup: {
    label: "PapuPay na iPhonie. Menu Sweeto, karta lojalnościowa i prywatne sugestie.",
    venue: "Café Papaya",
    greeting: "Miło Cię znowu widzieć!",
    menu: "Zobacz menu",
    menuSub: "Śniadania, kawa i napoje",
    review: "Wystaw opinię",
    reviewSub: "Google otwiera się od razu",
    loyalty: "Twoja karta",
    loyaltySub: "6 z 8 pieczątek",
    notificationTitle: "Pieczątka dodana!",
    notificationBody: "Jeszcze 2 do darmowej kawy.",
    sticker: "Zeskanuj i wypróbuj",
    tagline: "Dotknij. Zeskanuj. Wracaj",
  },

  problem: {
    eyebrow: "Problem",
    title: "Papierowe menu, brak opinii, zapomniane karty z pieczątkami",
    intro:
      "Większość lokali żongluje drukowanym menu, kartką z prośbą o opinię, której nikt nie używa, i kartą lojalnościową, która leży w szufladzie. Każde z nich zabiera czas, a żadne nie mówi, kim są Twoi stali goście.",
    guests: {
      title: "Z czym mierzą się goście",
      items: [
        "Menu nieaktualne, lepiące się albo bez dzisiejszych dań.",
        "Papierowe karty zostawione w domu, więc pieczątki się nie sumują.",
        "Brak prostej chwili, by podziękować opinią po udanej wizycie.",
        "Inna karta, aplikacja albo formularz w każdym ulubionym miejscu.",
      ],
    },
    owners: {
      title: "Co tracą właściciele",
      items: [
        "Pieniądze i czas na dodruk menu przy każdej zmianie ceny lub dania.",
        "Opinie zadowolonych gości, którzy wystawiliby je, gdyby zajęło to sekundę.",
        "Stałych gości, których nie rozpoznajesz i nie nagradzasz, bo wszystko jest na papierze.",
        "Godziny spędzone na osobnych narzędziach do menu, opinii i lojalności.",
      ],
    },
  },

  features: {
    eyebrow: "Funkcje",
    title: "Trzy narzędzia w jednym miejscu",
    intro:
      "Zacznij od tego, czego potrzebujesz dziś, a resztę włącz, kiedy będziesz gotowy. Wszystko działa z tej samej naklejki i tego samego panelu.",
    earlyAccess: "Wczesny dostęp",
    indexLabel: "Narzędzia",
    indexNote:
      "Każde narzędzie działa samodzielnie. Zacznij od jednego, a resztę włącz, gdy zechcesz.",
    menu: {
      tag: "Cyfrowe menu",
      title: "Menu, które zmienisz w kilka sekund",
      body: "Ułóż menu w panelu lub wgraj PDF. Goście zobaczą najnowszą wersję po otwarciu menu. Kod QR pozostaje ten sam.",
      points: [
        "Podziel dania na kategorie i dodaj ceny",
        "Dodaj zdjęcia, opisy, kalorie i alergeny",
        "Oznacz wyprzedane dania",
        "Pobierz kody QR do druku",
      ],
      mock: {
        window: "Edytor menu",
        section: "Kawa",
        items: [
          { name: "Flat white", price: "14,00" },
          { name: "Cappuccino", price: "13,00" },
          { name: "Iced latte", price: "16,00" },
        ],
        editing: "15,00",
        saved: "Zapisano. Zmiany widać po otwarciu menu",
        phoneTitle: "Kawa",
        currency: "zł",
      },
    },
    reviews: {
      tag: "Opinie Google",
      title: "Prosty dostęp do opinii Google",
      body: "Każdy gość może otworzyć formularz opinii Google obok menu. Osobny przycisk pozwala wysłać prywatną sugestię do zespołu lokalu.",
      points: [
        "Otwiera bezpośrednio formularz opinii Google",
        "Działa z tej samej naklejki na stoliku",
        "Adres docelowy zmienisz w każdej chwili",
      ],
      mock: {
        question: "Jak minęła wizyta?",
        button: "Oceń nas w Google",
        thanks: "Dziękujemy!",
        ratingLabel: "Ocena 5 na 5",
      },
    },
    loyalty: {
      tag: "Karty lojalnościowe",
      title: "Karta lojalnościowa, której nikt nie zostawi w domu",
      body: "Gość otwiera kartę w przeglądarce i pokazuje jej kod QR przy kasie. Obsługa potwierdza w panelu każdą pieczątkę i wydanie nagrody.",
      points: [
        "Osobny kod QR dla każdej karty",
        "Skanowanie lub wpisanie kodu ręcznie",
        "Ty wybierasz nagrodę",
      ],
      mock: {
        title: "Twoja karta",
        cards: [
          { venue: "Café Papaya", stamps: 7, total: 10, reward: "Darmowa kawa" },
          { venue: "Lime Bar", stamps: 3, total: 8, reward: "Darmowy koktajl" },
          { venue: "Pizzeria Verde", stamps: 5, total: 6, reward: "Darmowy deser" },
        ],
        tap: "Otwórz kartę",
        stamps: "pieczątek",
      },
    },
  },

  enroll: {
    title: "Chcesz do nas dołączyć?",
    body: "Opowiedz nam o swoim lokalu, a pomożemy Ci wszystko uruchomić.",
    cta: "Skontaktuj się z nami",
  },

  benefits: {
    eyebrow: "Korzyści",
    title: ["Jeden skan", "Jedno menu", "Jedna karta"],
    intro: "Co się zmienia, gdy menu, opinie i lojalność są pod jednym dotknięciem.",
    owners: {
      loyalty: {
        tag: "Lojalność",
        title: "Daj gościom powód do powrotu",
        body: "Ustal nagrodę. Po każdym zakupie objętym promocją obsługa skanuje kartę gościa.",
      },
      reviews: {
        tag: "Opinie Google",
        title: "Zapytaj o wrażenia",
        body: "Każdy gość może wystawić publiczną opinię w Google lub wysłać prywatną wiadomość do lokalu.",
      },
      menus: {
        tag: "Cyfrowe menu",
        title: "Aktualne menu",
        body: "Zmień cenę lub oznacz wyprzedane danie. Goście zobaczą zmianę po ponownym otwarciu menu.",
      },
      allInOne: {
        tag: "Wszystko w jednym",
        title: "Jedna naklejka, trzy narzędzia",
        body: "Włączaj funkcje, kiedy ich potrzebujesz. Ta sama naklejka, ten sam panel.",
        features: ["Cyfrowe menu", "Opinie Google", "Karty lojalnościowe"],
      },
    },
    guests: {
      tag: "Dla Twoich gości",
      title: "Przy stoliku",
      items: [
        { title: "Zawsze aktualne menu", body: "Dzisiejsze dania i ceny, za każdym razem." },
        {
          title: "Karta w telefonie",
          body: "Gość otworzy kartę ponownie w tej samej przeglądarce.",
        },
        {
          title: "Prywatne sugestie",
          body: "Goście mogą wysłać wiadomość bezpośrednio do lokalu.",
        },
        { title: "Podziękuj w kilka sekund", body: "Opinia jest o jedno dotknięcie." },
      ],
    },
  },

  pricing: {
    eyebrow: "Cennik",
    title: "Jeden plan na lokal",
    intro: "Okres próbny zaczyna się w dniu uruchomienia usługi w lokalu.",
    trial: "dni gratis",
    month: "/ miesiąc",
    or: "lub",
    year: "/ rok",
    terms: "Ceny netto za lokal. Przy płatności rocznej oszczędzasz równowartość dwóch miesięcy.",
    cta: "Zgłoś lokal do testów",
    features: [
      "Menu ze zdjęciami i opcjonalne pliki PDF",
      "Link do opinii Google i prywatne sugestie",
      "Karty lojalnościowe i skaner dla obsługi we wczesnym dostępie",
      "Panel lokalu i pliki QR do druku",
    ],
    hardware:
      "Druk naklejek i tagi NFC wyceniamy osobno w zależności od liczby sztuk i wykończenia.",
  },

  faq: {
    eyebrow: "FAQ",
    title: "O to pytają właściciele",
    items: [
      {
        q: "Czy goście muszą pobierać aplikację?",
        a: "Nie. Menu, opinie i karta lojalnościowa działają w przeglądarce na iPhonie i Androidzie. App Clip na iPhone’a jest jeszcze w fazie testów.",
      },
      {
        q: "Czy mogę sam aktualizować menu?",
        a: "Tak. Właściciele i menedżerowie mogą zmieniać pozycje, ceny i zdjęcia albo wgrać plik PDF. Goście zobaczą zapisane zmiany przy kolejnym otwarciu menu.",
      },
      {
        q: "Jak działa link do opinii Google?",
        a: "Po zeskanowaniu kodu gość wybiera przycisk opinii Google, który otwiera formularz Twojego lokalu.",
      },
      {
        q: "Czy mogę zacząć od jednej funkcji?",
        a: "Tak. Zacznij od menu, a potem włącz opinie lub karty lojalnościowe. Wydrukowany kod QR pozostaje ten sam.",
      },
      {
        q: "Czy program lojalnościowy jest już dostępny?",
        a: "Zapraszamy kawiarnie do pilotażu. Obsługa skanuje kartę gościa po zakupie objętym programem. Naklejka na stoliku nie dodaje pieczątek ani nie pobiera płatności.",
      },
      {
        q: "Jak zacząć?",
        a: "Napisz do nas przez formularz poniżej. Poznamy Twój lokal i pomożemy wybrać funkcje, które do niego pasują.",
      },
    ],
  },

  contact: {
    eyebrow: "Kontakt",
    title: "Sprawmy, by goście wracali",
    body: "Opowiedz nam o swoim lokalu. Odpowiemy mailowo.",
    points: [
      "Krótka rozmowa o Twoim lokalu",
      "Prezentacja PapuPay na żywo",
      "Pomoc w wyborze funkcji",
    ],
    form: {
      name: "Imię i nazwisko",
      namePlaceholder: "Jak się nazywasz?",
      email: "E-mail",
      emailPlaceholder: "ty@twojakawiarnia.pl",
      message: "Wiadomość",
      messagePlaceholder:
        "Opowiedz o swoim lokalu: rodzaj, lokalizacja, które funkcje Cię interesują…",
      required: "wymagane",
      optional: "opcjonalne",
      submit: "Wyślij wiadomość",
      sending: "Wysyłanie…",
      success: "Dziękujemy! Wiadomość została wysłana. Wkrótce się odezwiemy.",
      errors: {
        email: "Podaj poprawny adres e-mail, żebyśmy mogli odpowiedzieć.",
        message: "Napisz krótką wiadomość (co najmniej 10 znaków).",
        tooLong: "Ten tekst jest trochę za długi. Skróć go, proszę.",
        rateLimited: "Wysłano kilka wiadomości w krótkim czasie. Spróbuj ponownie za kilka minut.",
        server: "Coś poszło nie tak i wiadomość nie została wysłana. Spróbuj ponownie później.",
      },
      honeypot: "Zostaw to pole puste",
    },
  },

  footer: {
    privacy: "Polityka prywatności",
    tagline: "Cyfrowe menu, opinie Google i karty lojalnościowe. Jednym dotknięciem",
    rights: "Wszelkie prawa zastrzeżone.",
  },

  notFound: {
    title: "Tej strony nie ma w menu",
    body: "Strona, której szukasz, nie istnieje.",
    cta: "Wróć na stronę główną",
  },
};
