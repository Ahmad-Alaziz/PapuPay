import CoreImage.CIFilterBuiltins
import NetworkExtension
import PDFKit
import PassKit
import SwiftUI
import UIKit

struct VenuePDFMenu: View {
  let url: URL?
  let fallback: URL?
  let language: GuestLanguage
  let isPolish: Bool
  let palette: VenueGuestPalette
  @State private var document: PDFDocument?
  @State private var shownInPolish = false
  @State private var failed = false

  var body: some View {
    VStack(spacing: 0) {
      if let document {
        HStack {
          Text(language.text("Menu", "Menu", "Меню", "Меню"))
            .font(palette.display(.title))
            .accessibilityAddTraits(.isHeader)
          Spacer(minLength: 0)
        }
        .padding(.horizontal, 18)
        .padding(.vertical, 10)
        if shownInPolish && language != .pl {
          HStack(spacing: 7) {
            Image(systemName: "doc.text").accessibilityHidden(true)
            Text(
              language.text(
                "Menu po polsku", "Menu in Polish", "Меню на польском языке", "Меню польською")
            )
            .font(.footnote)
          }
          .accessibilityElement(children: .combine)
          .padding(.vertical, 5)
        }
        VenuePDFPresentation(document: document)
      } else if failed {
        ContentUnavailableView(
          language.text(
            "Menu jest niedostępne", "Menu unavailable", "Меню недоступно", "Меню недоступне"),
          systemImage: "doc",
          description: Text(
            language.text(
              "Zapytaj obsługę o menu.", "Ask staff for the menu.", "Попросите меню у сотрудников.",
              "Попросіть меню в персоналу."))
        )
      } else {
        ProgressView(
          language.text(
            "Wczytywanie menu…", "Loading menu…", "Загрузка меню…", "Завантажуємо меню…")
        )
        .frame(maxWidth: .infinity, maxHeight: .infinity)
      }
    }
    .foregroundStyle(palette.ink)
    .background(palette.paper.ignoresSafeArea())
    .task(id: url) { await load() }
  }

  @MainActor private func load() async {
    failed = false
    document = fallback.flatMap(PDFDocument.init(url:))
    shownInPolish = document != nil
    if let url, url != fallback, !url.isFileURL {
      var request = URLRequest(url: url)
      request.timeoutInterval = 9
      if let (data, response) = try? await URLSession.shared.data(for: request),
        let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode),
        http.url?.scheme == "https", let pdf = PDFDocument(data: data), !Task.isCancelled
      {
        document = pdf
        shownInPolish = isPolish
      }
    }
    if !Task.isCancelled { failed = document == nil }
  }
}

private struct VenuePDFPresentation: UIViewRepresentable {
  let document: PDFDocument

  func makeUIView(context: Context) -> PDFView {
    let view = PDFView()
    view.autoScales = true
    view.displayMode = .singlePageContinuous
    view.displayDirection = .vertical
    view.backgroundColor = .white
    return view
  }

  func updateUIView(_ view: PDFView, context: Context) {
    guard view.document !== document else { return }
    view.document = document
    view.autoScales = true
  }
}

struct VenueNativeButton: View {
  let title: String
  let systemImage: String
  let palette: VenueGuestPalette
  var action: () -> Void

  var body: some View {
    Button(action: action) {
      GuestActionLabel(title: title, arrow: systemImage, palette: palette, prominent: true)
    }
    .buttonStyle(GuestActionPress(prominent: true))
  }
}

struct VenueLoyaltyView: View {
  let api: VenueGuestAPI
  let venueName: String
  let language: GuestLanguage
  let palette: VenueGuestPalette
  let showPreview: Bool
  @Environment(\.scenePhase) private var scenePhase
  @Environment(\.openURL) private var openURL
  @Environment(\.dynamicTypeSize) private var typeSize
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  private enum CardHeading: Hashable { case checkout }
  @AccessibilityFocusState private var focusedHeading: CardHeading?
  @State private var card: VenueLoyaltyCard?
  @State private var ready = false
  @State private var creating = false
  @State private var issuanceFailed = false
  @State private var readGeneration = 0
  @State private var failed = false
  @State private var balanceConfirmed = false
  @State private var checkingBalance = false
  @State private var walletRequest: WalletRequest?
  @State private var walletFailure: WalletRequest?
  @State private var wallet: NativeWalletPass?
  @State private var pendingWalletCheck: NativeWalletPass?
  @State private var installedPass: PKPass?
  @State private var walletUpdates = false
  @State private var walletSaveMotion = 0
  @AppStorage("papupay-last-verified-wallet-membership-v1") private var previouslyInstalled = Data()
  @State private var preview = false
  @State private var walletAvailable = false
  @State private var googleWalletAvailable = false
  @State private var walletChecked = false
  @State private var walletLookupFailed = false
  @State private var walletLookupAttempt = 0
  @State private var walletMembership: String?
  @State private var cardMotion = 0
  @State private var stampMotion = 0
  @State private var rewardArrival = false
  @State private var receivedStamps = 0
  @State private var focusCheckoutOnCreate = false

  private enum WalletRequest: Equatable { case addApple, refreshApple, addGoogle }
  private struct WalletLookup: Equatable {
    let membership: String
    let attempt: Int
  }
  private var showingSavedBalance: Bool { !balanceConfirmed }
  private var walletLookup: WalletLookup? {
    guard let card, balanceConfirmed else { return nil }
    return WalletLookup(membership: card.checkout, attempt: walletLookupAttempt)
  }
  // One design for every venue, coloured by its dashboard theme.
  private var cream: Color { palette.surface }
  private var receiptInk: Color { palette.ink }
  private var receiptSeam: some View {
    GuestPerforation(color: receiptInk.opacity(0.35), cutout: palette.paper)
  }
  private func t(_ pl: String, _ en: String, _ ru: String, _ uk: String) -> String {
    language.text(pl, en, ru, uk)
  }

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 15) {
        if let card {
          checkout(card)
            .transition(reduceMotion ? .identity : .offset(y: 12).combined(with: .opacity))
        } else if ready {
          if failed {
            Text(t("Twoja karta", "Your card", "Ваша карта", "Ваша картка"))
              .font(palette.display(.title)).accessibilityAddTraits(.isHeader)
            Text(
              t(
                "Nie udało się pobrać karty. Sprawdź połączenie i spróbuj ponownie.",
                "We couldn’t load your card. Check the connection and try again.",
                "Не удалось загрузить карту. Проверьте соединение и повторите попытку.",
                "Не вдалося завантажити картку. Перевірте з’єднання та спробуйте ще раз.")
            )
            .font(.subheadline).foregroundStyle(palette.muted)
            VenueNativeButton(
              title: t("Spróbuj ponownie", "Try again", "Повторить", "Спробувати ще раз"),
              systemImage: "arrow.clockwise", palette: palette
            ) {
              Task { await refresh() }
            }
          } else {
            firstCard
              .transition(reduceMotion ? .identity : .opacity)
            if issuanceFailed {
              Label(
                t(
                  "Nie udało się utworzyć karty. Spróbuj ponownie.",
                  "Couldn’t create your card. Please try again.",
                  "Не удалось создать карту. Попробуйте ещё раз.",
                  "Не вдалося створити картку. Спробуйте ще раз."),
                systemImage: "exclamationmark.circle"
              )
              .font(.footnote).foregroundStyle(palette.ink)
            }
          }
        } else {
          ProgressView(
            t("Wczytywanie karty…", "Loading your card…", "Загрузка карты…", "Завантажуємо картку…")
          )
        }
      }
      .padding(.horizontal, 20)
      .padding(.top, 14)
      .padding(.bottom, 20)
      .frame(maxWidth: 474, alignment: .leading)
      .frame(maxWidth: .infinity)
    }
    .refreshable { await refresh() }
    .background(palette.paper.ignoresSafeArea())
    .foregroundStyle(palette.ink)
    .sensoryFeedback(.success, trigger: cardMotion)
    .sensoryFeedback(.success, trigger: walletSaveMotion)
    .sensoryFeedback(.success, trigger: stampMotion)
    .task(id: scenePhase) {
      guard scenePhase == .active else { return }
      if let installedPass, !passIsInstalled(installedPass) {
        self.installedPass = nil
        if let card, previouslyInstalled == card.fingerprint(in: api.venue) {
          previouslyInstalled = Data()
        }
      }
      while !Task.isCancelled {
        await refresh()
        do { try await Task.sleep(for: .seconds(5)) } catch { return }
      }
    }
    .task(id: walletLookup) {
      guard let lookup = walletLookup, let membership = card,
        lookup.membership == membership.checkout
      else { return }
      guard walletMembership != lookup.membership || !walletChecked || walletLookupFailed else {
        return
      }
      walletAvailable = false
      googleWalletAvailable = false
      walletChecked = false
      walletLookupFailed = false
      walletUpdates = false
      installedPass = nil
      pendingWalletCheck = nil
      walletMembership = lookup.membership
      defer { if !Task.isCancelled, walletLookup == lookup { walletChecked = true } }
      guard let response = try? await api.wallet() else {
        if !Task.isCancelled, walletLookup == lookup { walletLookupFailed = true }
        return
      }
      guard !Task.isCancelled, walletLookup == lookup else { return }
      walletAvailable = response.status == .ready && response.passUrl != nil
      googleWalletAvailable = response.googleStatus == .ready
      walletUpdates = response.updatesEnabled == true
      guard walletAvailable, previouslyInstalled == membership.fingerprint(in: api.venue),
        let pass = try? await signedPass(for: membership), !Task.isCancelled,
        card?.checkout == membership.checkout
      else { return }
      if passIsInstalled(pass) {
        installedPass = pass
        previouslyInstalled = membership.fingerprint(in: api.venue)
      } else {
        previouslyInstalled = Data()
      }
    }
    .task(id: walletRequest) {
      guard let walletRequest else { return }
      await prepareWallet(walletRequest)
    }
    .task(id: wallet == nil ? pendingWalletCheck?.id : nil) {
      guard wallet == nil, let review = pendingWalletCheck else { return }
      // PassKit signals dismissal for both Add and Cancel. Confirm the specific pass after dismissal.
      for delay in [0, 150, 350, 650] {
        if delay > 0 {
          do { try await Task.sleep(for: .milliseconds(delay)) } catch { return }
        }
        guard !Task.isCancelled, pendingWalletCheck?.id == review.id,
          card?.checkout == review.membership
        else { return }
        if passIsInstalled(review.pass) {
          installedPass = review.pass
          if let card { previouslyInstalled = card.fingerprint(in: api.venue) }
          if !review.wasInstalled && scenePhase == .active {
            walletSaveMotion += 1
            AccessibilityNotification.Announcement(
              t(
                "Karta dodana do Wallet.", "Pass added to Wallet.", "Карта добавлена в Wallet.",
                "Картку додано до Wallet.")
            ).post()
          }
          break
        }
        installedPass = nil
      }
      pendingWalletCheck = nil
    }
    .onChange(of: scenePhase) { _, phase in
      if phase != .active { receivedStamps = 0 }
    }
    .sheet(item: $wallet) { pass in
      WalletPresentation(controller: pass.controller) { wallet = nil }
    }
    .sheet(isPresented: $preview) { cardPreview }
    .alert(
      walletFailure == .addGoogle
        ? t(
          "Nie udało się otworzyć Portfela Google", "Couldn’t open Google Wallet",
          "Не удалось открыть Google Кошелек", "Не вдалося відкрити Google Гаманець")
        : t(
          "Nie udało się otworzyć Apple Wallet", "Couldn’t open Apple Wallet",
          "Не удалось открыть Apple Wallet", "Не вдалося відкрити Apple Wallet"),
      isPresented: Binding(get: { walletFailure != nil }, set: { if !$0 { walletFailure = nil } })
    ) {
      Button("OK", role: .cancel) { walletFailure = nil }
    } message: {
      Text(
        t(
          "Spróbuj ponownie. Nadal możesz pokazać kod QR przy kasie.",
          "Try again. You can still show your QR code at the counter.",
          "Попробуйте ещё раз. Вы по-прежнему можете показать QR-код на кассе.",
          "Спробуйте ще раз. Ви й далі можете показати QR-код на касі."))
    }
  }

  private var firstCard: some View {
    VStack(alignment: .leading, spacing: 0) {
      VStack(alignment: .leading, spacing: 8) {
        Text(venueName)
          .font(.system(.caption, design: .monospaced, weight: .semibold))
          .textCase(.uppercase)
          .foregroundStyle(palette.peach)
        HStack(alignment: .center, spacing: 14) {
          Text(t("Karta na pieczątki", "Stamp card", "Карта отметок", "Картка зі штампами"))
            .font(palette.display(.largeTitle))
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityAddTraits(.isHeader)
          if !typeSize.isAccessibilitySize {
            printedSeal()
              .frame(width: 60, height: 60)
          }
        }
      }
      .padding(20).frame(maxWidth: .infinity, alignment: .leading)
      .foregroundStyle(cream).background(receiptInk)
      .overlay { GuestPaperGrain(ink: cream).opacity(0.45) }
      receiptSeam
      VStack(alignment: .leading, spacing: 15) {
        Text(
          t(
            "Pokaż kod przy kasie, żeby zebrać pieczątkę. Pełna karta to nagroda.",
            "Show your code at the counter to collect a stamp. Fill the card to claim your reward.",
            "Показывайте код на кассе и собирайте отметки. Заполните карту, чтобы получить награду.",
            "Показуйте код на касі, щоб збирати штампи. Заповніть картку й отримайте винагороду.")
        )
        .font(.subheadline).fixedSize(horizontal: false, vertical: true)
        cardEntryButton(
          title: creating
            ? t("Tworzenie karty…", "Creating your card…", "Создаём карту…", "Створюємо картку…")
            : t("Utwórz kartę", "Create my card", "Создать карту", "Створити картку"),
          systemImage: "arrow.right"
        ) { Task { await createCard() } }
        .disabled(creating)
      }
      .padding(.horizontal, 17).padding(.bottom, 17).padding(.top, 7)
    }
    .background(palette.surface, in: .rect(cornerRadius: palette.actionCorner))
    .clipShape(.rect(cornerRadius: palette.actionCorner))
    .shadow(color: palette.ink.opacity(0.09), radius: 11, x: 0, y: 4)
  }

  private func cardEntryButton(title: String, systemImage: String, action: @escaping () -> Void)
    -> some View
  {
    VenueNativeButton(title: title, systemImage: systemImage, palette: palette, action: action)
  }

  private func remainingStamps(_ card: VenueLoyaltyCard) -> String {
    let n = max(0, card.goal - card.stamps)
    let last = n % 10
    let teen = (11...14).contains(n % 100)
    let few = (2...4).contains(last) && !teen
    let pl = n == 1 ? "pieczątka" : few ? "pieczątki" : "pieczątek"
    let ru = last == 1 && !teen ? "отметка" : few ? "отметки" : "отметок"
    let uk = last == 1 && !teen ? "штамп" : few ? "штампи" : "штампів"
    return "\(n) " + t(pl, n == 1 ? "stamp" : "stamps", ru, uk)
  }

  private func checkout(_ card: VenueLoyaltyCard) -> some View {
    let remainder = remainingStamps(card)
    return VStack(alignment: .leading, spacing: 0) {
      VStack(alignment: .leading, spacing: 6) {
        Text(t("Karta na pieczątki", "Stamp card", "Карта отметок", "Картка зі штампами"))
          .font(.system(.caption, design: .monospaced, weight: .semibold)).textCase(.uppercase)
          .foregroundStyle(palette.peach)
        Text(t("Pokaż przy kasie", "Show at the counter", "Покажите на кассе", "Покажіть на касі"))
          .font(palette.display(.largeTitle))
          .fixedSize(horizontal: false, vertical: true)
          .accessibilityAddTraits(.isHeader)
          .accessibilityFocused($focusedHeading, equals: .checkout)
          .task {
            guard focusCheckoutOnCreate else { return }
            await Task.yield()
            guard !Task.isCancelled else { return }
            focusedHeading = .checkout
            focusCheckoutOnCreate = false
          }
      }
      .padding(.horizontal, 19).padding(.vertical, 15)
      .frame(maxWidth: .infinity, alignment: .leading)
      .foregroundStyle(cream).background(receiptInk)
      .overlay { GuestPaperGrain(ink: cream).opacity(0.45) }
      VStack(spacing: 2) {
        ZStack {
          GuestCheckoutCode(
            value: card.checkout,
            unavailable: t(
              "Użyj kodu poniżej", "Use the code below", "Используйте код ниже",
              "Скористайтеся кодом нижче"), side: 174
          )
          .accessibilityLabel(t("Kod QR karty", "Card QR code", "QR-код карты", "QR-код картки"))
          GuestScanCorners(color: receiptInk.opacity(0.56))
            .frame(width: 177, height: 177)
        }
        .frame(height: 180)
        Text(card.code)
          .font(.system(.footnote, design: .monospaced, weight: .semibold))
          .tracking(1.2).foregroundStyle(palette.ink).textSelection(.enabled)
          .accessibilityLabel(
            t(
              "Numer karty \(card.code)", "Card number \(card.code)", "Номер карты \(card.code)",
              "Номер картки \(card.code)"))
      }
      .padding(.horizontal, 16).padding(.top, 10).padding(.bottom, 4)
      .frame(maxWidth: .infinity)
      .background(.white)
      receiptSeam
      VStack(alignment: .leading, spacing: 12) {
        ViewThatFits(in: .horizontal) {
          HStack(alignment: .firstTextBaseline, spacing: 12) {
            progressTitle(card, remainder: remainder).fixedSize()
            Spacer(minLength: 0)
            progressFraction(card)
          }
          VStack(alignment: .leading, spacing: 4) {
            progressTitle(card, remainder: remainder)
            progressFraction(card)
          }
        }
        stampRow(count: card.stamps, goal: card.goal)
        if receivedStamps > 0 && !showingSavedBalance {
          HStack(spacing: 8) {
            printedSeal()
              .frame(width: 32, height: 32)
            Text(stampReceipt(receivedStamps)).font(.footnote.weight(.semibold))
          }
          .accessibilityElement(children: .combine)
        }
        if card.rewardAvailable && !showingSavedBalance {
          Text(
            t(
              "Pokaż ten kod obsłudze, aby odebrać nagrodę.",
              "Show this code to staff to claim your reward.",
              "Покажите этот код сотрудникам, чтобы получить награду.",
              "Покажіть цей код на касі, щоб отримати винагороду.")
          )
          .font(.footnote)
          .fixedSize(horizontal: false, vertical: true)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .foregroundStyle(receiptInk).padding(.horizontal, 16).padding(.vertical, 12)
      .background(rewardBand(available: card.rewardAvailable && !showingSavedBalance))
      if showingSavedBalance { savedBalanceStatus }
      walletSection
    }
    .background(palette.surface, in: .rect(cornerRadius: palette.actionCorner))
    .clipShape(.rect(cornerRadius: palette.actionCorner))
    .shadow(color: palette.ink.opacity(0.09), radius: 11, x: 0, y: 4)
  }

  private func progressTitle(_ card: VenueLoyaltyCard, remainder: String) -> some View {
    Text(
      showingSavedBalance
        ? t(
          "Zapisane pieczątki", "Last saved stamps", "Последние сохранённые отметки",
          "Останні збережені штампи")
        : card.rewardAvailable
          ? t("Nagroda do odbioru", "Reward ready to claim", "Награда готова", "Винагорода готова")
          : t(
            "\(remainder) do nagrody", "\(remainder) to your reward", "\(remainder) до награды",
            "До винагороди ще \(remainder)")
    )
    .font(palette.display(.headline))
    .fixedSize(horizontal: false, vertical: true)
    .accessibilityAddTraits(.isHeader)
  }

  private var savedBalanceStatus: some View {
    VStack(alignment: .leading, spacing: 6) {
      Label {
        Text(
          t(
            "Możesz pokazać zapisany kod przy kasie. Liczba pieczątek może się różnić.",
            "You can show your saved code at the counter. Your stamp count may have changed.",
            "Покажите сохранённый код на кассе. Количество отметок могло измениться.",
            "Покажіть збережений код на касі. Кількість штампів могла змінитися.")
        )
        .fixedSize(horizontal: false, vertical: true)
      } icon: {
        Image(systemName: "checkmark.shield").accessibilityHidden(true)
      }
      .font(.footnote)
      if failed {
        Button {
          Task { await refresh() }
        } label: {
          Label(
            t(
              "Sprawdź pieczątki", "Check stamp balance", "Проверить отметки",
              "Перевірити кількість штампів"), systemImage: "arrow.clockwise"
          )
          .font(.footnote.weight(.semibold))
          .frame(minHeight: 44, alignment: .leading)
        }
        .disabled(checkingBalance)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .foregroundStyle(palette.ink)
    .padding(.horizontal, 16)
    .padding(.vertical, 11)
    .background(palette.surface)
  }

  private func progressFraction(_ card: VenueLoyaltyCard) -> some View {
    Text("\(card.stamps) / \(card.goal)")
      .font(.system(.footnote, design: .monospaced, weight: .semibold))
      .foregroundStyle(receiptInk)
      .fixedSize()
      .contentTransition(reduceMotion ? .identity : .numericText())
      .animation(reduceMotion ? nil : .easeOut(duration: 0.22), value: card.stamps)
      .accessibilityHidden(true)
  }

  private func rewardBand(available: Bool) -> some View {
    ZStack {
      palette.surface
      palette.peach
        .mask(GuestRewardPaper(progress: available ? 1 : 0).fill(.white))
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }

  private func printedSeal() -> some View {
    GuestPrintedSeal(palette: palette, fill: palette.peach, ink: palette.ink)
  }

  private func stampRow(count: Int, goal: Int, diameter: CGFloat = 41) -> some View {
    let visible = max(1, min(goal, 12))
    let columns = Array(
      repeating: GridItem(.flexible(), spacing: 6),
      count: min(visible, typeSize.isAccessibilitySize ? 3 : 6))
    return LazyVGrid(columns: columns, alignment: .center, spacing: 8) {
      ForEach(0..<visible, id: \.self) { index in
        let stamped = index < count
        let isReward = index == goal - 1
        ZStack {
          if stamped {
            printedSeal()
          } else if isReward {
            Circle().fill(cream)
            Circle().strokeBorder(receiptInk, lineWidth: 1.5)
            Image(systemName: "gift").font(.system(size: 15, weight: .semibold)).foregroundStyle(
              receiptInk)
          } else {
            Circle().strokeBorder(
              receiptInk.opacity(0.64), style: StrokeStyle(lineWidth: 1, dash: [2, 3]))
          }
        }
        .frame(maxWidth: diameter)
        .aspectRatio(1, contentMode: .fit)
        .accessibilityHidden(true)
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(t("Pieczątki", "Stamps", "Отметки", "Штампи"))
    .accessibilityValue(
      t("\(count) z \(goal)", "\(count) of \(goal)", "\(count) из \(goal)", "\(count) із \(goal)")
    )
    .animation(reduceMotion ? nil : .easeOut(duration: 0.22), value: count)
  }

  @ViewBuilder private var walletSection: some View {
    if walletChecked, walletMembership == card?.checkout,
      walletLookup != nil || installedPass != nil
    {
      receiptSeam
      VStack(spacing: 11) {
        if walletLookupFailed, walletLookup != nil {
          cardEntryButton(
            title: t(
              "Sprawdź Wallet ponownie", "Retry Wallet setup", "Проверить Wallet ещё раз",
              "Ще раз перевірити Wallet"),
            systemImage: "arrow.clockwise"
          ) { walletLookupAttempt += 1 }
        } else if installedPass != nil || canAddApplePass {
          HStack(spacing: 8) {
            appleWalletAction
            if walletLookup != nil && (googleWalletAvailable || canRefreshPass) {
              Menu {
                if canRefreshPass {
                  Button(
                    t(
                      "Uaktualnij kartę w Wallet", "Update Wallet pass", "Обновить карту в Wallet",
                      "Оновити картку у Wallet"), systemImage: "arrow.clockwise"
                  ) {
                    walletRequest = .refreshApple
                  }
                }
                if googleWalletAvailable {
                  Button(
                    t(
                      "Dodaj do Portfela Google", "Add to Google Wallet",
                      "Добавить в Google Кошелек", "Додати в Google Гаманець"),
                    systemImage: "wallet.pass"
                  ) {
                    walletRequest = .addGoogle
                  }
                }
              } label: {
                Image(systemName: "ellipsis.circle").font(.title3).frame(width: 44, height: 44)
              }
              .accessibilityLabel(
                t("Opcje portfela", "Wallet options", "Параметры кошелька", "Налаштування гаманця")
              )
              .disabled(walletRequest != nil)
            }
          }
        } else if walletLookup != nil && googleWalletAvailable {
          googleWalletAction
        } else if showPreview {
          cardEntryButton(
            title: t(
              "Podgląd karty", "Preview card", "Предпросмотр карты", "Попередній перегляд картки"),
            systemImage: "wallet.pass"
          ) { preview = true }
        }
        if walletRequest != nil {
          ProgressView().accessibilityLabel(
            t(
              "Przygotowujemy kartę…", "Preparing your pass…", "Подготавливаем карту…",
              "Готуємо картку…"))
        }
      }
      .padding(.horizontal, 19).padding(.vertical, 12)
      .frame(maxWidth: .infinity)
    }
  }

  private var canAddApplePass: Bool {
    walletAvailable && PKAddPassesViewController.canAddPasses()
  }

  private var canRefreshPass: Bool {
    installedPass != nil && canAddApplePass && !walletUpdates
  }

  @ViewBuilder private var appleWalletAction: some View {
    if let installedPass {
      if let url = installedPass.passURL {
        Button {
          openURL(url)
        } label: {
          HStack(spacing: 9) {
            Image("AppleWalletIcon").resizable().frame(width: 26, height: 26)
              .clipShape(.rect(cornerRadius: 6)).accessibilityHidden(true)
            Text(
              t(
                "Otwórz w Apple Wallet", "Open in Apple Wallet", "Открыть в Apple Wallet",
                "Відкрити в Apple Wallet"))
            Image(systemName: "arrow.up.right").font(.caption.weight(.semibold))
              .accessibilityHidden(true)
          }
          .font(.subheadline.weight(.semibold)).frame(minHeight: 44).contentShape(.rect)
        }
        .buttonStyle(.plain)
        .disabled(walletRequest != nil)
      } else {
        Label(
          t(
            "Karta w Apple Wallet", "Pass in Apple Wallet", "Карта в Apple Wallet",
            "Картка в Apple Wallet"), systemImage: "checkmark.circle.fill"
        )
        .font(.subheadline.weight(.semibold))
      }
    } else {
      WalletAddButton(enabled: walletLookup != nil && walletRequest == nil) {
        walletRequest = .addApple
      }
      .frame(maxWidth: 210)
      .frame(height: 52)
    }
  }

  private var googleWalletAction: some View {
    Button {
      walletRequest = .addGoogle
    } label: {
      Image(
        t(
          "GoogleWalletBadgePL", "GoogleWalletBadgeEN", "GoogleWalletBadgeRU", "GoogleWalletBadgeUK"
        )
      )
      .resizable().scaledToFit()
      .frame(height: 55)
      .accessibilityHidden(true)
    }
    .buttonStyle(.plain)
    .accessibilityLabel(
      t(
        "Dodaj do Portfela Google", "Add to Google Wallet", "Добавить в Google Кошелек",
        "Додати в Google Гаманець")
    )
    .accessibilityHint(
      t(
        "Otwiera stronę Portfela Google.", "Opens the Google Wallet website.",
        "Открывает сайт Google Кошелек.", "Відкриває сайт Google Гаманця.")
    )
    .disabled(walletLookup == nil || walletRequest != nil)
  }

  private func previewField(_ label: String, value: String) -> some View {
    VStack(alignment: .leading, spacing: 3) {
      Text(label).font(.system(.caption, design: .monospaced, weight: .semibold))
        .textCase(.uppercase).foregroundStyle(palette.peach)
      Text(value).font(.headline.weight(.semibold)).foregroundStyle(cream)
        .fixedSize(horizontal: false, vertical: true)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .combine)
  }

  private func previewStampBand(_ card: VenueLoyaltyCard) -> some View {
    VStack(alignment: .leading, spacing: 10) {
      progressTitle(card, remainder: remainingStamps(card))
      stampRow(count: card.stamps, goal: card.goal)
    }
    .foregroundStyle(receiptInk)
    .padding(.horizontal, 18).padding(.vertical, 14)
    .background(rewardBand(available: false))
  }

  private var walletIdentity: some View {
    let layout =
      typeSize.isAccessibilitySize
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: 9))
      : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 16))
    return layout {
      HStack(spacing: 5) {
        GuestPapayaMark(palette: palette).frame(width: 23, height: 25)
        HStack(spacing: 0) {
          Text("Papu").foregroundStyle(cream)
          Text("Pay").foregroundStyle(palette.primary)
        }
        .font(Papu.wordmark(22))
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel("PapuPay")
      Text(venueName)
        .font(.subheadline.weight(.semibold))
        .foregroundStyle(cream)
        .frame(maxWidth: .infinity, alignment: typeSize.isAccessibilitySize ? .leading : .trailing)
        .fixedSize(horizontal: false, vertical: true)
    }
    .padding(.horizontal, 18).padding(.vertical, 16)
  }

  private var cardPreview: some View {
    NavigationStack {
      ScrollView {
        if let card {
          VStack(alignment: .leading, spacing: 16) {
            Text(
              t(
                "Podgląd w Wallet", "Wallet preview", "Предпросмотр Wallet",
                "Попередній перегляд у Wallet")
            )
            .font(palette.display(.title))
            .foregroundStyle(receiptInk)
            .accessibilityAddTraits(.isHeader)
            VStack(alignment: .leading, spacing: 0) {
              walletIdentity
              previewStampBand(card)
              previewField(
                t("Przy kasie", "At checkout", "На кассе", "На касі"),
                value: t("Pokaż ten kod", "Show this code", "Покажите код", "Покажіть код")
              )
              .padding(.horizontal, 18).padding(.top, 15)
              VStack(spacing: 5) {
                GuestCheckoutCode(
                  value: card.checkout,
                  unavailable: t(
                    "Kod QR niedostępny", "QR code unavailable", "QR-код недоступен",
                    "QR-код недоступний")
                )
                .accessibilityLabel(
                  t("Kod QR karty", "Card QR code", "QR-код карты", "QR-код картки"))
                Text(card.code)
                  .font(.system(.caption, design: .monospaced, weight: .semibold))
                  .tracking(1.5).foregroundStyle(palette.ink).textSelection(.enabled)
                  .accessibilityLabel(
                    t(
                      "Numer karty \(card.code)", "Card number \(card.code)",
                      "Номер карты \(card.code)", "Номер картки \(card.code)"))
              }
              .padding(8)
              .background(.white, in: .rect(cornerRadius: 8))
              .frame(maxWidth: .infinity)
              .padding(16)
            }
            .background(receiptInk, in: .rect(cornerRadius: palette.actionCorner))
            .clipShape(.rect(cornerRadius: palette.actionCorner))
            .shadow(color: receiptInk.opacity(0.14), radius: 12, x: 0, y: 6)
            Text(
              t(
                "To podgląd karty. Przy kasie pokaż ten kod QR.",
                "This is a pass preview. You can show this QR code at the counter.",
                "Это предварительный просмотр. Покажите этот QR-код на кассе.",
                "Це попередній перегляд. Покажіть цей QR-код на касі.")
            )
            .font(.footnote).foregroundStyle(palette.muted)
            .fixedSize(horizontal: false, vertical: true)
          }
          .padding(18)
          .frame(maxWidth: 510)
          .frame(maxWidth: .infinity)
        }
      }
      .foregroundStyle(palette.ink)
      .background(palette.paper.ignoresSafeArea())
      .toolbar { Button(t("Gotowe", "Done", "Готово", "Готово")) { preview = false } }
      .tint(receiptInk)
    }
    .presentationDragIndicator(.visible)
  }

  @MainActor private func refresh() async {
    guard !creating, !checkingBalance, scenePhase == .active, wallet == nil, !preview else {
      return
    }
    if !ready, card == nil, let saved = api.cachedCard() {
      card = saved
      ready = true
    }
    checkingBalance = true
    defer { checkingBalance = false }
    readGeneration += 1
    let generation = readGeneration
    do {
      let found = try await api.card()
      guard !Task.isCancelled, !creating, generation == readGeneration else { return }
      guard scenePhase == .active, wallet == nil, !preview else { return }
      // Compare with what this device last showed, so stamps given while the
      // app was closed still get their confirmation, and an older answer
      // (a slow request) never replaces a newer balance.
      let change = VenueStampObservation.record(found, venue: api.venue)
      if change == .stale {
        failed = true
        balanceConfirmed = false
        ready = true
        return
      }
      if case .earned(let count) = change, let found {
        receivedStamps = count
        rewardArrival = found.rewardAvailable
        confirmStampMotion()
        let reward = t(
          "Nagroda do odbioru.", "Your reward is ready.", "Награда готова.", "Винагорода готова.")
        AccessibilityNotification.Announcement(
          stampReceipt(count) + (rewardArrival ? " " + reward : "")
        ).post()
      } else if card?.checkout != found?.checkout || card?.stamps != found?.stamps {
        receivedStamps = 0
        rewardArrival = false
      }
      if found != card { card = found }
      balanceConfirmed = found != nil
      failed = false
    } catch is CancellationError {
      return
    } catch {
      if !Task.isCancelled, generation == readGeneration {
        balanceConfirmed = false
        failed = true
      }
    }
    if !Task.isCancelled { ready = true }
  }

  @MainActor private func createCard() async {
    guard !creating else { return }
    readGeneration += 1
    issuanceFailed = false
    creating = true
    defer { creating = false }
    do {
      guard let created = try await api.card(create: true) else {
        throw URLError(.badServerResponse)
      }
      _ = VenueStampObservation.record(created, venue: api.venue)
      withAnimation(reduceMotion ? nil : .spring(response: 0.37, dampingFraction: 0.85)) {
        focusCheckoutOnCreate = true
        card = created
        balanceConfirmed = true
        cardMotion += 1
        failed = false
      }
    } catch { issuanceFailed = true }
  }

  @MainActor private func confirmStampMotion() {
    stampMotion += 1
  }

  private func stampReceipt(_ count: Int) -> String {
    if count == 1 {
      return t("Pieczątka dodana.", "Stamp collected.", "Отметка получена.", "Ви отримали штамп.")
    }
    return t(
      "Nowe pieczątki: \(count).", "\(count) stamps collected.", "Новых отметок: \(count).",
      "Нових штампів: \(count).")
  }

  private func announceStamp(rewardAvailable: Bool) {
    let message =
      rewardAvailable
      ? t(
        "Pieczątka dodana. Nagroda do odbioru.", "Stamp collected. Your reward is ready.",
        "Отметка получена. Награда готова.", "Ви отримали штамп. Винагорода готова.")
      : t("Pieczątka dodana.", "Stamp collected.", "Отметка получена.", "Ви отримали штамп.")
    AccessibilityNotification.Announcement(message).post()
  }

  private func passIsInstalled(_ pass: PKPass) -> Bool {
    PKPassLibrary.isPassLibraryAvailable() && PKPassLibrary().containsPass(pass)
  }

  private func signedPass(for membership: VenueLoyaltyCard) async throws -> PKPass {
    try await PKPass(data: api.applePass(language: language))
  }

  @MainActor private func prepareWallet(_ request: WalletRequest) async {
    defer { if walletRequest == request { walletRequest = nil } }
    guard let membership = card, walletLookup != nil else { return }
    do {
      if request == .addGoogle {
        let url = try await api.googlePassURL()
        guard !Task.isCancelled, card?.checkout == membership.checkout, scenePhase == .active else {
          return
        }
        openURL(url) { accepted in
          if !accepted && card?.checkout == membership.checkout { walletFailure = request }
        }
        return
      }
      let pass = try await signedPass(for: membership)
      guard !Task.isCancelled, card?.checkout == membership.checkout, scenePhase == .active else {
        return
      }
      let alreadyInstalled = passIsInstalled(pass)
      if alreadyInstalled {
        installedPass = pass
        previouslyInstalled = membership.fingerprint(in: api.venue)
        if request == .addApple, let url = pass.passURL {
          openURL(url) { opened in
            if !opened && card?.checkout == membership.checkout { walletFailure = request }
          }
          return
        }
      } else {
        installedPass = nil
        if previouslyInstalled == membership.fingerprint(in: api.venue) {
          previouslyInstalled = Data()
        }
      }
      // Wallet reviews the new version under the existing pass type and serial number.
      guard let controller = PKAddPassesViewController(pass: pass) else {
        throw URLError(.cannotDecodeContentData)
      }
      let review = NativeWalletPass(
        controller: controller, pass: pass, membership: membership.checkout,
        wasInstalled: alreadyInstalled)
      pendingWalletCheck = review
      wallet = review
    } catch is CancellationError {
      return
    } catch {
      if !Task.isCancelled && card?.checkout == membership.checkout {
        if request == .addApple, let url = installedPass?.passURL {
          openURL(url)
        } else {
          walletFailure = request
        }
      }
    }
  }
}

/// Reveals the earned reward stock with a perforated paper edge, in place.
private struct GuestRewardPaper: Shape {
  var progress: CGFloat
  var animatableData: CGFloat {
    get { progress }
    set { progress = newValue }
  }

  func path(in rect: CGRect) -> Path {
    let fraction = min(max(0, progress), 1)
    guard fraction > 0 else { return Path() }
    guard fraction < 1 else { return Path(rect) }
    let edge = rect.minX + rect.width * fraction
    let toothDepth = min(3, edge - rect.minX)
    let teeth = max(1, Int((rect.height / 6).rounded(.up)))
    var path = Path()
    path.move(to: CGPoint(x: rect.minX, y: rect.minY))
    for index in 0...teeth {
      path.addLine(
        to: CGPoint(
          x: edge - (index.isMultiple(of: 2) ? 0 : toothDepth),
          y: rect.minY + rect.height * CGFloat(index) / CGFloat(teeth)
        ))
    }
    path.addLine(to: CGPoint(x: rect.minX, y: rect.maxY))
    path.closeSubpath()
    return path
  }
}

/// A scalloped, two-colour ink impression for the membership and individual punches.
private struct GuestPrintedSeal: View {
  let palette: VenueGuestPalette
  let fill: Color
  let ink: Color

  var body: some View {
    GeometryReader { geometry in
      let side = min(geometry.size.width, geometry.size.height)
      ZStack {
        Canvas { context, size in
          let center = CGPoint(x: size.width / 2, y: size.height / 2)
          let radius = min(center.x, center.y)
          var rim = Path()
          for step in 0..<192 {
            let angle = CGFloat(step) * .pi / 96
            let tooth = radius * (0.965 + 0.035 * cos(angle * 16))
            let point = CGPoint(x: center.x + tooth * cos(angle), y: center.y + tooth * sin(angle))
            if step == 0 { rim.move(to: point) } else { rim.addLine(to: point) }
          }
          rim.closeSubpath()
          context.fill(rim, with: .color(fill))
        }
        Circle().strokeBorder(ink, lineWidth: max(0.75, side / 80))
          .padding(side * 0.10)
        GuestPapayaMark(palette: palette)
          .frame(width: side * 0.57, height: side * 0.64)
          .rotationEffect(.degrees(11))
      }
      .frame(width: side, height: side)
    }
    .aspectRatio(1, contentMode: .fit)
    .accessibilityHidden(true)
  }
}

private struct GuestCheckoutCode: View {
  let value: String
  let unavailable: String
  var side: CGFloat = 168
  @State private var rendered: (value: String, bitmap: UIImage?)?

  var body: some View {
    ZStack {
      RoundedRectangle(cornerRadius: 8).fill(.white)
      if let rendered, rendered.value == value {
        if let bitmap = rendered.bitmap {
          Image(uiImage: bitmap)
            .interpolation(.none).resizable().scaledToFit()
            .padding(4)
            .accessibilityHidden(true)
        } else {
          Text(unavailable).font(.footnote.weight(.medium))
            .multilineTextAlignment(.center).foregroundStyle(.black).padding(8)
        }
      }
    }
    .frame(width: side, height: side)
    .accessibilityElement(children: .ignore)
    .accessibilityValue(rendered?.value == value && rendered?.bitmap == nil ? unavailable : "")
    .task(id: value) { rendered = (value, CheckoutQR.image(value)) }
    .transaction { $0.animation = nil }
  }
}

private struct GuestScanCorners: View {
  let color: Color

  var body: some View {
    Canvas { context, size in
      let length = 13.0
      let positions = [
        (CGPoint(x: 0, y: 0), 1.0, 1.0),
        (CGPoint(x: size.width, y: 0), -1.0, 1.0),
        (CGPoint(x: 0, y: size.height), 1.0, -1.0),
        (CGPoint(x: size.width, y: size.height), -1.0, -1.0),
      ]
      var path = Path()
      for (point, dx, dy) in positions {
        path.move(to: CGPoint(x: point.x + length * dx, y: point.y))
        path.addLine(to: point)
        path.addLine(to: CGPoint(x: point.x, y: point.y + length * dy))
      }
      context.stroke(
        path, with: .color(color),
        style: StrokeStyle(lineWidth: 1.4, lineCap: .round, lineJoin: .round))
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

private enum CheckoutQR {
  static let context = CIContext()

  static func image(_ checkout: String) -> UIImage? {
    let filter = CIFilter.qrCodeGenerator()
    filter.message = Data(checkout.utf8)
    filter.correctionLevel = "M"
    guard let pattern = filter.outputImage else { return nil }
    let white = CIImage(color: CIColor.white).cropped(to: pattern.extent.insetBy(dx: -4, dy: -4))
    let output = pattern.composited(over: white).transformed(by: .init(scaleX: 10, y: 10))
    guard let bitmap = context.createCGImage(output, from: output.extent) else { return nil }
    return UIImage(cgImage: bitmap)
  }
}

private struct NativeWalletPass: Identifiable {
  let id = UUID()
  let controller: PKAddPassesViewController
  let pass: PKPass
  let membership: String
  let wasInstalled: Bool
}

private struct WalletAddButton: UIViewRepresentable {
  let enabled: Bool
  let action: () -> Void

  func makeUIView(context: Context) -> PKAddPassButton {
    let button = PKAddPassButton(addPassButtonStyle: .black)
    button.addAction(UIAction { _ in context.coordinator.action() }, for: .touchUpInside)
    return button
  }
  func updateUIView(_ view: PKAddPassButton, context: Context) {
    context.coordinator.action = action
    view.isEnabled = enabled
  }
  func sizeThatFits(_ proposal: ProposedViewSize, uiView: PKAddPassButton, context: Context)
    -> CGSize?
  {
    guard let width = proposal.width, let height = proposal.height else { return nil }
    return CGSize(width: width, height: height)
  }
  func makeCoordinator() -> Coordinator { Coordinator(action) }

  final class Coordinator {
    var action: () -> Void
    init(_ action: @escaping () -> Void) { self.action = action }
  }
}

private struct WalletPresentation: UIViewControllerRepresentable {
  let controller: PKAddPassesViewController
  let dismiss: () -> Void

  func makeUIViewController(context: Context) -> PKAddPassesViewController {
    controller.delegate = context.coordinator
    return controller
  }
  func updateUIViewController(_ controller: PKAddPassesViewController, context: Context) {}
  func makeCoordinator() -> Coordinator { Coordinator(dismiss) }

  final class Coordinator: NSObject, PKAddPassesViewControllerDelegate {
    let dismiss: () -> Void
    init(_ dismiss: @escaping () -> Void) { self.dismiss = dismiss }
    func addPassesViewControllerDidFinish(_ controller: PKAddPassesViewController) { dismiss() }
  }
}

enum VenueWiFiJoinError: Error { case unavailable }

enum VenueWiFiJoin {
  @MainActor static func apply(_ details: VenueGuestWiFi) async throws {
    let config: NEHotspotConfiguration
    switch details.security {
    case .nopass:
      config = NEHotspotConfiguration(ssid: details.ssid)
    case .WPA, .WEP:
      guard let password = details.password else { throw VenueWiFiJoinError.unavailable }
      config = NEHotspotConfiguration(
        ssid: details.ssid, passphrase: password, isWEP: details.security == .WEP)
    }
    config.hidden = details.hidden
    do {
      try await NEHotspotConfigurationManager.shared.apply(config)
    } catch let error as NSError
      where error.domain == NEHotspotConfigurationErrorDomain
      && error.code == NEHotspotConfigurationError.alreadyAssociated.rawValue
    {
      return
    }
  }
}

struct VenueWiFiHelp: View {
  let details: VenueGuestWiFi?
  let failed: Bool
  let language: GuestLanguage
  let palette: VenueGuestPalette
  var busy = false
  let connect: () -> Void
  @Environment(\.dynamicTypeSize) private var typeSize
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var revealed = false
  @State private var copied = false
  @State private var copyCount = 0

  private func t(_ pl: String, _ en: String, _ ru: String, _ uk: String) -> String {
    language.text(pl, en, ru, uk)
  }

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        VStack(alignment: .leading, spacing: 0) {
          ticketHeading
          if let details {
            networkTicket(details)
          } else {
            Text(
              t(
                "Poproś obsługę o nazwę sieci dla gości i hasło.",
                "Ask staff for the guest network name and password.",
                "Узнайте у сотрудников название гостевой сети и пароль.",
                "Запитайте в персоналу назву й пароль гостьової мережі.")
            )
            .font(.subheadline)
            .fixedSize(horizontal: false, vertical: true)
            .padding(20)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(palette.surface)
        .clipShape(.rect(cornerRadius: 16))
        .overlay { RoundedRectangle(cornerRadius: 16).strokeBorder(palette.ink, lineWidth: 1.5) }
        .background {
          RoundedRectangle(cornerRadius: 16).fill(palette.ink).offset(x: 3, y: 4)
        }
        if failed && details != nil {
          Text(
            t(
              "Wybierz tę sieć w ustawieniach Wi-Fi.", "Choose this network in Wi-Fi settings.",
              "Выберите эту сеть в настройках Wi-Fi.", "Виберіть цю мережу в параметрах Wi-Fi.")
          )
          .font(.footnote).foregroundStyle(palette.muted)
        }
        if failed || details != nil {
          VenueNativeButton(
            title: busy
              ? t("Łączenie…", "Connecting…", "Подключение…", "Підключаємося…")
              : t(
                "Połącz z Wi-Fi", "Connect to Wi-Fi", "Подключиться к Wi-Fi",
                "Підключитися до Wi-Fi"),
            systemImage: "wifi", palette: palette, action: connect
          )
          .disabled(busy)
        }
      }
      .padding(20)
      .frame(maxWidth: 530, alignment: .leading)
      .frame(maxWidth: .infinity)
    }
    .foregroundStyle(palette.ink)
    .background(palette.paper.ignoresSafeArea())
    .sensoryFeedback(.success, trigger: copyCount)
    .onChange(of: details?.ssid) {
      revealed = false
      copied = false
    }
    .task(id: copyCount) {
      guard copied else { return }
      do { try await Task.sleep(for: .seconds(2)) } catch { return }
      copied = false
    }
  }

  private var ticketHeading: some View {
    HStack(alignment: .center, spacing: 12) {
      Text(t("Wi-Fi dla gości", "Guest Wi-Fi", "Гостевой Wi-Fi", "Гостьовий Wi-Fi"))
        .font(palette.poster(33))
        .fixedSize(horizontal: false, vertical: true)
        .accessibilityAddTraits(.isHeader)
        .frame(maxWidth: .infinity, alignment: .leading)
      if !typeSize.isAccessibilitySize {
        Image(systemName: "wifi")
          .font(.system(size: 28, weight: .heavy))
          .foregroundStyle(palette.ink)
          .frame(width: 52, height: 52)
          .background(Color(hex: "FF9858"), in: .circle)
          .padding(4)
          .overlay {
            Circle().strokeBorder(
              Color(hex: "FFBF91"), style: StrokeStyle(lineWidth: 1, dash: [2, 3]))
          }
          .rotationEffect(.degrees(9))
          .accessibilityHidden(true)
      }
    }
    .padding(.horizontal, 20).padding(.vertical, 17)
    .foregroundStyle(palette.surface)
    .background(palette.forest)
  }

  private func networkTicket(_ details: VenueGuestWiFi) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      Rectangle().fill(palette.forest).frame(height: 1).overlay {
        Path { path in
          path.move(to: .zero)
          path.addLine(to: CGPoint(x: 600, y: 0))
        }.stroke(palette.surface.opacity(0.4), style: StrokeStyle(lineWidth: 1, dash: [3, 4]))
      }.clipped().accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 6) {
        Text(t("Nazwa sieci", "Network name", "Название сети", "Назва мережі"))
          .font(.system(.caption, design: .monospaced, weight: .semibold))
          .textCase(.uppercase).foregroundStyle(Color(hex: "FFBD8C"))
        Text(details.ssid).font(.subheadline.weight(.bold)).textSelection(.enabled)
          .fixedSize(horizontal: false, vertical: true)
        if details.security == .nopass {
          Text(t("Sieć bez hasła", "No password required", "Пароль не нужен", "Пароль не потрібен"))
            .font(.footnote)
        }
      }
      .padding(.horizontal, 20).padding(.vertical, 16)
      .frame(maxWidth: .infinity, alignment: .leading)
      .foregroundStyle(.white).background(palette.forest)
      if let password = details.password, details.security != .nopass {
        GuestPerforation(color: palette.forest.opacity(0.36), cutout: palette.paper)
        passwordSection(password)
      }
    }
  }

  private func passwordSection(_ password: String) -> some View {
    VStack(alignment: .leading, spacing: 7) {
      Text(t("Hasło", "Password", "Пароль", "Пароль"))
        .font(.system(.caption, design: .monospaced, weight: .semibold))
        .textCase(.uppercase).foregroundStyle(palette.muted)
      Text(revealed ? password : "••••••••••••")
        .font(.body.monospaced().weight(.semibold)).textSelection(.enabled)
        .fixedSize(horizontal: false, vertical: true)
        .accessibilityLabel(
          revealed
            ? password : t("Hasło ukryte", "Password hidden", "Пароль скрыт", "Пароль приховано"))
      ViewThatFits(in: .horizontal) {
        HStack(spacing: 10) { passwordActions(password) }
        VStack(alignment: .leading, spacing: 8) { passwordActions(password) }
      }
      .font(.caption.weight(.semibold))
      .buttonStyle(.bordered)
      .buttonBorderShape(.roundedRectangle(radius: 8))
      .tint(palette.forest)
    }
    .padding(.horizontal, 20).padding(.vertical, 14)
  }

  @ViewBuilder private func passwordActions(_ password: String) -> some View {
    Button {
      revealed.toggle()
    } label: {
      Label(
        revealed
          ? t("Ukryj", "Hide", "Скрыть", "Сховати") : t("Pokaż", "Show", "Показать", "Показати"),
        systemImage: revealed ? "eye.slash" : "eye"
      )
      .frame(minWidth: 44, minHeight: 44)
    }
    .accessibilityLabel(
      revealed
        ? t("Ukryj hasło", "Hide password", "Скрыть пароль", "Сховати пароль")
        : t("Pokaż hasło", "Show password", "Показать пароль", "Показати пароль"))
    Button {
      UIPasteboard.general.setItems(
        [["public.utf8-plain-text": password]],
        options: [
          .localOnly: true, .expirationDate: Date().addingTimeInterval(60),
        ])
      copied = true
      copyCount += 1
      AccessibilityNotification.Announcement(
        t("Hasło skopiowane.", "Password copied.", "Пароль скопирован.", "Пароль скопійовано.")
      ).post()
    } label: {
      Label(
        copied
          ? t("Skopiowano", "Copied", "Скопировано", "Скопійовано")
          : t("Kopiuj", "Copy", "Копировать", "Копіювати"),
        systemImage: copied ? "checkmark" : "doc.on.doc"
      )
      .frame(minWidth: 44, minHeight: 44)
      .contentTransition(reduceMotion ? .identity : .symbolEffect(.replace))
      .animation(reduceMotion ? nil : .easeInOut(duration: 0.18), value: copied)
    }
    .accessibilityLabel(
      t("Kopiuj hasło", "Copy password", "Скопировать пароль", "Скопіювати пароль")
    )
    .accessibilityValue(copied ? t("Skopiowano", "Copied", "Скопировано", "Скопійовано") : "")
  }
}
