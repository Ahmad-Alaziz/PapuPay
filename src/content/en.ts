/**
 * English copy for the PapuPay landing page.
 * `pl.ts` must match this shape exactly (enforced by the `Dictionary` type).
 * The per-venue offer lives in `pricing.ts`.
 */
export const en = {
  meta: {
    title:
      "PapuPay: digital menus, Google reviews and loyalty cards for restaurants, bars and cafés",
    description:
      "Put your menu, Google reviews and loyalty card behind one QR code. Staff scan each guest’s card at the counter to add stamps.",
    ogAlt: "PapuPay: menus, reviews and regulars from one tap.",
  },

  nav: {
    skip: "Skip to content",
    home: "PapuPay home",
    main: "Main navigation",
    footer: "Footer",
    links: {
      features: "Features",
      benefits: "Benefits",
      pricing: "Pricing",
      faq: "FAQ",
    },
    contact: "Contact us",
    openMenu: "Open menu",
    closeMenu: "Close menu",
    language: "Language",
  },

  hero: {
    title: ["Menus", "Reviews", "Loyalty cards"],
    subtitle:
      "Guests scan a QR code or tap an NFC sticker to see your menu, leave a review or open their loyalty card. At checkout, your team scans the card to add a stamp.",
    primaryCta: "Contact us",
    secondaryCta: "Try the demo",
    highlights: ["Digital menu with dashboard", "Google review link", "Loyalty cards"],
  },

  mockup: {
    label: "PapuPay on iPhone showing the Sweeto menu, stamp card and private feedback.",
    venue: "Café Papaya",
    greeting: "Welcome back!",
    menu: "See the menu",
    menuSub: "Breakfast, coffee & drinks",
    review: "Leave a review",
    reviewSub: "Opens Google in one tap",
    loyalty: "Your loyalty card",
    loyaltySub: "6 of 8 stamps",
    notificationTitle: "Stamp added!",
    notificationBody: "2 more until a free coffee.",
    sticker: "Scan for demo",
    tagline: "Tap. Scan. Come back",
  },

  problem: {
    eyebrow: "The problem",
    title: "Paper menus, missing reviews, forgotten stamp cards",
    intro:
      "Most venues juggle a printed menu, a review card nobody uses and a loyalty card that lives in a drawer at home. Each one costs time, and none of them tells you who your regulars are.",
    guests: {
      title: "What guests put up with",
      items: [
        "Menus that are out of date, sticky or missing what's actually on today.",
        "Paper stamp cards left at home, so the stamps never add up.",
        "No easy moment to say thanks with a review after a great visit.",
        "A different card, app or sign-up form for every place they like.",
      ],
    },
    owners: {
      title: "What owners lose",
      items: [
        "Money and time reprinting menus for every price or dish change.",
        "Reviews from happy guests who would have left one if it took a second.",
        "Regulars you can't recognise or reward, because the data is on paper.",
        "Hours spent juggling separate tools for menus, reviews and loyalty.",
      ],
    },
  },

  features: {
    eyebrow: "Features",
    title: "Three tools in one tap",
    intro:
      "Start with what you need today and switch on the rest when you're ready. Everything runs from the same sticker and the same dashboard.",
    earlyAccess: "Early access",
    indexLabel: "Tools",
    indexNote:
      "Each tool works on its own. Start with one and switch on the others when you are ready.",
    menu: {
      tag: "Digital menu",
      title: "A menu you can change in seconds",
      body: "Build your menu in the dashboard or upload a PDF. Guests see the latest saved version when they open your menu. Keep the same QR code through every change.",
      points: [
        "Group dishes by category and add prices",
        "Add photos, descriptions, calories and allergens",
        "Mark a dish as sold out",
        "Download printable QR codes",
      ],
      mock: {
        window: "Menu editor",
        section: "Coffee",
        items: [
          { name: "Flat white", price: "14.00" },
          { name: "Cappuccino", price: "13.00" },
          { name: "Iced latte", price: "16.00" },
        ],
        editing: "15.00",
        saved: "Saved. Ready for the next scan",
        phoneTitle: "Coffee",
        currency: "PLN",
      },
    },
    reviews: {
      tag: "Google reviews",
      title: "A direct link to your Google reviews",
      body: "Every guest can open your Google review form from the same page as the menu. A separate button lets them send a private suggestion to your team.",
      points: [
        "Opens your Google review form directly",
        "Works from the same table sticker",
        "Change the destination any time",
      ],
      mock: {
        question: "How was your visit?",
        button: "Review us on Google",
        thanks: "Thank you!",
        ratingLabel: "Rated 5 out of 5",
      },
    },
    loyalty: {
      tag: "Loyalty cards",
      title: "A loyalty card nobody leaves at home",
      body: "Guests open a card in their browser and show its QR code at the counter. Staff confirm each stamp or reward in the dashboard.",
      points: [
        "A QR code for each guest card",
        "Staff can scan or enter a code",
        "You choose the rewards",
      ],
      mock: {
        title: "Your card",
        cards: [
          { venue: "Café Papaya", stamps: 7, total: 10, reward: "Free coffee" },
          { venue: "Lime Bar", stamps: 3, total: 8, reward: "Free cocktail" },
          { venue: "Pizzeria Verde", stamps: 5, total: 6, reward: "Free dessert" },
        ],
        tap: "Open your card",
        stamps: "stamps",
      },
    },
  },

  enroll: {
    title: "Ready to enroll with us?",
    body: "Tell us about your venue and we'll get you set up.",
    cta: "Contact us",
  },

  benefits: {
    eyebrow: "Benefits",
    title: ["One scan", "One menu", "One card"],
    intro: "What changes when your menu, reviews and loyalty live behind one tap.",
    owners: {
      loyalty: {
        tag: "Loyalty",
        title: "Give guests a reason to return",
        body: "Set a reward, then let your team scan the guest’s card after each eligible purchase.",
      },
      reviews: {
        tag: "Google reviews",
        title: "Invite honest reviews",
        body: "Let every guest open your public Google review form or send a private note to your team.",
      },
      menus: {
        tag: "Digital menu",
        title: "Keep the menu current",
        body: "Change an item’s price or mark it sold out. Guests see the update when they next open the menu.",
      },
      allInOne: {
        tag: "All in one",
        title: "One sticker, three tools",
        body: "Turn each feature on when you need it. Same sticker, same dashboard.",
        features: ["Digital menu", "Google reviews", "Loyalty cards"],
      },
    },
    guests: {
      tag: "For your guests",
      title: "At the table",
      items: [
        { title: "Always the current menu", body: "Today's dishes and prices, every time." },
        { title: "A card on their phone", body: "Guests can reopen the card in the same browser." },
        { title: "Private feedback", body: "Guests can send a suggestion directly to the venue." },
        { title: "Say thanks in seconds", body: "A review is one tap away." },
      ],
    },
  },

  pricing: {
    eyebrow: "Pricing",
    title: "One plan per venue",
    intro: "Your trial starts when your venue goes live.",
    trial: "days free",
    month: "/ month",
    or: "or",
    year: "/ year",
    terms: "Net prices per venue, before VAT. Pay annually and save two months.",
    cta: "Request a trial",
    features: [
      "Photo menu and optional PDFs",
      "Google review link and private feedback",
      "Loyalty cards and staff scanner in early access",
      "Venue dashboard and printable QR files",
    ],
    hardware: "We quote printed stickers and NFC tags separately, based on quantity and finish.",
  },

  faq: {
    eyebrow: "FAQ",
    title: "Questions owners ask us",
    items: [
      {
        q: "Do my guests need to download an app?",
        a: "No. The menu, review link and loyalty card work in a browser on iPhone and Android. The iPhone App Clip is still in testing.",
      },
      {
        q: "Can I update the menu myself?",
        a: "Yes. Owners and managers can change items, prices and photos or upload a PDF. Guests see saved changes when they open the menu.",
      },
      {
        q: "How does the Google review link work?",
        a: "After scanning, guests choose the Google review button to open your venue’s review form.",
      },
      {
        q: "Can I start with just one feature?",
        a: "Yes. Start with the menu and enable reviews or loyalty later. Your printed QR code stays the same.",
      },
      {
        q: "Is the loyalty programme available now?",
        a: "We’re inviting cafés to try loyalty during the pilot. Your team scans the guest’s card after a qualifying purchase. The table sticker never grants stamps or takes payment.",
      },
      {
        q: "How do we get started?",
        a: "Send us a message using the form below. We'll learn about your venue and help you decide which features fit.",
      },
    ],
  },

  contact: {
    eyebrow: "Contact",
    title: "Let's bring your regulars back",
    body: "Tell us about your venue. We'll reply by email.",
    points: [
      "A short call to understand your venue",
      "A live walkthrough of PapuPay",
      "Help choosing the features that fit",
    ],
    form: {
      name: "Name",
      namePlaceholder: "Your name",
      email: "Email",
      emailPlaceholder: "you@yourcafe.com",
      message: "Message",
      messagePlaceholder: "Tell us about your venue: type, location, which features interest you…",
      required: "required",
      optional: "optional",
      submit: "Send message",
      sending: "Sending…",
      success: "Thanks! Your message is on its way. We'll get back to you soon.",
      errors: {
        email: "Please enter a valid email address so we can reply.",
        message: "Please write a short message (at least 10 characters).",
        tooLong: "This is a bit too long. Please shorten it.",
        rateLimited:
          "You've sent several messages in a short time. Please try again in a few minutes.",
        server: "Something went wrong and your message wasn't sent. Please try again later.",
      },
      honeypot: "Leave this field empty",
    },
  },

  footer: {
    privacy: "Privacy policy",
    tagline: "Digital menus, Google reviews and loyalty cards. One tap",
    rights: "All rights reserved.",
  },

  notFound: {
    title: "This page isn't on the menu",
    body: "The page you're looking for doesn't exist.",
    cta: "Back to the home page",
  },
};

export type Dictionary = typeof en;
