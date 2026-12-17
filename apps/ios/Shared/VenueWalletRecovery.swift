import SwiftUI

struct VenueWalletRecovery: Identifiable {
  enum Source {
    case membership(String)
    case invalid
  }

  let id = UUID()
  let venue: VenueGuestLink
  let source: Source

  init?(_ url: URL) {
    guard var parts = URLComponents(url: url, resolvingAgainstBaseURL: false),
      parts.port == nil, parts.query == nil,
      parts.percentEncodedPath.range(of: #"^/v/[a-z0-9-]+/restore/?$"#, options: .regularExpression)
        != nil
    else { return nil }
    var path = parts.path.split(separator: "/")
    path.removeLast()
    let fragment = parts.percentEncodedFragment ?? ""
    parts.path = "/" + path.joined(separator: "/") + "/card"
    parts.fragment = nil
    guard let cardURL = parts.url, let (venue, _, _) = VenueGuestLink.parse(cardURL)
    else { return nil }
    self.venue = venue
    if fragment.range(
      of: #"^token=[A-Za-z0-9_-]{32}\.[1-9][0-9]{0,14}\.[A-Za-z0-9_-]{43}$"#,
      options: .regularExpression) != nil
    {
      source = .membership(String(fragment.dropFirst("token=".count)))
    } else {
      source = .invalid
    }
  }
}

/// The card destination shows errors and account switches in place while Wallet links resolve.
struct VenueWalletRecoveryView: View {
  let link: VenueWalletRecovery
  let palette: VenueGuestPalette
  let onOpen: () -> Void

  private enum Phase {
    case loading, invalid, unavailable
    case switchCard(VenueGuestAPI.RecoveryPreview, from: String)
  }
  @State private var phase = Phase.loading
  @State private var attempt = 0
  @State private var approved: String?
  private var api: VenueGuestAPI { VenueGuestAPI(venue: link.venue) }
  private func t(_ pl: String, _ en: String, _ ru: String, _ uk: String, _ ar: String) -> String {
    palette.language.text(pl, en, ru, uk, ar)
  }

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        switch phase {
        case .loading:
          ProgressView(
            t(
              "Otwieramy kartę…", "Opening your card…", "Открываем карту…", "Відкриваємо картку…",
              "جارٍ فتح بطاقتك…"))
        case .invalid:
          Text(
            t(
              "Ten link jest nieaktualny", "This link has expired",
              "Эта ссылка больше не действует", "Термін дії посилання минув", "انتهت صلاحية الرابط")
          )
          .font(palette.display(.title)).accessibilityAddTraits(.isHeader)
          Text(
            t(
              "Otwórz najnowszą kartę w Wallet lub poproś o pomoc w lokalu.",
              "Open your latest Wallet pass or ask the venue for help.",
              "Откройте последнюю карту в Wallet или обратитесь в заведение.",
              "Відкрийте останню версію картки у Wallet або зверніться до персоналу закладу.",
              "افتح أحدث بطاقة في المحفظة أو اطلب المساعدة من الموظفين."))
        case .unavailable:
          Text(
            t(
              "Nie udało się połączyć.", "Couldn’t connect.", "Не удалось подключиться.",
              "Не вдалося підключитися.", "تعذّر الاتصال."))
          Button(
            t("Spróbuj ponownie", "Try again", "Повторить", "Спробувати ще раз", "حاول مرة أخرى")
          ) {
            approved = nil
            attempt += 1
          }
          .font(.subheadline.weight(.semibold)).frame(minHeight: 44)
        case .switchCard(let target, let current):
          Text(
            t(
              "Otworzyć inną kartę?", "Switch cards?", "Открыть другую карту?",
              "Відкрити іншу картку?", "تبديل البطاقة؟")
          )
          .font(palette.display(.title)).accessibilityAddTraits(.isHeader)
          Text(
            t(
              "Na tym urządzeniu masz inną kartę. Karta z Wallet ma numer \(target.code) i saldo \(target.stamps)/\(target.goal).",
              "This device has a different card. The Wallet card is \(target.code) with \(target.stamps)/\(target.goal) stamps.",
              "На устройстве другая карта. Карта из Wallet: \(target.code), отметок: \(target.stamps)/\(target.goal).",
              "На пристрої є інша картка. Номер картки з Wallet: \(target.code). Штампи: \(target.stamps)/\(target.goal).",
              "توجد بطاقة أخرى على هذا الجهاز. رقم بطاقة المحفظة \(target.code) ورصيدها \(target.stamps) من \(target.goal) أختام."
            ))
          VenueNativeButton(
            title: t(
              "Otwórz kartę z Wallet", "Open Wallet card", "Открыть карту из Wallet",
              "Відкрити картку з Wallet", "افتح بطاقة المحفظة"),
            systemImage: "arrow.forward", palette: palette
          ) {
            approved = current
            attempt += 1
          }
          Button(
            t(
              "Zachowaj obecną kartę", "Keep current card", "Оставить текущую карту",
              "Залишити поточну картку", "احتفظ بالبطاقة الحالية"), action: onOpen
          )
          .font(.subheadline.weight(.semibold)).frame(minHeight: 44)
        }
      }
      .font(.subheadline)
      .frame(maxWidth: 480, alignment: .leading).padding(24).frame(maxWidth: .infinity)
    }
    .foregroundStyle(palette.ink)
    .background(palette.paper.ignoresSafeArea())
    .task(id: attempt) { await open() }
  }

  @MainActor private func open() async {
    guard case .membership(let token) = link.source else {
      phase = .invalid
      return
    }
    phase = .loading
    do {
      async let preview = api.recoveryPreview(token)
      let current = try await api.card()
      let target = try await preview
      try Task.checkCancellation()
      guard target.goal > 0, (0...target.goal).contains(target.stamps),
        target.code.range(of: #"^[A-Z0-9]{8}$"#, options: .regularExpression) != nil
      else {
        phase = .unavailable
        return
      }
      if let code = current?.code, code != target.code, code != approved {
        phase = .switchCard(target, from: code)
        return
      }
      if current?.code != target.code {
        _ = try await api.restoreCard(token, expectedCode: target.code, replacing: current?.code)
      }
      try Task.checkCancellation()
      onOpen()
    } catch VenueGuestAPI.RecoveryFailure.membershipChanged {
      if !Task.isCancelled {
        approved = nil
        attempt += 1
      }
    } catch VenueGuestAPI.RecoveryFailure.invalid {
      if !Task.isCancelled { phase = .invalid }
    } catch {
      if !Task.isCancelled { phase = .unavailable }
    }
  }
}
