import PassKit
import SwiftUI
import UIKit

// The guest home, drawn to match the web app (src/guest/home/VenueHome.tsx and
// its CSS) point for pixel: the cover fading into the page, the venue's logo
// and language, its name and address, the loyalty card that turns over to show
// its code, the coloured service tiles and "Powered by PapuPay". Every colour
// comes from the venue's theme in the dashboard.

// MARK: - Theme

/// A colour as red, green and blue (0...1), so shades can be mixed like CSS `color-mix(in srgb)`.
struct VenueRGB: Equatable {
  var r: Double, g: Double, b: Double

  init(hex: String) {
    let value =
      UInt64(hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted), radix: 16) ?? 0
    r = Double((value >> 16) & 255) / 255
    g = Double((value >> 8) & 255) / 255
    b = Double(value & 255) / 255
  }
  init(r: Double, g: Double, b: Double) { (self.r, self.g, self.b) = (r, g, b) }

  static let white = VenueRGB(r: 1, g: 1, b: 1)

  /// `color-mix(in srgb, self amount, other)`.
  func mixed(_ amount: Double, with other: VenueRGB) -> VenueRGB {
    VenueRGB(
      r: r * amount + other.r * (1 - amount), g: g * amount + other.g * (1 - amount),
      b: b * amount + other.b * (1 - amount))
  }
  var color: Color { Color(.sRGB, red: r, green: g, blue: b, opacity: 1) }

  var luminance: Double {
    func channel(_ c: Double) -> Double { c <= 0.03928 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4) }
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
  }
  func contrast(with other: VenueRGB) -> Double {
    let (a, b) = (luminance, other.luminance)
    return (max(a, b) + 0.05) / (min(a, b) + 0.05)
  }
}

/// The venue's theme as the web's `--vh-*` variables (src/guest/home/theme.ts).
struct VenueHomeTheme {
  let paper: VenueRGB
  let ink: VenueRGB
  let accent: VenueRGB
  let muted: VenueRGB
  let surface: VenueRGB
  let font: String

  init(_ theme: VenueGuestTheme?) {
    paper = VenueRGB(hex: theme?.background ?? "FFF8EF")
    ink = VenueRGB(hex: theme?.ink ?? "173D2B")
    accent = VenueRGB(hex: theme?.accent ?? "FF762F")
    muted = VenueRGB(hex: theme?.muted ?? "5F6F63")
    surface = VenueRGB(hex: theme?.surface ?? "FFEEDD")
    font = theme?.font ?? "bricolage"
  }

  /// Text that stays readable on the accent: white or the theme's ink.
  var onAccent: VenueRGB {
    accent.contrast(with: .white) >= accent.contrast(with: ink) ? .white : ink
  }
  /// `--vh-soft-ink`: the ink, softened towards the paper.
  var softInk: VenueRGB { ink.mixed(0.72, with: paper) }

  /// The venue's font at a CSS weight, cut for iOS by scripts/prepare-venue-fonts.py.
  func font(_ size: CGFloat, _ weight: Int = 400) -> Font {
    let cut = [400, 600, 700, 750, 800].min { abs($0 - weight) < abs($1 - weight) } ?? 400
    switch font {
    case "dm-sans": return .custom("PapuDMSans-\(cut)", fixedSize: size)
    case "manrope": return .custom("PapuManrope-\(cut)", fixedSize: size)
    case "serif": return .system(size: size, weight: Self.systemWeight(weight), design: .serif)
    case "system": return .system(size: size, weight: Self.systemWeight(weight))
    default: return .custom("PapuBricolage-\(cut)", fixedSize: size)
    }
  }

  private static func systemWeight(_ weight: Int) -> Font.Weight {
    switch weight {
    case ..<500: .regular
    case ..<650: .semibold
    case ..<760: .bold
    default: .heavy
    }
  }
}

// MARK: - Copy (src/guest/home/copy.ts, src/guest/CardBack.tsx, src/guest/copy.ts)

struct VenueHomeCopy {
  let language: GuestLanguage
  private func t(_ pl: String, _ en: String, _ ru: String, _ uk: String) -> String {
    language.text(pl, en, ru, uk)
  }

  var menuTitle: String { t("Menu", "Menu", "Меню", "Меню") }
  var menuDetail: String {
    t(
      "Zobacz, co serwujemy", "See what's on", "Посмотрите, что у нас есть",
      "Подивіться, що в нас є")
  }
  var wifiTitle: String { "Wi-Fi" }
  var wifiReady: String {
    t(
      "Dołącz do sieci dla gości", "Join the guest network", "Подключитесь к гостевой сети",
      "Приєднайтеся до гостьової мережі")
  }
  var wifiAskStaff: String {
    t("Zapytaj obsługę", "Ask staff for access", "Спросите у персонала", "Запитайте в персоналу")
  }
  var reviewTitle: String {
    t("Opinia Google", "Google review", "Отзыв в Google", "Відгук у Google")
  }
  var reviewDetail: String {
    t(
      "Podziel się wrażeniami", "Share your visit", "Поделитесь впечатлениями",
      "Поділіться враженнями")
  }
  var services: String {
    t("Usługi dla gości", "Guest services", "Услуги для гостей", "Послуги для гостей")
  }
  var openInMaps: String {
    t(
      "Otwórz w Mapach Google", "Open in Google Maps", "Открыть в Google Картах",
      "Відкрити в Google Картах")
  }
  var getCard: String { t("Załóż kartę", "Get your card", "Получить карту", "Отримати картку") }
  func rewardAfter(_ stamps: Int, _ reward: String) -> String {
    t(
      "\(reward) po \(stamps) pieczątkach", "\(reward) after \(stamps) stamps",
      "\(reward) после \(stamps) отметок", "\(reward) після \(stamps) штампів")
  }
  var rewardReady: String {
    t(
      "Nagroda czeka — pokaż kartę przy kasie", "Reward ready — show your card at the counter",
      "Награда ждёт — покажите карту на кассе", "Винагорода чекає — покажіть картку на касі")
  }
  func progress(_ stamps: Int, _ goal: Int) -> String {
    t(
      "\(stamps) z \(goal) pieczątek", "\(stamps) of \(goal) stamps",
      "\(stamps) из \(goal) отметок",
      "\(stamps) із \(goal) штампів")
  }
  var checkout: String {
    t("Pokaż przy kasie", "Show at the counter", "Покажите на кассе", "Покажіть на касі")
  }
  var cardNumber: String { t("Numer karty", "Card number", "Номер карты", "Номер картки") }
  var walletHint: String {
    t(
      "Zapisz ją w portfelu na następną wizytę.", "Keep it in your wallet for your next visit.",
      "Сохраните её в кошельке для следующего визита.",
      "Збережіть її в гаманці для наступного візиту.")
  }
  var flipBack: String {
    t("Pokaż pieczątki", "Show the stamps", "Показать отметки", "Показати штампи")
  }
  var joinIntro: String {
    t("Zbieraj pieczątki", "Collect stamps", "Собирайте отметки", "Збирайте штампи")
  }
  var joinText: String {
    t(
      "Pokaż kod przy kasie, żeby zebrać pieczątkę. Pełna karta to nagroda.",
      "Show your code at the counter to collect a stamp. Fill the card to claim your reward.",
      "Показывайте код на кассе и собирайте отметки. Заполните карту, чтобы получить награду.",
      "Показуйте код на касі, щоб збирати штампи. Заповніть картку й отримайте винагороду.")
  }
  var join: String { t("Załóż moją kartę", "Get my card", "Получить карту", "Отримати картку") }
  var creating: String {
    t("Tworzymy kartę…", "Creating your card…", "Создаём карту…", "Створюємо картку…")
  }
  var loading: String {
    t("Szukamy Twojej karty…", "Finding your card…", "Ищем вашу карту…", "Шукаємо вашу картку…")
  }
  var connection: String {
    t(
      "Brak połączenia. Spróbuj ponownie za chwilę.",
      "Couldn’t connect. Please try again in a moment.",
      "Нет соединения. Попробуйте ещё раз чуть позже.",
      "Не вдалося підключитися. Спробуйте трохи згодом.")
  }
  var retry: String { t("Spróbuj ponownie", "Try again", "Попробовать снова", "Спробувати ще раз") }
  var qr: String {
    t(
      "Kod QR Twojej karty", "Your loyalty card QR code", "QR-код вашей карты",
      "QR-код вашої картки")
  }
  var walletUnavailable: String {
    t(
      "Apple Wallet nie jest jeszcze dostępny.", "Apple Wallet isn’t available yet.",
      "Apple Wallet пока недоступен.", "Apple Wallet поки що недоступний.")
  }
  var powered: String { "Powered by" }
}

// MARK: - Home

struct VenueHomeScreen: View {
  let config: VenueGuestConfig
  let venue: VenueGuestLink
  let api: VenueGuestAPI
  @Binding var language: GuestLanguage
  /// Whether the loyalty card is turned to its code (a "/card" link opens it turned).
  @Binding var cardFlipped: Bool
  let wifiBusy: Bool
  let onMenu: () -> Void
  let onWiFi: () -> Void
  let onReview: (URL) -> Void

  @Environment(\.scenePhase) private var scenePhase
  @Environment(\.openURL) private var openURL
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var card: VenueLoyaltyCard?
  @State private var cardStatus: CardStatus = .loading
  @State private var stale = false
  @State private var joining = false
  @State private var freshKey = 0
  @State private var wallet: WalletSheet?
  @State private var walletFailed = false

  enum CardStatus { case loading, ready, failed }
  struct WalletSheet: Identifiable {
    let id = UUID()
    let controller: PKAddPassesViewController
  }

  private var theme: VenueHomeTheme { VenueHomeTheme(config.theme) }
  private var copy: VenueHomeCopy { VenueHomeCopy(language: language) }
  private var photo: URL? { venue.imageURL(config.photoUrl) }
  private var logo: URL? { venue.imageURL(config.logoUrl) }
  private var maps: URL? { venue.googleMapsURL(config.mapUrl) }
  private var reviewURL: URL? { venue.googleReviewURL(config.reviewUrl) }
  private var menuURL: URL? {
    venue.imageURL(config.menuPdf?[language.rawValue] ?? nil)
      ?? venue.imageURL(config.menuPdf?["pl"] ?? nil)
  }

  var body: some View {
    GeometryReader { viewport in
      let topInset = viewport.safeAreaInsets.top
      let screenHeight = viewport.size.height + topInset + viewport.safeAreaInsets.bottom
      let coverHeight = max(180, screenHeight * 0.25)
      ScrollView {
        VStack(spacing: 0) {
          ZStack(alignment: .top) {
            VenueCover(photo: photo, theme: theme)
              .frame(height: coverHeight)
            header.padding(.top, topInset + 12).padding(.horizontal, 18)
          }
          content
            .padding(.top, -30)
            .padding(.horizontal, 18)
            .padding(.bottom, 22)
        }
        .frame(maxWidth: 560)
        .frame(maxWidth: .infinity)
      }
      .scrollBounceBehavior(.basedOnSize)
      .ignoresSafeArea(.container, edges: .top)
    }
    .background(theme.paper.color.ignoresSafeArea())
    .foregroundStyle(theme.ink.color)
    .task(id: venue) { await refreshCard() }
    .task(id: scenePhase) {
      if scenePhase == .active { await refreshCard() }
    }
    // While the code is showing, watch for the stamp the counter gives.
    .task(id: cardFlipped && scenePhase == .active) {
      guard cardFlipped, scenePhase == .active else { return }
      while !Task.isCancelled {
        do { try await Task.sleep(for: .seconds(3)) } catch { return }
        await refreshCard()
      }
    }
    .sheet(item: $wallet) { sheet in
      WalletPresentation(controller: sheet.controller) { wallet = nil }
        .ignoresSafeArea()
    }
    .alert(copy.walletUnavailable, isPresented: $walletFailed) {
      Button("OK", role: .cancel) {}
    }
  }

  // MARK: Header (logo top left, language top right)

  private var header: some View {
    HStack(alignment: .top) {
      VenueHomeLogo(name: config.name ?? "", url: logo, theme: theme)
      Spacer(minLength: 12)
      VenueLanguagePill(language: $language, theme: theme)
    }
  }

  // MARK: Body

  private var content: some View {
    VStack(alignment: .leading, spacing: 16) {
      identity
      if let loyalty = config.loyalty {
        loyaltyCard(loyalty)
      }
      tiles
      footer
    }
  }

  private var identity: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text(config.name ?? "")
        .font(theme.font(30, 800))
        .tracking(-0.75)
        .fixedSize(horizontal: false, vertical: true)
        .accessibilityAddTraits(.isHeader)
      if let address = config.address, !address.isEmpty {
        let row = HStack(spacing: 5) {
          VenueIcon("LucideMapPin", size: 15).foregroundStyle(theme.accent.color)
          Text(address).font(theme.font(14)).foregroundStyle(theme.softInk.color)
          if maps != nil {
            VenueIcon("LucideNavigation", size: 13)
              .foregroundStyle(theme.softInk.color.opacity(0.75))
          }
        }
        if let maps {
          Link(destination: maps) { row }
            .accessibilityLabel("\(address) — \(copy.openInMaps)")
        } else {
          row
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  // MARK: Loyalty card

  private func loyaltyCard(_ loyalty: VenueGuestLoyalty) -> some View {
    let goal = card?.goal ?? loyalty.stampsRequired ?? 8
    let face = VenueLoyaltyFace(
      theme: theme, copy: copy, venueName: config.name ?? "", logo: logo,
      programName: loyalty.wording?.name, reward: loyalty.wording?.reward, goal: goal,
      stamps: card.map(\.stamps), rewardAvailable: !stale && (card?.rewardAvailable ?? false),
      freshKey: freshKey, stampIcon: loyalty.stampIcon ?? "finger-heart")
    return VenueFlipCard(flipped: cardFlipped, reduceMotion: reduceMotion) {
      face
    } back: {
      VenueCardBack(
        theme: theme, copy: copy, card: card, status: cardStatus, stale: stale,
        joining: joining,
        onJoin: { Task { await join() } },
        onRetry: { Task { await refreshCard() } },
        onWallet: { Task { await addToWallet() } })
    }
    .contentShape(.rect)
    .onTapGesture { turnCard() }
    .accessibilityElement(children: .contain)
    .accessibilityAction(named: cardFlipped ? copy.flipBack : copy.checkout) { turnCard() }
  }

  private func turnCard() {
    withAnimation(
      reduceMotion ? nil : .timingCurve(0.3, 1.2, 0.4, 1, duration: 0.85)
    ) { cardFlipped.toggle() }
  }

  // MARK: Tiles

  private struct TileItem: Identifiable {
    let id: String
    let icon: String
    let art: String
    let title: String
    let detail: String
    let action: () -> Void
  }

  private var tileItems: [TileItem] {
    var items: [TileItem] = []
    if menuURL != nil {
      items.append(
        TileItem(
          id: "menu", icon: "LucideBookOpen", art: "LucideBookOpenArt", title: copy.menuTitle,
          detail: copy.menuDetail, action: onMenu))
    }
    items.append(
      TileItem(
        id: "wifi", icon: "LucideWifi", art: "LucideWifiArt", title: copy.wifiTitle,
        detail: config.wifi.map { $0.ssid } ?? copy.wifiAskStaff, action: onWiFi))
    if let reviewURL {
      items.append(
        TileItem(
          id: "reviews", icon: "LucideStar", art: "LucideStarArt", title: copy.reviewTitle,
          detail: copy.reviewDetail, action: { onReview(reviewURL) }))
    }
    return items
  }

  private var tiles: some View {
    let items = tileItems
    let shades: [(VenueRGB, VenueRGB)] = [
      (theme.accent, theme.onAccent),
      (theme.accent.mixed(0.24, with: theme.paper), theme.ink),
      (theme.ink.mixed(0.11, with: theme.paper), theme.ink),
    ]
    func tile(_ index: Int, tall: Bool = false) -> some View {
      let item = items[index]
      return VenueServiceTile(
        icon: item.icon, art: item.art, title: item.title, detail: item.detail,
        background: shades[index].0, ink: shades[index].1, theme: theme, tall: tall,
        busy: item.id == "wifi" && wifiBusy, action: item.action)
    }
    return Group {
      if items.count == 3 {
        HStack(spacing: 12) {
          tile(0, tall: true)
          VStack(spacing: 12) {
            tile(1).frame(minHeight: 128)
            tile(2).frame(minHeight: 128)
          }
        }
        .fixedSize(horizontal: false, vertical: true)
      } else if items.count == 2 {
        HStack(spacing: 12) {
          tile(0).frame(minHeight: 128)
          tile(1).frame(minHeight: 128)
        }
        .fixedSize(horizontal: false, vertical: true)
      } else if items.count == 1 {
        tile(0).frame(minHeight: 128)
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(copy.services)
  }

  // MARK: Footer

  private var footer: some View {
    VStack(spacing: 5) {
      Text(copy.powered.uppercased())
        .font(theme.font(10.5, 600))
        .tracking(0.84)
        .foregroundStyle(theme.softInk.color)
        .opacity(0.8)
      PapuPayLogo(size: 22)
    }
    .frame(maxWidth: .infinity)
    .padding(.top, 10)
  }

  // MARK: Card state

  @MainActor private func refreshCard() async {
    let opened = venue
    if card == nil, let saved = api.cachedCard() { card = saved }
    do {
      let found = try await api.card()
      guard !Task.isCancelled, opened == venue else { return }
      let change = VenueStampObservation.record(found, venue: venue)
      if change == .stale {
        stale = true
        cardStatus = .ready
        return
      }
      if case .earned = change { freshKey += 1 }
      card = found.flatMap { $0.goal > 0 ? $0 : nil }
      stale = false
      cardStatus = .ready
    } catch is CancellationError {
      return
    } catch {
      guard opened == venue else { return }
      if card == nil { cardStatus = .failed } else { stale = true }
    }
  }

  @MainActor private func join() async {
    guard !joining else { return }
    joining = true
    defer { joining = false }
    do {
      guard let created = try await api.card(create: true) else {
        throw URLError(.badServerResponse)
      }
      _ = VenueStampObservation.record(created, venue: venue)
      withAnimation(reduceMotion ? nil : .spring(response: 0.37, dampingFraction: 0.85)) {
        card = created
        cardStatus = .ready
        stale = false
      }
    } catch {
      stale = true
    }
  }

  @MainActor private func addToWallet() async {
    do {
      let data = try await api.applePass(language: language)
      let pass = try PKPass(data: data)
      if PKPassLibrary.isPassLibraryAvailable(), PKPassLibrary().containsPass(pass),
        let url = pass.passURL
      {
        openURL(url)
        return
      }
      guard let controller = PKAddPassesViewController(pass: pass) else {
        throw URLError(.cannotDecodeContentData)
      }
      wallet = WalletSheet(controller: controller)
    } catch {
      walletFailed = true
    }
  }
}

// MARK: - Cover

/// A quarter of the screen: the venue's photo, solid for two thirds, then fading into the page.
private struct VenueCover: View {
  let photo: URL?
  let theme: VenueHomeTheme

  var body: some View {
    ZStack(alignment: .top) {
      // Behind the photo (and instead of one): the accent glowing from the top left.
      GeometryReader { box in
        ZStack {
          LinearGradient(
            colors: [theme.ink.mixed(0.22, with: theme.paper).color, theme.paper.color],
            startPoint: .top, endPoint: .bottom)
          RadialGradient(
            colors: [theme.accent.color.opacity(0.38), .clear],
            center: UnitPoint(x: 0.2, y: 0), startRadius: 0,
            endRadius: max(box.size.width, box.size.height) * 0.9)
        }
      }
      if let photo {
        GeometryReader { box in
          AsyncImage(url: photo) { image in
            image.resizable().scaledToFill()
          } placeholder: {
            Color.clear
          }
          .frame(width: box.size.width, height: box.size.height)
          .clipped()
          .mask(
            LinearGradient(
              stops: [
                .init(color: .black, location: 0), .init(color: .black, location: 0.66),
                .init(color: .black.opacity(0.45), location: 0.86),
                .init(color: .clear, location: 1),
              ], startPoint: .top, endPoint: .bottom)
          )
          // A light veil at the top keeps the logo and language legible on bright photos.
          .overlay(alignment: .top) {
            LinearGradient(
              colors: [.black.opacity(0.28), .clear], startPoint: .top, endPoint: .bottom
            )
            .frame(height: box.size.height * 0.45)
          }
        }
      }
    }
    .accessibilityHidden(true)
  }
}

// MARK: - Logo and language

/// The venue's logo as uploaded (transparency kept); its initial on the accent when there's none.
private struct VenueHomeLogo: View {
  let name: String
  let url: URL?
  let theme: VenueHomeTheme

  var body: some View {
    Group {
      if let url {
        AsyncImage(url: url) { phase in
          if let image = phase.image {
            image.resizable().scaledToFit()
              .shadow(color: .black.opacity(0.22), radius: 5, y: 4)
          } else if phase.error != nil {
            initial
          } else {
            Color.clear
          }
        }
      } else {
        initial
      }
    }
    .frame(width: 54, height: 54)
    .accessibilityLabel(name)
  }

  private var initial: some View {
    Text(String(name.trimmingCharacters(in: .whitespaces).prefix(1)).uppercased())
      .font(.system(size: 24, weight: .heavy))
      .foregroundStyle(theme.onAccent.color)
      .frame(width: 54, height: 54)
      .background(theme.accent.color, in: .rect(cornerRadius: 16))
      .overlay {
        RoundedRectangle(cornerRadius: 16).strokeBorder(theme.paper.color.opacity(0.55))
      }
      .shadow(color: .black.opacity(0.45), radius: 10, y: 8)
  }
}

private struct VenueLanguagePill: View {
  @Binding var language: GuestLanguage
  let theme: VenueHomeTheme

  var body: some View {
    Menu {
      Picker(language.text("Język", "Language", "Язык", "Мова"), selection: $language) {
        ForEach(GuestLanguage.allCases, id: \.self) { value in Text(value.label).tag(value) }
      }
    } label: {
      HStack(spacing: 5) {
        VenueIcon("LucideEarth", size: 16)
        Text(language.rawValue.uppercased()).font(.system(size: 13, weight: .bold))
        VenueIcon("LucideChevronDown", size: 13)
      }
      .foregroundStyle(theme.ink.color)
      .padding(.horizontal, 12)
      .frame(minHeight: 38)
      .background(.ultraThinMaterial, in: .capsule)
      .background(theme.paper.color.opacity(0.8), in: .capsule)
      .overlay { Capsule().strokeBorder(theme.paper.color.opacity(0.6)) }
      .contentShape(.capsule)
    }
    .accessibilityLabel(language.text("Język", "Language", "Язык", "Мова"))
    .accessibilityValue(language.label)
  }
}

// MARK: - Icons and brand

/// A Lucide (or PapuPay) icon from the asset catalog, tinted by the foreground style.
struct VenueIcon: View {
  let name: String
  let size: CGFloat
  init(_ name: String, size: CGFloat) {
    self.name = name
    self.size = size
  }
  var body: some View {
    Image(name).resizable().renderingMode(.template).scaledToFit()
      .frame(width: size, height: size)
      .accessibilityHidden(true)
  }
}

/// The one PapuPay logo: the papaya mark and "papu" in green, "pay" in papaya orange.
struct PapuPayLogo: View {
  var size: CGFloat = 22
  var body: some View {
    HStack(spacing: size * 0.16) {
      Image("PapuPayMark").resizable().scaledToFit()
        .frame(width: size * 100 / 104, height: size)
      (Text("papu").foregroundStyle(Color(hex: "173D2B"))
        + Text("pay").foregroundStyle(Color(hex: "FF7938")))
        .font(.custom("PapuOutfit-800", fixedSize: size * 0.82))
        .tracking(-size * 0.82 * 0.04)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("PapuPay")
  }
}

/// The card's emblem: a faceted diamond in the venue's accent, lighter towards the top.
private struct VenueDiamond: View {
  let accent: VenueRGB
  var body: some View {
    ZStack {
      facet("DiamondBase", accent.mixed(0.86, with: .white).color)
      facet("DiamondSide", accent.mixed(0.60, with: .white).color)
      facet("DiamondTop", accent.mixed(0.32, with: .white).color)
      facet("DiamondShade", Color.black.opacity(0.1))
    }
    .frame(width: 34, height: 34)
    .accessibilityHidden(true)
  }
  private func facet(_ name: String, _ color: Color) -> some View {
    Image(name).resizable().renderingMode(.template).scaledToFit().foregroundStyle(color)
  }
}

// MARK: - Loyalty card face

/// The loyalty card as on the web (LoyaltyCardFace): the venue's ink as the card, its paper as text.
private struct VenueLoyaltyFace: View {
  let theme: VenueHomeTheme
  let copy: VenueHomeCopy
  let venueName: String
  let logo: URL?
  let programName: String?
  let reward: String?
  let goal: Int
  /// Nil before the guest has a card: the face then invites them to get one.
  let stamps: Int?
  let rewardAvailable: Bool
  let freshKey: Int
  let stampIcon: String

  private var card: Color { theme.ink.color }
  private var text: Color { theme.paper.color }
  private var soft: Color { theme.paper.color.opacity(0.62) }
  private var line: Color { theme.paper.color.opacity(0.34) }
  private var earned: Int { min(max(stamps ?? 0, 0), goal) }
  private var title: String {
    let name = programName?.trimmingCharacters(in: .whitespaces) ?? ""
    return name.isEmpty ? venueName : name
  }
  private var footer: String? {
    if rewardAvailable { return copy.rewardReady }
    guard let reward = reward?.trimmingCharacters(in: .whitespaces), !reward.isEmpty else {
      return nil
    }
    return copy.rewardAfter(goal, reward)
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 14) {
      head.padding(.bottom, 4)
      if goal <= 10 {
        stampsRow
      } else {
        progressBar
      }
      if let footer {
        VStack(alignment: .leading, spacing: 0) {
          Rectangle().fill(text.opacity(0.16)).frame(height: 1)
          HStack(spacing: 6) {
            VenueIcon("LucideGiftFooter", size: 13)
            Text(footer).font(theme.font(12.5, rewardAvailable ? 600 : 400))
          }
          .foregroundStyle(rewardAvailable ? text : soft)
          .padding(.top, 10)
        }
      }
    }
    .padding(.top, 16)
    .padding(.horizontal, 18)
    .padding(.bottom, 14)
    .frame(maxWidth: .infinity, alignment: .leading)
    .foregroundStyle(text)
    .background { VenueCardSurface(card: theme.ink, text: theme.paper, highlight: .topTrailing) }
    .overlay {
      if rewardAvailable {
        RoundedRectangle(cornerRadius: 24).strokeBorder(theme.accent.color, lineWidth: 2)
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(title)
    .accessibilityValue(stamps == nil ? copy.getCard : copy.progress(earned, goal))
  }

  private var head: some View {
    HStack(spacing: 11) {
      VenueDiamond(accent: theme.accent)
      VStack(alignment: .leading, spacing: 1) {
        Text(title).font(theme.font(16, 700)).tracking(-0.16).lineLimit(1)
        Text("Loyalty card").font(theme.font(12)).foregroundStyle(soft).lineLimit(1)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      if stamps == nil {
        HStack(spacing: 4) {
          Text(copy.getCard).font(theme.font(12.5, 700))
          VenueIcon("LucideArrowRight", size: 14)
        }
        .foregroundStyle(card)
        .padding(.vertical, 6)
        .padding(.horizontal, 10)
        .background(text, in: .capsule)
      } else {
        Text("\(earned)/\(goal)").font(theme.font(15, 700)).monospacedDigit()
      }
    }
  }

  private var stampsRow: some View {
    VenueStampFlow {
      ForEach(0..<goal, id: \.self) { index in
        let isEarned = index < earned
        let isLast = index == goal - 1
        ZStack {
          Circle().fill(isEarned ? text : .clear)
          if !isEarned { Circle().strokeBorder(line, lineWidth: 1.5) }
          if isEarned {
            earnedIcon.foregroundStyle(card)
          } else if isLast {
            VenueIcon("LucideGift", size: 15).foregroundStyle(soft)
          }
        }
        .aspectRatio(1, contentMode: .fit)
        .id(isEarned && index == earned - 1 ? "fresh-\(freshKey)" : "\(index)")
        .transition(.scale(scale: 0.4).combined(with: .opacity))
      }
    }
  }

  @ViewBuilder private var earnedIcon: some View {
    switch stampIcon {
    case "heart": VenueIcon("LucideHeartFilled", size: 19)
    case "star": VenueIcon("LucideStarFilled", size: 19)
    case "coffee": VenueIcon("LucideCoffee", size: 19)
    case "check": VenueIcon("LucideCheck", size: 19)
    case "logo":
      if let logo {
        AsyncImage(url: logo) { image in
          image.resizable().scaledToFit()
        } placeholder: {
          VenueIcon("LucideCheckLogo", size: 16)
        }
        .padding(4)
      } else {
        VenueIcon("LucideCheckLogo", size: 16)
      }
    default: VenueIcon("FingerHeart", size: 22)
    }
  }

  private var progressBar: some View {
    HStack(spacing: 8) {
      GeometryReader { box in
        ZStack(alignment: .leading) {
          Capsule().fill(line)
          Capsule().fill(text)
            .frame(width: box.size.width * CGFloat(earned) / CGFloat(max(goal, 1)))
        }
        .frame(height: 8)
        .frame(maxHeight: .infinity)
      }
      VenueIcon("LucideGift", size: 15).foregroundStyle(soft)
    }
    .frame(height: 24)
  }
}

/// Stamps close together, shrinking (34 down to 28 points) to keep one line, wrapping past that.
private struct VenueStampFlow: Layout {
  var spacing: CGFloat = 5
  var smallest: CGFloat = 28
  var largest: CGFloat = 34

  private func metrics(_ count: Int, _ width: CGFloat) -> (size: CGFloat, perLine: Int) {
    guard count > 0 else { return (largest, 1) }
    let perLine = min(count, max(1, Int((width + spacing) / (smallest + spacing))))
    let size = (width - spacing * CGFloat(perLine - 1)) / CGFloat(perLine)
    return (min(largest, max(smallest, size)), perLine)
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width = proposal.width ?? 300
    let (size, perLine) = metrics(subviews.count, width)
    let lines = Int((Double(subviews.count) / Double(perLine)).rounded(.up))
    return CGSize(
      width: width, height: CGFloat(lines) * size + CGFloat(max(0, lines - 1)) * spacing)
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    let (size, perLine) = metrics(subviews.count, bounds.width)
    for (index, subview) in subviews.enumerated() {
      let x = bounds.minX + CGFloat(index % perLine) * (size + spacing)
      let y = bounds.minY + CGFloat(index / perLine) * (size + spacing)
      subview.place(
        at: CGPoint(x: x, y: y), proposal: ProposedViewSize(width: size, height: size))
    }
  }
}

/// The card's colour with a soft light in one corner and a fine top edge, as on the web.
private struct VenueCardSurface: View {
  let card: VenueRGB
  let text: VenueRGB
  let highlight: UnitPoint

  var body: some View {
    GeometryReader { box in
      RoundedRectangle(cornerRadius: 24)
        .fill(card.color)
        .overlay {
          RadialGradient(
            colors: [text.color.opacity(0.09), .clear], center: highlight, startRadius: 0,
            endRadius: max(box.size.width, box.size.height) * 0.7
          )
          .clipShape(.rect(cornerRadius: 24))
        }
        .overlay(alignment: .top) {
          RoundedRectangle(cornerRadius: 24).strokeBorder(text.color.opacity(0.12), lineWidth: 1)
            .mask(
              LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .center))
        }
        .shadow(color: card.color.opacity(0.85 * 0.35), radius: 12, y: 14)
    }
  }
}

// MARK: - Card back

/// The back of the card (CardBack.tsx): the code to show at the counter beside the card number
/// and the Apple Wallet button; before the guest has a card, the step to get one.
private struct VenueCardBack: View {
  let theme: VenueHomeTheme
  let copy: VenueHomeCopy
  let card: VenueLoyaltyCard?
  let status: VenueHomeScreen.CardStatus
  let stale: Bool
  let joining: Bool
  let onJoin: () -> Void
  let onRetry: () -> Void
  let onWallet: () -> Void

  private var text: Color { theme.paper.color }
  private var soft: Color { theme.paper.color.opacity(0.66) }

  var body: some View {
    Group {
      if let card {
        code(card)
      } else {
        joinStep
      }
    }
    .padding(14)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .foregroundStyle(text)
    .background {
      VenueCardSurface(card: theme.ink, text: theme.paper, highlight: .bottomLeading)
    }
  }

  private func code(_ card: VenueLoyaltyCard) -> some View {
    HStack(alignment: .top, spacing: 14) {
      // The code fills the card's height, square, on white.
      Group {
        if let image = CheckoutQR.image(card.checkout) {
          Image(uiImage: image).interpolation(.none).resizable().scaledToFit()
        } else {
          Color.white
        }
      }
      .padding(8)
      .background(.white, in: .rect(cornerRadius: 16))
      .aspectRatio(1, contentMode: .fit)
      .accessibilityLabel(copy.qr)

      VStack(alignment: .leading, spacing: 8) {
        VStack(alignment: .leading, spacing: 5) {
          Text(copy.checkout).font(theme.font(16, 750)).tracking(-0.16)
            .accessibilityAddTraits(.isHeader)
          VStack(alignment: .leading, spacing: 1) {
            Text(copy.cardNumber).font(theme.font(11.5)).foregroundStyle(soft)
            Text(card.code).font(.system(size: 16, weight: .bold, design: .monospaced))
              .tracking(1.92)
          }
        }
        Spacer(minLength: 0)
        VStack(alignment: .leading, spacing: 6) {
          Text(copy.walletHint).font(theme.font(11.5)).foregroundStyle(soft)
            .fixedSize(horizontal: false, vertical: true)
          Button(action: onWallet) {
            HStack(spacing: 7) {
              Image("AppleWalletIcon").resizable().frame(width: 20, height: 20)
                .clipShape(.rect(cornerRadius: 5))
              Text("Apple Wallet").font(.system(size: 12.5, weight: .semibold))
            }
            .foregroundStyle(.white)
            .padding(.leading, 6)
            .padding(.trailing, 10)
            .frame(height: 30)
            .background(.black, in: .rect(cornerRadius: 9))
            .overlay {
              RoundedRectangle(cornerRadius: 9).strokeBorder(.white.opacity(0.28))
            }
          }
          .buttonStyle(PressStyle())
          .accessibilityLabel("Add to Apple Wallet")
        }
      }
      .frame(maxHeight: .infinity, alignment: .top)
    }
  }

  private var joinStep: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(copy.joinIntro).font(theme.font(16, 750)).tracking(-0.16)
        .accessibilityAddTraits(.isHeader)
      switch status {
      case .loading:
        Text(copy.loading).font(theme.font(12)).foregroundStyle(soft)
      case .failed:
        Text(copy.connection).font(theme.font(12, 600))
        backButton(copy.retry, action: onRetry)
      case .ready:
        Text(copy.joinText).font(theme.font(13)).foregroundStyle(soft)
          .fixedSize(horizontal: false, vertical: true)
        backButton(joining ? copy.creating : copy.join, arrow: true, action: onJoin)
          .disabled(joining)
        if stale { Text(copy.connection).font(theme.font(12, 600)) }
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
  }

  private func backButton(_ title: String, arrow: Bool = false, action: @escaping () -> Void)
    -> some View
  {
    Button(action: action) {
      HStack(spacing: 8) {
        Text(title).font(theme.font(15, 700))
        if arrow { VenueIcon("LucideArrowRight", size: 17) }
      }
      .foregroundStyle(theme.ink.color)
      .frame(maxWidth: .infinity, minHeight: 40)
      .padding(.horizontal, 18)
      .background(text, in: .capsule)
    }
    .buttonStyle(PressStyle())
  }
}

// MARK: - Flip

/// A card that turns over in 3D. The front sets the height; the back is laid over it at
/// exactly that size, so turning never changes the height.
private struct VenueFlipCard<Front: View, Back: View>: View {
  let flipped: Bool
  let reduceMotion: Bool
  @ViewBuilder let front: Front
  @ViewBuilder let back: Back

  var body: some View {
    let angle: Double = flipped ? 180 : 0
    front
      .modifier(VenueFaceVisibility(angle: angle, isBack: false))
      .allowsHitTesting(!flipped)
      .accessibilityHidden(flipped)
      .overlay {
        back
          .rotation3DEffect(.degrees(180), axis: (x: 0, y: 1, z: 0))
          .modifier(VenueFaceVisibility(angle: angle, isBack: true))
          .allowsHitTesting(flipped)
          .accessibilityHidden(!flipped)
      }
      .rotation3DEffect(.degrees(angle), axis: (x: 0, y: 1, z: 0), perspective: 0.4)
  }
}

/// Shows a face only while it's turned towards the guest (the angle animates through 90°).
private struct VenueFaceVisibility: ViewModifier, Animatable {
  var angle: Double
  let isBack: Bool
  var animatableData: Double {
    get { angle }
    set { angle = newValue }
  }
  func body(content: Content) -> some View {
    content.opacity((angle >= 90) == isBack ? 1 : 0)
  }
}

// MARK: - Service tile

/// One of the venue's services: a coloured block with its icon, big and small.
private struct VenueServiceTile: View {
  let icon: String
  let art: String
  let title: String
  let detail: String
  let background: VenueRGB
  let ink: VenueRGB
  let theme: VenueHomeTheme
  let tall: Bool
  let busy: Bool
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      VStack(alignment: .leading, spacing: 14) {
        HStack(alignment: .top) {
          VenueIcon(icon, size: 21)
            .foregroundStyle(theme.ink.color)
            .frame(width: 42, height: 42)
            .background(theme.paper.color.opacity(0.88), in: .circle)
            .shadow(color: .black.opacity(0.35), radius: 7, y: 6)
          Spacer(minLength: 0)
          Group {
            if busy {
              ProgressView().controlSize(.mini).tint(ink.color)
            } else {
              VenueIcon("LucideArrowUpRight", size: 16)
            }
          }
          .foregroundStyle(ink.color)
          .frame(width: 28, height: 28)
          .background(ink.color.opacity(0.12), in: .circle)
        }
        Spacer(minLength: 0)
        VStack(alignment: .leading, spacing: 2) {
          Text(title).font(theme.font(17, 750)).tracking(-0.255)
          Text(detail).font(theme.font(12.5)).foregroundStyle(ink.color.opacity(0.72))
            .fixedSize(horizontal: false, vertical: true)
        }
        .multilineTextAlignment(.leading)
      }
      .padding(14)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      .foregroundStyle(ink.color)
      .background(alignment: .bottomTrailing) {
        // The icon again, large and faint in the corner.
        VenueIcon(art, size: tall ? 132 : 92)
          .foregroundStyle(ink.color)
          .opacity(0.12)
          .rotationEffect(.degrees(-12))
          .offset(x: 18, y: 20)
      }
      .background(background.color)
      .clipShape(.rect(cornerRadius: 24))
      .shadow(color: theme.ink.color.opacity(0.7 * 0.3), radius: 10, y: 12)
      .contentShape(.rect(cornerRadius: 24))
    }
    .buttonStyle(PressStyle())
    .accessibilityElement(children: .combine)
  }
}
