import NetworkExtension
import SwiftUI
import UIKit

struct VenueGuestPalette {
  let language: GuestLanguage
  var isSweeto = false

  var theme: VenueGuestTheme?
  var stamp: Image?
  var stampUsesLogo = false
  // Sweeto's original animated seal is the default until a different icon is chosen.
  var usesSweetoSeal: Bool { isSweeto && stamp == nil }
  var paper: Color { theme?.background.map(Color.init(hex:)) ?? Papu.cream }
  var surface: Color { theme?.surface.map(Color.init(hex:)) ?? Color(hex: "FFF9EE") }
  var frosting: Color { readable(theme?.ink, preferred: "FFF8E9", fallback: Papu.cream) }
  var ink: Color { theme?.ink.map(Color.init(hex:)) ?? Papu.ink }
  var forest: Color { ink }
  var primary: Color { theme?.accent.map(Color.init(hex:)) ?? Papu.orange }

  private func readable(_ background: String?, preferred: String?, fallback: Color) -> Color {
    func luminance(_ hex: String?) -> Double? {
      guard let hex,
        let rgb = Int(hex.trimmingCharacters(in: CharacterSet(charactersIn: "#")), radix: 16)
      else { return nil }
      func channel(_ shift: Int) -> Double {
        let c = Double((rgb >> shift) & 255) / 255
        return c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4)
      }
      return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0)
    }
    guard let a = luminance(background), let b = luminance(preferred) else { return fallback }
    if (max(a, b) + 0.05) / (min(a, b) + 0.05) >= 4.5 { return fallback }
    return a > 0.179 ? .black : .white
  }
  var peach: Color { isSweeto ? Papu.butter : Color(hex: "FFB78D") }
  var muted: Color { theme?.muted.map(Color.init(hex:)) ?? Papu.muted }
  var line: Color { isSweeto ? Papu.line : Color(hex: "E6D8C1") }
  var onAccent: Color { readable(theme?.accent, preferred: theme?.ink, fallback: ink) }
  var actionCorner: CGFloat { isSweeto ? 24 : 16 }
  var loadingVenue: String {
    language.text(
      "Wczytywanie lokalu…", "Loading venue…", "Загрузка заведения…",
      "Завантажуємо заклад…", "جارٍ تحميل بيانات المكان…")
  }

  func display(_ style: Font.TextStyle) -> Font {
    let size: CGFloat =
      switch style {
      case .largeTitle: 36
      case .title: 29
      case .title2: 24
      default: 18
      }
    if language == .ar { return .system(style, weight: .heavy) }
    let face = theme?.customFont ?? (theme?.motionTheme == "default" ? nil : theme?.font)
    if face == "serif" { return .system(style, design: .serif, weight: .heavy) }
    if face == "system" { return .system(style, weight: .heavy) }
    if isSweeto {
      return .custom("Nunito-Black", size: size, relativeTo: style)
    }
    return language.usesCyrillic
      ? .system(style, weight: .heavy)
      : .custom("PapuDisplay-ExtraBold", size: size, relativeTo: style)
  }
}

struct PapupayGuestView: View {
  @AppStorage("papupay-native-language") private var language: GuestLanguage =
    GuestLanguage.preferred(Locale.preferredLanguages)
  @Namespace private var paperTransition
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.scenePhase) private var scenePhase
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.openURL) private var openURL
  @State private var path: [VenueGuestScreen] = []
  // No venue is built in: the guest's QR or NFC link names it, and the full app reopens the last one.
  @State private var link: VenueGuestLink? = VenueGuestLink.lastOpened
  @State private var homeStamps: VenueLoyaltyCard?
  @State private var homeStampsAreSaved = false
  // A pending or failed read is not an empty card.
  @State private var homeStampState = HomeStampState.loading
  @State private var ticketPull: CGFloat = 0
  @State private var config: VenueGuestConfig?
  @State private var configFailed = false
  @State private var stampArtwork: (url: URL, image: Image)?
  @State private var badLink = false
  @State private var waitingForInvocation = Self.isAppClip
  @State private var walletRecovery: VenueWalletRecovery?
  @State private var membershipRevision = UUID()
  @State private var wifiBusy = false
  @State private var wifiAccepted = false
  @State private var wifiFailed = false
  @State private var wifiDetails: VenueGuestWiFi?
  #if !PAPUPAY_APP_CLIP
    @AppStorage("papupay-native-resumed-clip-on-launch") private var resumedClipOnLaunch = false
    @State private var handledInvocation = false
  #endif

  private var palette: VenueGuestPalette {
    var colors = VenueGuestPalette(language: language, isSweeto: isSweeto, theme: config?.theme)
    if let stampArtwork, stampArtwork.url == stampLogoURL {
      colors.stamp = stampArtwork.image
      colors.stampUsesLogo = true
    } else if config?.loyalty?.stampIcon == "logo" {
      colors.stamp = Image(systemName: "checkmark")
    } else if let symbol = config?.loyalty?.stampSymbol {
      colors.stamp = Image(systemName: symbol)
    }
    return colors
  }
  private var stampLogoURL: URL? {
    guard config?.loyalty?.stampIcon == "logo" else { return nil }
    return venueLogo(onPhoto: false)
  }
  private var venue: VenueGuestLink { link ?? .unset }
  private var api: VenueGuestAPI { VenueGuestAPI(venue: venue) }
  private var isSweeto: Bool { venue.slug == "sweeto" }
  private var venueName: String { config?.name ?? "" }
  private var address: String { config?.address ?? "" }
  private var venueCover: URL? { venue.imageURL(config?.photoUrl) }
  private func venueLogo(onPhoto: Bool) -> URL? {
    venue.imageURL(onPhoto ? (config?.logoWhiteUrl ?? config?.logoUrl) : config?.logoUrl)
  }
  private var maps: URL? { venue.googleMapsURL(config?.mapUrl) }
  private var reviewURL: URL? {
    config?.features?.reviews == false ? nil : venue.googleReviewURL(config?.reviewUrl)
  }
  private var programUnavailable: Bool { config != nil && config?.loyalty == nil }
  private var guestWiFiDetails: VenueGuestWiFi? { wifiDetails ?? config?.wifi }
  private var portal: URL? { venue.imageURL(config?.wifiUrl) }
  private var previewWiFi: Bool { config?.previewsWiFi(at: venue) == true }
  private var hasWifi: Bool {
    config?.features?.wifi != false && (portal != nil || guestWiFiDetails != nil || previewWiFi)
  }
  private var hasFeedback: Bool { config?.features?.feedback == true }
  private var hasLoyalty: Bool { config?.features?.loyalty != false }
  private func available(_ screen: VenueGuestScreen) -> Bool {
    switch screen {
    case .menu: hasMenu
    case .wifi: hasWifi
    case .reviews: reviewURL != nil
    case .feedback: hasFeedback
    case .card, .checkout: hasLoyalty
    }
  }
  private var translatedMenuURL: URL? { venue.imageURL(config?.menuPdf?[language.rawValue] ?? nil) }
  private var venueMenuPDF: URL? {
    if let translatedMenuURL { return translatedMenuURL }
    for key in ["pl", "en", "ru", "uk", "ar"] {
      if let url = venue.imageURL(config?.menuPdf?[key] ?? nil) { return url }
    }
    return nil
  }
  private var hasMenu: Bool {
    config?.features?.menu != false && (config?.menuItems?.isEmpty == false || venueMenuPDF != nil)
  }

  private func t(_ pl: String, _ en: String, _ ru: String, _ uk: String, _ ar: String) -> String {
    language.text(pl, en, ru, uk, ar)
  }

  var body: some View {
    NavigationStack(path: $path) {
      home
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(.hidden, for: .navigationBar)
        .navigationDestination(for: VenueGuestScreen.self) { screen in
          guestDestination(screen)
            .modifier(
              GuestPaperNavigation(
                screen: screen, namespace: paperTransition, isDestination: true,
                reduceMotion: reduceMotion || (isSweeto && screen == .menu)
              ))
        }
    }
    .tint(palette.ink)
    .preferredColorScheme(path.isEmpty ? .dark : .light)
    .environment(\.locale, Locale(identifier: language.rawValue))
    .environment(\.layoutDirection, language == .ar ? .rightToLeft : .leftToRight)
    .onChange(of: path) { _, screens in
      if screens.isEmpty { walletRecovery = nil }
      if screens.last != .wifi {
        wifiDetails = nil
        wifiFailed = false
      }
    }
    .onOpenURL(perform: follow)
    .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
      if let url = activity.webpageURL {
        follow(url)
      } else {
        waitingForInvocation = false
        badLink = true
      }
    }
    // A cold App Clip can become active before iOS delivers the invocation URL.
    // Only the missing-link fallback waits. A valid link starts loading immediately.
    .task(id: scenePhase == .active && link == nil && waitingForInvocation) {
      guard scenePhase == .active, link == nil, waitingForInvocation else { return }
      do { try await Task.sleep(for: .seconds(2)) } catch { return }
      if !Task.isCancelled, link == nil { waitingForInvocation = false }
    }
    .task(id: scenePhase == .active ? link : nil) {
      if scenePhase == .active { await load() }
    }
    // Load once per venue, regardless of how many stamps the guest has collected.
    .task(id: stampLogoURL) {
      stampArtwork = nil
      guard let url = stampLogoURL, let (data, _) = try? await URLSession.shared.data(from: url),
        !Task.isCancelled, stampLogoURL == url, let image = UIImage(data: data)
      else { return }
      stampArtwork = (url, Image(uiImage: image))
    }
    .task(id: path.isEmpty && scenePhase == .active && !configFailed ? link : nil) {
      await refreshHomeStamps()
    }
    .alert(
      t(
        "Sprawdź kod", "Check your QR code", "Проверьте QR-код", "Перевірте QR-код",
        "تحقّق من رمز QR"),
      isPresented: $badLink
    ) {
      Button("OK", role: .cancel) {}
    } message: {
      Text(
        t(
          "Zeskanuj ponownie kod lokalu.", "Scan the venue’s QR code again.",
          "Отсканируйте QR-код заведения ещё раз.", "Відскануйте QR-код закладу ще раз.",
          "امسح رمز QR الخاص بالمكان مرة أخرى."))
    }
    .alert(
      t(
        "Ustawienia Wi-Fi zapisane", "Wi-Fi settings added", "Настройки Wi-Fi добавлены",
        "Параметри Wi-Fi додано", "تمت إضافة إعدادات الواي فاي"), isPresented: $wifiAccepted
    ) {
      Button("OK", role: .cancel) {}
    } message: {
      Text(wifiDetails?.ssid ?? config?.wifi?.ssid ?? "")
    }
    #if !PAPUPAY_APP_CLIP
      .task { resumeClipCardOnLaunch() }
    #endif
  }

  private func guestDestination(_ screen: VenueGuestScreen) -> some View {
    Group {
      if available(screen) {
        destination(screen)
      } else if config == nil && !configFailed {
        if screen == .menu {
          VenueMenuSkeleton(palette: palette)
        } else {
          VenueFeatureSkeleton(palette: palette)
        }
      } else {
        Color.clear.onAppear { popGuestScreen() }
      }
    }
    .safeAreaInset(edge: .top, spacing: 0) { destinationHeader }
    .toolbar(.hidden, for: .navigationBar)
    .accessibilityAction(.escape, popGuestScreen)
  }

  @ViewBuilder private var destinationIdentity: some View {
    if config == nil && !configFailed {
      Capsule().fill(palette.ink.opacity(0.1))
        .frame(width: 86, height: 17).accessibilityHidden(true)
    } else if isSweeto {
      VenueIdentityMark(
        name: venueName, isSweeto: true, logo: venueLogo(onPhoto: false), ink: palette.ink,
        width: dynamicTypeSize.isAccessibilitySize ? 83 : 113
      )
    } else {
      VenueIdentityMark(
        name: venueName, isSweeto: false, logo: venue.imageURL(config?.logoUrl),
        ink: palette.ink, width: 100
      )
    }
  }

  private func popGuestScreen() {
    if !path.isEmpty { path.removeLast() }
  }

  private var destinationHeader: some View {
    Group {
      if dynamicTypeSize.isAccessibilitySize {
        HStack(spacing: 8) {
          destinationBack
          destinationIdentity.frame(maxWidth: .infinity, alignment: .leading)
          languagePicker(ink: palette.ink, outlined: isSweeto)
        }
      } else {
        ZStack {
          destinationIdentity
          HStack {
            destinationBack
            Spacer(minLength: 0)
            languagePicker(ink: palette.ink, outlined: isSweeto)
          }
        }
      }
    }
    .foregroundStyle(palette.ink)
    .padding(.horizontal, isSweeto ? 20 : 18)
    .padding(.vertical, 5)
    .background(isSweeto ? palette.surface : palette.paper)
    .overlay(alignment: .bottom) {
      Rectangle().fill(palette.line).frame(height: 1)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
  }

  private var destinationBack: some View {
    Button(action: popGuestScreen) {
      Image(systemName: "chevron.backward")
        .font(.system(size: 16, weight: .semibold))
        .frame(width: 44, height: 44)
        .foregroundStyle(palette.ink)
        .background(isSweeto ? palette.peach : palette.surface, in: .circle)
        .overlay {
          if !isSweeto { Circle().strokeBorder(palette.line).allowsHitTesting(false) }
        }
        .contentShape(.circle)
    }
    .buttonStyle(.plain)
    .accessibilityLabel(t("Wstecz", "Back", "Назад", "Назад", "رجوع"))
    .accessibilitySortPriority(1)
  }

  private func languagePicker(ink: Color, onPhoto: Bool = false, outlined: Bool = false)
    -> some View
  {
    Menu {
      Picker(t("Język", "Language", "Язык", "Мова", "اللغة"), selection: $language) {
        ForEach(GuestLanguage.allCases, id: \.self) { value in Text(value.label).tag(value) }
      }
    } label: {
      HStack(spacing: 5) {
        Image(systemName: "globe").font(.system(size: 15, weight: .medium))
        Text(language.rawValue.uppercased()).font(
          .system(.footnote, design: .monospaced, weight: .semibold))
        Image(systemName: "chevron.down").font(.system(size: 9, weight: .bold))
      }
      .foregroundStyle(ink)
      .padding(.horizontal, onPhoto || outlined ? 11 : 4)
      .frame(minWidth: 44, minHeight: 44)
      .background(
        onPhoto ? palette.forest.opacity(0.82) : outlined ? palette.surface : .clear, in: .capsule
      )
      .overlay {
        if onPhoto || outlined {
          Capsule().strokeBorder(onPhoto ? ink.opacity(0.32) : palette.line)
            .allowsHitTesting(false)
        }
      }
      .contentShape(.capsule)
    }
    .accessibilityLabel(t("Język", "Language", "Язык", "Мова", "اللغة"))
    .accessibilityValue(language.label)
  }

  @ViewBuilder private var home: some View {
    if config != nil || (!configFailed && (link != nil || waitingForInvocation)) {
      VenueHome(
        palette: palette, loading: config == nil, hasPhoto: venueCover != nil, hasMenu: hasMenu,
        stamps: homeStamps, stampState: homeStampState,
        goal: config?.loyalty?.stampsRequired,
        programUnavailable: programUnavailable, caption: ticketCaption,
        hasLoyalty: hasLoyalty, hasWifi: hasWifi, portal: portal, hasFeedback: hasFeedback,
        ticketPull: ticketPull, pull: { ticketPull = $0 },
        release: { releaseTicket(open: $0) }, openCard: openTicket,
        openReview: reviewURL.map { url in { review(url) } }, transition: paperTransition,
        header: { heroHeader },
        cover: { venuePhotograph },
        footer: {
          VStack(spacing: 0) {
            homeFooter
            privacyLink
          }
        }
      )
    } else {
      venueStatus
    }
  }

  private var heroHeader: some View {
    HStack(spacing: 8) {
      if config == nil {
        Capsule().fill(palette.frosting.opacity(0.16))
          .frame(width: 132, height: 22).accessibilityHidden(true)
      } else {
        homeVenueIdentity
      }
      Spacer(minLength: 0)
      if let url = config?.instagramURL, let handle = config?.instagram {
        Link(destination: url) {
          ZStack {
            RoundedRectangle(cornerRadius: 5.5).stroke(lineWidth: 1.9)
            Circle().stroke(lineWidth: 1.9).frame(width: 8.5, height: 8.5)
            Circle().fill().frame(width: 2.4, height: 2.4).offset(x: 5, y: -5)
          }
          .frame(width: 19, height: 19)
          .foregroundStyle(palette.frosting)
          .frame(width: 44, height: 44)
          .background(palette.forest.opacity(0.74), in: .circle)
          .overlay { Circle().strokeBorder(palette.frosting.opacity(0.42)) }
          .contentShape(.circle)
        }
        .accessibilityLabel("Instagram @" + handle)
        .layoutPriority(1)
      }
      languagePicker(ink: palette.frosting, onPhoto: true)
    }
  }

  private var venuePhotograph: some View {
    GeometryReader { frame in
      GuestCoverArt(
        palette: palette, remotePhoto: venueCover, loading: config == nil,
        cutout: config?.bannerMode == "cutout"
      )
      .frame(width: frame.size.width, height: frame.size.height)
      .clipped()
      .overlay {
        LinearGradient(
          stops: [
            .init(color: .black.opacity(0.58), location: 0),
            .init(color: .clear, location: 0.58),
          ],
          startPoint: .top, endPoint: .bottom)
      }
    }
    .background(palette.forest)
  }

  private var venueStatus: some View {
    ScrollView {
      VStack(spacing: 24) {
        VStack(spacing: 22) {
          HStack {
            BrandView(size: 22, inverted: true)
            Spacer()
            languagePicker(ink: palette.frosting, onPhoto: true)
          }
          PapayaMark()
            .frame(height: 180)
            .rotationEffect(.degrees(-9))
            .shadow(color: .black.opacity(0.18), radius: 15, y: 10)
            .padding(.bottom, 25)
        }
        .padding(.horizontal, 22)
        .padding(.top, 5)
        .frame(maxWidth: .infinity)
        .background(palette.forest, in: .rect(bottomLeadingRadius: 32, bottomTrailingRadius: 32))
        VStack(spacing: 14) {
          if configFailed {
            Text(
              t(
                "Lokal niedostępny", "Venue unavailable", "Заведение недоступно",
                "Заклад недоступний", "المكان غير متاح")
            )
            .font(palette.display(.title)).accessibilityAddTraits(.isHeader)
            Text(
              t(
                "Sprawdź połączenie lub kod QR.", "Check your connection or the venue’s QR code.",
                "Проверьте подключение или QR-код.", "Перевірте з’єднання або QR-код.",
                "تحقّق من اتصالك أو من رمز QR الخاص بالمكان.")
            )
            .foregroundStyle(palette.muted)
            VenueNativeButton(
              title: t(
                "Spróbuj ponownie", "Try again", "Повторить", "Спробувати ще раз", "حاول مرة أخرى"),
              systemImage: "arrow.clockwise", palette: palette
            ) { Task { await load() } }
          }
          if link == nil {
            Image(systemName: "qrcode.viewfinder").font(.system(size: 42, weight: .semibold))
              .accessibilityHidden(true)
            Text(
              t(
                "Zeskanuj kod lokalu", "Scan the venue code", "Сканируйте код заведения",
                "Скануйте код закладу", "امسح رمز المكان")
            )
            .font(palette.display(.title)).accessibilityAddTraits(.isHeader)
            Text(
              t(
                "Otwórz Aparat i zeskanuj kod QR lokalu, aby zobaczyć menu i kartę na pieczątki.",
                "Use your iPhone camera to scan a venue’s QR code for its menu and stamp card.",
                "Откройте Камеру и отсканируйте QR-код заведения, чтобы увидеть меню и карту отметок.",
                "Відкрийте Камеру й відскануйте QR-код закладу, щоб побачити меню та картку зі штампами.",
                "امسح رمز QR بكاميرا الآيفون لعرض قائمة الطعام وبطاقة الأختام.")
            )
            .foregroundStyle(palette.muted)
          }
          privacyLink
        }
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
        .padding(.horizontal, 24)
        .frame(maxWidth: 480)
      }
    }
    .scrollBounceBehavior(.basedOnSize)
    .foregroundStyle(palette.ink)
    .background(alignment: .top) {
      palette.forest.frame(height: 140).ignoresSafeArea(.container, edges: .top)
    }
    .background(palette.paper.ignoresSafeArea())
  }

  private var ticketCaption: String {
    guard let card = homeStamps else {
      return t(
        "Zobacz zasady i nagrodę", "See the rules and reward",
        "Условия и награда", "Умови та винагорода", "اطّلع على الشروط والمكافأة"
      )
    }
    if homeStampsAreSaved {
      return t(
        "Zapisana karta dostępna offline", "Saved card available offline", "Карта доступна офлайн",
        "Картка доступна офлайн", "بطاقتك المحفوظة متاحة دون اتصال")
    }
    if card.rewardAvailable {
      return t(
        "Nagroda do odbioru", "Your reward is ready", "Награда доступна",
        "Можна забрати винагороду", "مكافأتك جاهزة")
    }
    let count = min(max(0, card.stamps), card.goal)
    return t(
      "\(count) z \(card.goal) " + (card.goal == 1 ? "pieczątki" : "pieczątek"),
      "\(count) of \(card.goal) " + (card.goal == 1 ? "stamp" : "stamps"),
      "\(count) из \(card.goal) " + (card.goal == 1 ? "отметки" : "отметок"),
      "Штампи: \(count) із \(card.goal)", "الأختام \(count) من \(card.goal)")
  }

  private func openTicket() {
    guard path.isEmpty else { return }
    path.append(.card)
  }

  private func releaseTicket(open: Bool) {
    if open { openTicket() }
    let returnAnimation: Animation =
      isSweeto ? .spring(response: 0.29, dampingFraction: 0.77) : .easeOut(duration: 0.2)
    withAnimation(reduceMotion ? nil : returnAnimation) { ticketPull = 0 }
  }

  private var homeVenueIdentity: some View {
    VenueIdentityMark(
      name: venueName, isSweeto: isSweeto, logo: venueLogo(onPhoto: true),
      ink: palette.frosting, width: config?.instagramURL != nil ? 135 : isSweeto ? 156 : 145
    )
    .accessibilityAddTraits(.isHeader)
  }

  private var homeFooter: some View {
    HStack(spacing: 12) {
      if config == nil {
        Capsule().fill(palette.ink.opacity(0.095))
          .frame(maxWidth: 168).frame(height: 12)
          .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
          .accessibilityHidden(true)
      } else {
        venueDetails
      }
      BrandView(size: 16)
    }
    .frame(maxWidth: .infinity)
  }

  private var privacyLink: some View {
    Link(
      t(
        "Polityka prywatności", "Privacy policy", "Политика конфиденциальности",
        "Політика конфіденційності", "سياسة الخصوصية"),
      destination: URL(
        string:
          "https://papupay.com/\(language == .ar ? "ar" : language == .pl ? "pl" : "en")/privacy")!
    )
    .font(.caption)
    .foregroundStyle(palette.muted)
    .padding(.horizontal, 20)
    .frame(minHeight: 44)
  }

  private var venueDetails: some View {
    addressLink
      .font((isSweeto ? Font.caption : .footnote).weight(.medium))
      .foregroundStyle(palette.muted)
      .frame(maxWidth: .infinity, alignment: .leading)
  }

  @ViewBuilder private var addressLink: some View {
    if !address.isEmpty {
      if let maps {
        Link(destination: maps) {
          HStack(spacing: 6) {
            Image(systemName: "mappin.and.ellipse").accessibilityHidden(true)
            Text(address)
              .multilineTextAlignment(.leading)
              .fixedSize(horizontal: false, vertical: true)
            Image(systemName: "arrow.up.right").font(.caption2).accessibilityHidden(true)
          }
          .frame(minHeight: 44)
        }
      } else {
        Label(address, systemImage: "mappin.and.ellipse")
      }
    }
  }

  @MainActor private func refreshHomeStamps() async {
    guard path.isEmpty, hasLoyalty, !configFailed, scenePhase == .active, let current = link else {
      return
    }
    if homeStamps == nil, let saved = api.cachedCard() {
      homeStamps = saved
      homeStampsAreSaved = true
      homeStampState = .ready
    } else if homeStampState == .unavailable {
      homeStampState = .loading
    }
    do {
      let card = try await api.card()
      guard !Task.isCancelled, link == current else { return }
      homeStamps = card.flatMap { $0.goal > 0 ? $0 : nil }
      homeStampsAreSaved = false
      homeStampState = .ready
    } catch {
      guard !Task.isCancelled, link == current else { return }
      homeStamps = api.cachedCard()
      homeStampsAreSaved = homeStamps != nil
      homeStampState = homeStamps == nil ? .unavailable : .ready
    }
  }

  @ViewBuilder private func destination(_ screen: VenueGuestScreen) -> some View {
    switch screen {
    case .menu:
      let polish = translatedMenuURL == nil && (config?.menuPdf?["pl"] ?? nil) != nil
      if let items = config?.menuItems, !items.isEmpty {
        VenueDessertMenu(
          original: venueMenuPDF, language: language, palette: palette,
          venue: venue, desserts: items, isPolish: polish)
      } else {
        VenuePDFMenu(
          url: venueMenuPDF, fallback: nil, language: language, isPolish: polish, palette: palette)
      }
    case .card, .checkout:
      if let recovery = walletRecovery, recovery.venue == link {
        VenueWalletRecoveryView(link: recovery, palette: palette) {
          walletRecovery = nil
          membershipRevision = UUID()
        }
        .id(recovery.id)
      } else {
        VenueLoyaltyView(
          api: api, venueName: venueName, language: language,
          palette: palette, showPreview: Self.walletPreviewEnabled,
          logo: venueLogo(onPhoto: true), program: config?.loyalty,
          programUnavailable: programUnavailable, programLoadFailed: configFailed,
          reloadProgram: { await load() },
          showingCheckout: screen == .checkout
        )
        .id(link)
        .id(membershipRevision)
      }
    case .reviews:
      ScrollView {
        VStack(alignment: .leading, spacing: 14) {
          GuestFeatureIcon(symbol: "star", palette: palette)
          Text(
            t(
              "Opinie Google", "Google reviews", "Отзывы Google", "Відгуки в Google",
              "تقييمات Google")
          )
          .font(palette.display(.largeTitle)).accessibilityAddTraits(.isHeader)
          if let reviewURL {
            Text(
              t(
                "Podziel się opinią po wizycie.", "Share how your visit went.",
                "Поделитесь впечатлениями.", "Поділіться враженнями.", "أخبرنا عن زيارتك.")
            )
            .font(.subheadline).foregroundStyle(palette.muted)
            VenueNativeButton(
              title: t(
                "Dodaj opinię", "Leave a review", "Оставить отзыв", "Залишити відгук", "اكتب تقييماً"
              ),
              systemImage: "arrow.up.right", palette: palette
            ) { review(reviewURL) }
          } else {
            Text(
              t(
                "Link do opinii jest niedostępny.", "The review link is unavailable.",
                "Ссылка на отзывы недоступна.", "Посилання на відгуки недоступне.",
                "رابط التقييم غير متاح.")
            )
            .font(.subheadline).foregroundStyle(palette.muted)
          }
        }
        .padding(20)
        .frame(maxWidth: 520, alignment: .leading)
        .frame(maxWidth: .infinity)
      }
      .foregroundStyle(palette.ink)
      .background(palette.paper.ignoresSafeArea())
    case .feedback:
      VenueFeedbackView(api: api, palette: palette)
    case .wifi:
      if let portal {
        Link(destination: portal) { Label("Wi-Fi", systemImage: "arrow.up.right") }.font(
          .title2.bold())
      } else {
        VenueWiFiHelp(
          details: guestWiFiDetails,
          failed: wifiFailed, language: language, palette: palette, preview: previewWiFi,
          busy: wifiBusy
        ) {
          Task { await connectWiFi() }
        }
        .task(id: config?.wifi?.ssid) {
          // Fetch credentials only on the network screen, for manual connection too.
          guard !previewWiFi, let network = config?.wifi, network.security != .nopass else {
            return
          }
          let current = link
          let loaded = try? await api.wifi()
          guard !Task.isCancelled, link == current, path.last == .wifi,
            loaded?.ssid == network.ssid, !wifiBusy
          else { return }
          wifiDetails = loaded
        }
      }
    }
  }

  private static var walletPreviewEnabled: Bool {
    #if DEBUG
      true
    #else
      false
    #endif
  }

  private static var isAppClip: Bool {
    #if PAPUPAY_APP_CLIP
      true
    #else
      false
    #endif
  }

  private func follow(_ url: URL) {
    waitingForInvocation = false
    if let recovery = VenueWalletRecovery(url) {
      #if !PAPUPAY_APP_CLIP
        handledInvocation = true
      #endif
      walletRecovery = recovery
      membershipRevision = UUID()
      openVenue(recovery.venue, screen: .card)
      return
    }
    guard let (location, screen, preferredLanguage) = VenueGuestLink.parse(url) else {
      badLink = true
      return
    }
    walletRecovery = nil
    #if !PAPUPAY_APP_CLIP
      handledInvocation = true
    #endif
    if let preferredLanguage { language = preferredLanguage }
    if screen == .checkout || screen == .card { membershipRevision = UUID() }
    openVenue(location, screen: screen)
  }

  #if !PAPUPAY_APP_CLIP
    private func resumeClipCardOnLaunch() {
      guard !resumedClipOnLaunch else { return }
      resumedClipOnLaunch = true
      guard !handledInvocation, path.isEmpty, let previous = VenueMembership.clipVenueForUpgrade()
      else { return }
      openVenue(previous, screen: .card)
    }
  #endif

  private func openVenue(_ location: VenueGuestLink, screen: VenueGuestScreen?) {
    if location != link {
      config = nil
      homeStamps = nil
      homeStampsAreSaved = false
      homeStampState = .loading
      configFailed = false
      wifiDetails = nil
      wifiFailed = false
      link = location
    } else if configFailed {
      Task { await load() }
    }
    VenueGuestLink.lastOpened = location
    path = screen.map { [$0] } ?? []
  }

  @MainActor private func load() async {
    guard link != nil else { return }
    let current = link
    if config == nil { configFailed = false }
    do {
      let remote = try await api.configuration()
      guard !Task.isCancelled, current == link else { return }
      if remote.wifi?.ssid != config?.wifi?.ssid || remote.features?.wifi == false {
        wifiDetails = nil
      }
      config = remote
      configFailed = false
    } catch {
      if !Task.isCancelled, current == link { configFailed = true }
    }
  }

  private func review(_ url: URL) {
    openURL(url)
    let current = api
    Task { await current.countReview() }
  }

  @MainActor private func connectWiFi() async {
    guard !previewWiFi, !wifiBusy, let selected = config?.wifi else { return }
    let current = link
    wifiBusy = true
    defer { wifiBusy = false }
    do {
      guard let details = try await api.wifi() else { throw VenueWiFiJoinError.unavailable }
      guard current == link, path.last == .wifi else { return }
      guard details.ssid == selected.ssid, details.security == selected.security,
        details.hidden == selected.hidden
      else {
        await load()
        return
      }
      wifiDetails = details
      try await VenueWiFiJoin.apply(details)
      guard current == link else { return }
      wifiAccepted = true
      wifiFailed = false
    } catch let error as NSError
      where error.domain == NEHotspotConfigurationErrorDomain
      && error.code == NEHotspotConfigurationError.userDenied.rawValue
    {
      guard current == link else { return }
      wifiFailed = false
    } catch {
      guard current == link, path.last == .wifi else { return }
      wifiFailed = true
    }
  }
}

struct VenueIdentityMark: View {
  let name: String
  let isSweeto: Bool
  let logo: URL?
  let ink: Color
  let width: CGFloat
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    Group {
      if let logo {
        AsyncImage(
          url: logo,
          transaction: Transaction(animation: reduceMotion ? nil : .easeOut(duration: 0.18))
        ) { phase in
          if let image = phase.image {
            image.resizable().scaledToFit().frame(maxWidth: width, maxHeight: 36)
          } else if phase.error != nil {
            fallbackMark
          } else {
            Capsule().fill(ink.opacity(0.16)).frame(maxWidth: width * 0.85).frame(height: 20)
          }
        }
      } else {
        fallbackMark
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(name)
  }

  private var fallbackMark: some View { venueName }

  private var venueName: some View {
    Text(name)
      .font(.headline.weight(.heavy))
      .foregroundStyle(ink)
      .lineLimit(1)
      .minimumScaleFactor(0.72)
  }
}

struct GuestPapayaMark: View {
  let palette: VenueGuestPalette
  var outline: Color? = nil

  var body: some View {
    Canvas { context, size in
      var art = context
      art.scaleBy(x: size.width / 80, y: size.height / 88)

      func printShape(_ path: Path, _ fill: Color) {
        if let outline {
          art.stroke(path, with: .color(outline), lineWidth: 0.8)
        } else {
          art.fill(path, with: .color(fill))
        }
      }
      var leaf = Path()
      leaf.move(to: CGPoint(x: 55, y: 23))
      leaf.addQuadCurve(to: CGPoint(x: 75, y: 3), control: CGPoint(x: 57, y: 6))
      leaf.addQuadCurve(to: CGPoint(x: 55, y: 23), control: CGPoint(x: 77, y: 20))
      leaf.closeSubpath()
      printShape(leaf, Color(hex: "38845A"))

      var rind = Path()
      rind.move(to: CGPoint(x: 49, y: 18))
      rind.addCurve(
        to: CGPoint(x: 67, y: 44), control1: CGPoint(x: 63, y: 12), control2: CGPoint(x: 70, y: 24))
      rind.addCurve(
        to: CGPoint(x: 42, y: 83), control1: CGPoint(x: 66, y: 66), control2: CGPoint(x: 66, y: 79))
      rind.addCurve(
        to: CGPoint(x: 8, y: 63), control1: CGPoint(x: 21, y: 88), control2: CGPoint(x: 6, y: 78))
      rind.addCurve(
        to: CGPoint(x: 49, y: 18), control1: CGPoint(x: 9, y: 43), control2: CGPoint(x: 34, y: 28))
      rind.closeSubpath()
      printShape(rind, palette.primary)

      var flesh = Path()
      flesh.move(to: CGPoint(x: 50, y: 29))
      flesh.addCurve(
        to: CGPoint(x: 55, y: 51), control1: CGPoint(x: 59, y: 24), control2: CGPoint(x: 57, y: 38))
      flesh.addCurve(
        to: CGPoint(x: 38, y: 73), control1: CGPoint(x: 53, y: 62), control2: CGPoint(x: 53, y: 70))
      flesh.addCurve(
        to: CGPoint(x: 20, y: 62), control1: CGPoint(x: 27, y: 75), control2: CGPoint(x: 19, y: 70))
      flesh.addCurve(
        to: CGPoint(x: 50, y: 29), control1: CGPoint(x: 22, y: 50), control2: CGPoint(x: 38, y: 37))
      flesh.closeSubpath()
      printShape(flesh, palette.surface)

      for (x, y) in [(34.0, 45.0), (45, 50), (25, 58)] {
        let outer = CGRect(x: x, y: y, width: 7, height: 7)
        let inner = outer.insetBy(dx: 2, dy: 2)
        printShape(Path(roundedRect: outer, cornerRadius: 2), palette.ink)
        if outline == nil {
          art.fill(Path(roundedRect: inner, cornerRadius: 0.6), with: .color(palette.surface))
        }
      }
      for (x, y) in [(43.0, 39.0), (49, 44), (39, 54), (35, 59), (42, 63), (34, 66)] {
        let seed = CGRect(x: x, y: y, width: 3.5, height: 3.5)
        art.fill(Path(roundedRect: seed, cornerRadius: 0.9), with: .color(outline ?? palette.ink))
      }
    }
    .accessibilityHidden(true)
  }
}

struct GuestFeatureIcon: View {
  let symbol: String
  let palette: VenueGuestPalette

  var body: some View {
    Image(systemName: symbol)
      .font(.system(size: 26, weight: .medium))
      .foregroundStyle(palette.ink)
      .frame(width: 60, height: 60)
      .background(palette.peach, in: .circle)
      .accessibilityHidden(true)
  }
}

struct GuestPerforation: View {
  let color: Color
  var vertical = false
  var cutout: Color?
  var notchRadius: CGFloat = 7

  var body: some View {
    Canvas { context, size in
      let length = vertical ? size.height : size.width
      let inset = cutout == nil ? 0 : notchRadius
      var rule = Path()
      if vertical {
        rule.move(to: CGPoint(x: size.width / 2, y: inset))
        rule.addLine(to: CGPoint(x: size.width / 2, y: length - inset))
      } else {
        rule.move(to: CGPoint(x: inset, y: size.height / 2))
        rule.addLine(to: CGPoint(x: length - inset, y: size.height / 2))
      }
      context.stroke(rule, with: .color(color), style: StrokeStyle(lineWidth: 1, dash: [2, 4]))
      if let cutout {
        let center = vertical ? size.width / 2 : size.height / 2
        let first =
          vertical
          ? CGRect(x: center - inset, y: -inset, width: inset * 2, height: inset * 2)
          : CGRect(x: -inset, y: center - inset, width: inset * 2, height: inset * 2)
        let second = first.offsetBy(dx: vertical ? 0 : length, dy: vertical ? length : 0)
        context.fill(Path(ellipseIn: first), with: .color(cutout))
        context.fill(Path(ellipseIn: second), with: .color(cutout))
      }
    }
    .frame(
      width: vertical ? (cutout == nil ? 1 : notchRadius * 2) : nil,
      height: vertical ? nil : (cutout == nil ? 1 : notchRadius * 2)
    )
    .accessibilityHidden(true)
    .allowsHitTesting(false)
  }
}

struct GuestPaperGrain: View {
  let ink: Color

  var body: some View {
    Canvas { context, size in
      guard size.width > 0, size.height > 0 else { return }
      let count = min(2100, Int(size.width * size.height / 38))
      var light = Path()
      var dark = Path()
      for index in 0..<count {
        let x = Double((index * 4373 + 113) % 14741) / 14741 * size.width
        let y = Double((index * 7841 + 577) % 17449) / 17449 * size.height
        let mark = CGRect(x: x, y: y, width: index.isMultiple(of: 7) ? 1.15 : 0.65, height: 0.65)
        if index.isMultiple(of: 3) { dark.addEllipse(in: mark) } else { light.addEllipse(in: mark) }
      }
      context.fill(light, with: .color(ink.opacity(0.13)))
      context.fill(dark, with: .color(ink.opacity(0.26)))
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

struct GuestActionPress: ButtonStyle {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  var prominent = false
  var palette: VenueGuestPalette? = nil
  var cornerRadius: CGFloat? = nil
  var tactileEdge = false

  func makeBody(configuration: Configuration) -> some View {
    if let palette, !palette.isSweeto {
      configuration.label
        .scaleEffect(configuration.isPressed && !reduceMotion ? 0.995 : 1)
        .background(configuration.isPressed ? Color(hex: "F3E2C8") : .clear)
        .animation(
          reduceMotion ? nil : .easeOut(duration: configuration.isPressed ? 0.09 : 0.16),
          value: configuration.isPressed)
    } else if tactileEdge, let palette {
      paperPress(configuration, palette: palette)
    } else {
      sweetoPress(configuration)
    }
  }

  private func paperPress(_ configuration: Configuration, palette: VenueGuestPalette) -> some View {
    let shape = RoundedRectangle(cornerRadius: cornerRadius ?? 13)
    let edgeDepth: CGFloat = 2.5
    let pressed = configuration.isPressed
    return configuration.label
      .overlay {
        shape.strokeBorder(palette.ink.opacity(pressed ? 0.34 : 0))
          .allowsHitTesting(false)
          .accessibilityHidden(true)
      }
      .offset(y: pressed && !reduceMotion ? edgeDepth : 0)
      .background {
        shape.fill(palette.ink.opacity(pressed && reduceMotion ? 0.06 : 0.14))
          .offset(y: edgeDepth)
          .allowsHitTesting(false)
          .accessibilityHidden(true)
      }
      .animation(reduceMotion ? nil : .easeOut(duration: pressed ? 0.07 : 0.16), value: pressed)
  }

  private func sweetoPress(_ configuration: Configuration) -> some View {
    configuration.label
      .overlay {
        if configuration.isPressed {
          let shape = RoundedRectangle(
            cornerRadius: cornerRadius ?? (prominent ? (palette?.actionCorner ?? 16) : 0))
          Group {
            if let palette, palette.isSweeto {
              shape.strokeBorder(palette.ink.opacity(0.32))
            } else {
              shape.fill(Color(hex: "102E24").opacity(0.10))
            }
          }
          .allowsHitTesting(false)
          .accessibilityHidden(true)
        }
      }
      .scaleEffect(configuration.isPressed && !reduceMotion ? 0.985 : 1)
      .animation(
        reduceMotion ? nil : .easeOut(duration: configuration.isPressed ? 0.09 : 0.16),
        value: configuration.isPressed)
  }
}

struct GuestTicketPull: UIViewRepresentable {
  let opensOnRelease: Bool
  let pull: (CGFloat) -> Void
  let release: (Bool) -> Void
  let tap: () -> Void

  func makeUIView(context: Context) -> TouchRegion {
    let view = TouchRegion()
    view.isAccessibilityElement = false
    view.isOpaque = false
    return view
  }

  func sizeThatFits(_ proposal: ProposedViewSize, uiView: TouchRegion, context: Context) -> CGSize?
  {
    guard let w = proposal.width, let h = proposal.height else { return nil }
    return CGSize(width: w, height: h)
  }

  func updateUIView(_ view: TouchRegion, context: Context) {
    view.opensOnRelease = opensOnRelease
    view.pull = pull
    view.release = release
    view.tap = tap
  }

  final class TouchRegion: UIView, UIGestureRecognizerDelegate {
    var pull: (CGFloat) -> Void = { _ in }
    var release: (Bool) -> Void = { _ in }
    var tap: () -> Void = {}
    private let thresholdFeedback = UIImpactFeedbackGenerator(style: .light)
    private var signalledThreshold = false
    var opensOnRelease = true {
      didSet { gesture.opensOnRelease = opensOnRelease }
    }
    private lazy var gesture = PullGesture(target: self, action: #selector(track(_:)))

    override func didMoveToWindow() {
      super.didMoveToWindow()
      gesture.view?.removeGestureRecognizer(gesture)
      guard let window else { return }
      var parent = superview
      while let view = parent, !(view is UIScrollView) { parent = view.superview }
      gesture.delegate = self
      gesture.cancelsTouchesInView = false
      (parent ?? window).addGestureRecognizer(gesture)
    }

    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
      window != nil && bounds.contains(touch.location(in: self))
    }

    func gestureRecognizer(
      _ gesture: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer
    ) -> Bool {
      true
    }

    @objc private func track(_ gesture: PullGesture) {
      switch gesture.state {
      case .began, .changed:
        if gesture.state == .began { thresholdFeedback.prepare() }
        signalThreshold(for: gesture)
        pull(min(gesture.outwardDistance / gesture.threshold, opensOnRelease ? 1.25 : 1))
      case .ended:
        signalThreshold(for: gesture)
        signalledThreshold = false
        if gesture.isTap { tap() } else { release(gesture.outwardDistance >= gesture.threshold) }
      case .cancelled:
        signalledThreshold = false
        release(false)
      default: break
      }
    }

    private func signalThreshold(for gesture: PullGesture) {
      guard !signalledThreshold, gesture.outwardDistance >= gesture.threshold else { return }
      signalledThreshold = true
      thresholdFeedback.impactOccurred()
    }
  }

  // Measure displacement in window coordinates. A slow drag can begin at zero velocity.
  final class PullGesture: UIGestureRecognizer {
    var opensOnRelease = true
    var threshold: CGFloat { opensOnRelease ? 36 : 30 }
    private var start: CGPoint = .zero
    private(set) var outwardDistance: CGFloat = 0
    private(set) var isTap = false

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
      guard touches.count == 1, numberOfTouches <= 1, let touch = touches.first else {
        state = .failed
        return
      }
      start = touch.location(in: nil)
    }

    override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent) {
      guard let touch = touches.first else { return }
      update(at: touch.location(in: nil), finished: false)
    }

    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) {
      guard let touch = touches.first else { return }
      update(at: touch.location(in: nil), finished: true)
    }

    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) {
      state = state == .possible ? .failed : .cancelled
    }

    override func reset() {
      super.reset()
      outwardDistance = 0
      isTap = false
    }

    private func update(at point: CGPoint, finished: Bool) {
      guard state == .possible || state == .began || state == .changed else { return }
      let dx = point.x - start.x
      let dy = abs(point.y - start.y)
      outwardDistance = max(0, dx)
      if state == .possible {
        if max(abs(dx), dy) <= 5 {
          if finished {
            isTap = true
            state = .recognized
          }
          return
        }
        guard dx > dy * 1.3 else {
          state = .failed
          return
        }
      }
      if opensOnRelease && dy > outwardDistance + 24 {
        state = .cancelled
      } else if finished || (!opensOnRelease && outwardDistance >= threshold) {
        state = .ended
      } else {
        state = state == .possible ? .began : .changed
      }
    }
  }
}

struct GuestPaperNavigation: ViewModifier {
  let screen: VenueGuestScreen
  let namespace: Namespace.ID
  var isDestination = false
  let reduceMotion: Bool

  @ViewBuilder func body(content: Content) -> some View {
    if #available(iOS 18.0, *), !reduceMotion, screen == .menu || screen == .card {
      if isDestination {
        content.navigationTransition(.zoom(sourceID: screen, in: namespace))
      } else {
        content.matchedTransitionSource(id: screen, in: namespace)
      }
    } else {
      content
    }
  }
}

private struct GuestCoverArt: View {
  let palette: VenueGuestPalette
  let remotePhoto: URL?
  let loading: Bool
  var cutout = false
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  @ViewBuilder var body: some View {
    if loading {
      VenuePhotoBackdrop(palette: palette)
    } else if let remotePhoto {
      AsyncImage(
        url: remotePhoto,
        transaction: Transaction(animation: reduceMotion ? nil : .easeOut(duration: 0.2))
      ) { phase in
        if let image = phase.image {
          if cutout {
            ZStack {
              RadialGradient(
                colors: [palette.ink.opacity(0.82), palette.forest], center: .center,
                startRadius: 10, endRadius: 280)
              image.resizable().scaledToFit().shadow(color: .black.opacity(0.22), radius: 12, y: 12)
                .padding(.top, 95).padding(.bottom, 46)
            }
          } else {
            VenuePhotoCover(palette: palette, photo: image)
          }
        } else if phase.error != nil {
          fallback
        } else {
          VenuePhotoBackdrop(palette: palette)
        }
      }
    } else {
      fallback
    }
  }

  @ViewBuilder private var fallback: some View {
    Group {
      ZStack {
        RadialGradient(
          colors: [Papu.green, palette.forest], center: .center, startRadius: 8, endRadius: 250)
        PapayaMark().frame(height: 165).rotationEffect(.degrees(-8))
          .shadow(color: .black.opacity(0.18), radius: 10, y: 10)
          .padding(.top, 40)
      }
    }
  }
}
