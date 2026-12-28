import CoreImage.CIFilterBuiltins
import NetworkExtension
import PDFKit
import PassKit
import SwiftUI
import UIKit

struct VenueMenuSkeleton: View {
  let palette: VenueGuestPalette
  var document = false
  @Environment(\.dynamicTypeSize) private var typeSize

  var body: some View {
    let columns = Array(
      repeating: GridItem(.flexible(), spacing: 12),
      count: typeSize.isAccessibilitySize ? 1 : 2)
    let language = palette.language
    ScrollView {
      VStack(alignment: .leading, spacing: 18) {
        VenueHeading(
          title: language.text("Menu", "Menu", "Меню", "Меню", "قائمة الطعام"),
          subtitle: nil, palette: palette)
        Group {
          if document {
            RoundedRectangle(cornerRadius: 16).aspectRatio(0.71, contentMode: .fit)
          } else {
            LazyVGrid(columns: columns, spacing: 14) {
              ForEach(0..<4) { _ in
                VStack(alignment: .leading, spacing: 0) {
                  Rectangle().frame(height: typeSize.isAccessibilitySize ? 210 : 124)
                  VStack(alignment: .leading, spacing: 10) {
                    Capsule().frame(height: 15)
                    Capsule().frame(maxWidth: 55).frame(height: 11)
                    Capsule().frame(maxWidth: 94).frame(height: 10)
                  }
                  .padding(13)
                }
                .background(palette.surface)
                .clipShape(.rect(cornerRadius: 22))
              }
            }
          }
        }
        .foregroundStyle(palette.ink.opacity(0.095))
        .modifier(
          VenueSkeleton(
            label: language.text(
              "Wczytywanie menu…", "Loading menu…", "Загрузка меню…", "Завантажуємо меню…",
              "جارٍ تحميل القائمة…")))
      }
      .padding(20)
      .frame(maxWidth: 620, alignment: .leading)
      .frame(maxWidth: .infinity)
    }
    .background(palette.paper.ignoresSafeArea())
  }
}

struct VenueFeatureSkeleton: View {
  let palette: VenueGuestPalette

  var body: some View {
    VStack(alignment: .leading, spacing: 15) {
      Circle().frame(width: 60, height: 60)
      Capsule().frame(maxWidth: 165).frame(height: 24)
      Capsule().frame(height: 12)
      Capsule().frame(maxWidth: 204).frame(height: 12)
    }
    .foregroundStyle(palette.ink.opacity(0.095))
    .modifier(VenueSkeleton(label: palette.loadingVenue))
    .padding(20)
    .frame(maxWidth: 520, alignment: .leading)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    .background(palette.paper.ignoresSafeArea())
  }
}

struct VenueDessertMenu: View {
  let original: URL?
  let language: GuestLanguage
  let palette: VenueGuestPalette
  @Environment(\.dynamicTypeSize) private var typeSize
  let venue: VenueGuestLink
  let desserts: [GuestMenuDish]
  let isPolish: Bool
  @State private var presentation: Presentation?
  private typealias Dessert = GuestMenuDish

  private enum Presentation: Identifiable {
    case original
    case dessert(Dessert)

    var id: String {
      switch self {
      case .original: "original"
      case .dessert(let value): value.id
      }
    }
  }

  private func t(_ pl: String, _ en: String, _ ru: String, _ uk: String, _ ar: String) -> String {
    language.text(pl, en, ru, uk, ar)
  }
  var body: some View {
    ScrollView {
      LazyVStack(alignment: .leading, spacing: 0) {
        VenueHeading(
          title: t("Menu", "Menu", "Меню", "Меню", "قائمة الطعام"),
          subtitle: nil,
          palette: palette
        )
        .padding(.bottom, 18)
        let columns = Array(
          repeating: GridItem(.flexible(), spacing: 12, alignment: .top),
          count: typeSize.isAccessibilitySize ? 1 : 2)
        ForEach(GuestMenuSection.group(desserts, language: language)) { section in
          if let title = section.title {
            Text(title)
              .font(palette.display(.title2))
              .accessibilityAddTraits(.isHeader)
              .padding(.bottom, 10)
          }
          LazyVGrid(columns: columns, spacing: 14) {
            ForEach(section.items) { dessert in
              Button {
                presentation = .dessert(dessert)
              } label: {
                VenueDessertTile(
                  photo: venue.imageURL(dessert.photoUrl), dish: dessert, palette: palette)
              }
              .buttonStyle(GuestActionPress(prominent: true, cornerRadius: 22))
            }
          }
          .padding(.bottom, section.title == nil ? 0 : 20)
        }
        VStack(alignment: .leading, spacing: 9) {
          if original != nil {
            Button {
              presentation = .original
            } label: {
              Label(
                t("Menu (PDF)", "Menu (PDF)", "Меню (PDF)", "Меню (PDF)", "قائمة الطعام (PDF)"),
                systemImage: "doc.text"
              )
              .font(.footnote.weight(.semibold))
              .multilineTextAlignment(.leading)
              .padding(.horizontal, 12)
              .frame(maxWidth: .infinity, minHeight: 50)
              .foregroundStyle(palette.forest)
              .background(palette.surface, in: .capsule)
              .overlay { Capsule().strokeBorder(palette.line) }
            }
            .buttonStyle(.plain)
          }
        }
        .padding(.top, 14)
      }
      .padding(.horizontal, 20)
      .padding(.vertical, 20)
      .frame(maxWidth: 620, alignment: .leading)
      .frame(maxWidth: .infinity)
    }
    .background(palette.paper.ignoresSafeArea())
    .foregroundStyle(palette.ink)
    .sheet(item: $presentation) { destination in
      switch destination {
      case .dessert(let dessert):
        dessertDetail(dessert)
      case .original:
        NavigationStack {
          VenuePDFMenu(
            url: original, fallback: nil, language: language, isPolish: isPolish, palette: palette
          )
          .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
              Button(t("Zamknij", "Close", "Закрыть", "Закрити", "إغلاق")) { presentation = nil }
            }
          }
          .toolbarBackground(palette.paper, for: .navigationBar)
          .toolbarBackground(.visible, for: .navigationBar)
        }
      }
    }
  }

  private func dessertDetail(_ dessert: Dessert) -> some View {
    let words = dessert.text(for: language)
    let hasFacts =
      language != .pl || dessert.kcal != nil || !dessert.allergens.isEmpty
      || dessert.priceMinor != nil || dessert.soldOut == true
    return ScrollView {
      VStack(alignment: .leading, spacing: 10) {
        Color(hex: "F5F4F9")
          .frame(height: dessert.photoUrl == nil ? 48 : 227)
          .overlay {
            if let url = venue.imageURL(dessert.photoUrl) {
              VenueDishPhoto(url: url, palette: palette)
            }
          }
          .clipShape(.rect(cornerRadius: 24))
          .accessibilityHidden(true)
          .overlay(alignment: .topTrailing) {
            Button {
              presentation = nil
            } label: {
              Image(systemName: "xmark")
                .font(.system(size: 15, weight: .bold))
                .frame(width: 44, height: 44)
                .background(palette.surface, in: .circle)
                .overlay { Circle().strokeBorder(palette.ink, lineWidth: 1) }
            }
            .buttonStyle(.plain)
            .accessibilityLabel(t("Zamknij", "Close", "Закрыть", "Закрити", "إغلاق"))
          }
        Text(words.name)
          .font(palette.display(.title))
          .accessibilityAddTraits(.isHeader)
        VenueMenuPrice(dish: dessert, palette: palette)
        if !words.description.isEmpty {
          Text(words.description).font(.subheadline).foregroundStyle(palette.muted)
        }
        if language != .pl {
          menuFact(
            t(
              "W polskim menu", "On the Polish menu", "В польском меню", "У польському меню",
              "الاسم في القائمة البولندية"),
            value: dessert.name)
        }
        if !dessert.allergens.isEmpty {
          menuFact(
            t("Alergeny", "Allergens", "Аллергены", "Алергени", "مسببات الحساسية"),
            value: dessert.allergens)
        }
        if let energy = dessert.estimatedEnergy(language) {
          menuFact(
            t(
              "Szacunkowa wartość energetyczna porcji", "Estimated calories per serving",
              "Примерная калорийность порции", "Орієнтовна калорійність порції",
              "السعرات الحرارية التقديرية لكل حصة"),
            value: energy)
        }
      }
      .fixedSize(horizontal: false, vertical: true)
      .padding(.horizontal, 16).padding(.top, 20).padding(.bottom, 12)
      .frame(maxWidth: 420, alignment: .leading)
      .frame(maxWidth: .infinity)
    }
    .scrollBounceBehavior(.basedOnSize)
    .foregroundStyle(palette.ink)
    .presentationBackground(palette.surface)
    .presentationDragIndicator(.visible)
    .presentationDetents(
      typeSize >= .xxLarge ? [.large] : [.height(hasFacts ? 510 : 425), .large])
  }

  private func menuFact(_ label: String, value: String) -> some View {
    VStack(alignment: .leading, spacing: 4) {
      Rectangle().fill(palette.line).frame(height: 1).padding(.bottom, 4).accessibilityHidden(true)
      Text(label).font(.footnote).foregroundStyle(palette.muted)
      Text(value).font(.subheadline.weight(.semibold))
    }
    .accessibilityElement(children: .combine)
  }
}

struct VenueImageMenu: View {
  let image: URL
  let language: GuestLanguage
  let palette: VenueGuestPalette

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 15) {
        Text(language.text("Menu", "Menu", "Меню", "Меню", "قائمة الطعام"))
          .font(palette.display(.title))
          .accessibilityAddTraits(.isHeader)
        AsyncImage(url: image) { phase in
          if let picture = phase.image {
            picture.resizable().scaledToFit()
              .accessibilityLabel(
                language.text(
                  "Zdjęcie menu", "Menu photograph", "Фотография меню", "Фото меню", "صورة القائمة")
              )
          } else if phase.error != nil {
            Text(
              language.text(
                "Podgląd jest niedostępny.", "Menu preview unavailable.",
                "Предпросмотр недоступен.", "Попередній перегляд недоступний.",
                "معاينة القائمة غير متاحة.")
            )
            .foregroundStyle(palette.muted)
          } else {
            RoundedRectangle(cornerRadius: 16).fill(palette.ink.opacity(0.095))
              .aspectRatio(0.71, contentMode: .fit)
              .modifier(
                VenueSkeleton(
                  label: language.text(
                    "Wczytywanie menu…", "Loading menu…", "Загрузка меню…", "Завантажуємо меню…",
                    "جارٍ تحميل القائمة…")))
          }
        }
        Link(destination: image) {
          Label(
            language.text(
              "Otwórz oryginał", "Open original", "Открыть оригинал", "Відкрити оригінал",
              "افتح الأصل"),
            systemImage: "arrow.up.right"
          )
          .font(.footnote.weight(.semibold))
          .frame(minHeight: 44)
        }
      }
      .padding(20)
      .frame(maxWidth: 750, alignment: .leading)
      .frame(maxWidth: .infinity)
    }
    .foregroundStyle(palette.ink)
    .background(palette.paper.ignoresSafeArea())
  }
}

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
          Text(language.text("Menu", "Menu", "Меню", "Меню", "قائمة الطعام"))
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
                "Menu po polsku", "Menu in Polish", "Меню на польском языке", "Меню польською",
                "القائمة بالبولندية")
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
            "Menu jest niedostępne", "Menu unavailable", "Меню недоступно", "Меню недоступне",
            "القائمة غير متاحة"),
          systemImage: "doc",
          description: Text(
            language.text(
              "Zapytaj obsługę o menu.", "Ask staff for the menu.", "Попросите меню у сотрудников.",
              "Попросіть меню в персоналу.", "اطلب القائمة من الموظفين."))
        )
      } else {
        VenueMenuSkeleton(palette: palette, document: true)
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
      HStack(spacing: 12) {
        Text(title).font(palette.display(.headline))
          .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
        Spacer(minLength: 0)
        Image(systemName: systemImage).font(.headline)
          .frame(width: 38, height: 38)
          .foregroundStyle(palette.frosting).background(palette.ink, in: .circle)
          .accessibilityHidden(true)
      }
      .padding(.leading, 20).padding(.trailing, 12).padding(.vertical, 12)
      .frame(minHeight: 62)
      .foregroundStyle(palette.onAccent)
      .background(palette.primary, in: .rect(cornerRadius: 22))
      .contentShape(.rect(cornerRadius: 22))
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
  let logo: URL?
  /// A new member sees the current programme. Existing cards keep their own goal.
  var program: VenueGuestLoyalty?
  var programUnavailable: Bool
  let programLoadFailed: Bool
  let reloadProgram: () async -> Void
  @State var showingCheckout = false
  @Environment(\.scenePhase) private var scenePhase
  @Environment(\.openURL) private var openURL
  @Environment(\.dynamicTypeSize) private var typeSize
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  private enum CardHeading: Hashable { case stamps, checkout }
  @AccessibilityFocusState private var focusedHeading: CardHeading?
  @State private var card: VenueLoyaltyCard?
  @State private var ready = false
  @State private var creating = false
  @State private var issuanceFailed = false
  @State private var replacedVersion: Int?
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
  @State private var stampPlayback: SweetoStampPlayback?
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
  private var isSweeto: Bool { api.venue.slug == "sweeto" }
  private var cream: Color { isSweeto ? palette.frosting : palette.surface }
  private var receiptInk: Color { isSweeto ? palette.forest : palette.ink }
  private var stampStock: Color { Papu.butter }
  private func t(_ pl: String, _ en: String, _ ru: String, _ uk: String, _ ar: String) -> String {
    language.text(pl, en, ru, uk, ar)
  }

  private var cardSkeleton: some View {
    VStack(alignment: .leading, spacing: 16) {
      Capsule().frame(maxWidth: 168).frame(height: 28).padding(.vertical, 9)
      RoundedRectangle(cornerRadius: 26).frame(height: 272)
      RoundedRectangle(cornerRadius: 20).frame(height: 54)
    }
    .foregroundStyle(palette.ink.opacity(0.095))
    .modifier(
      VenueSkeleton(
        label: t(
          "Wczytywanie karty…", "Loading your card…", "Загрузка карты…", "Завантажуємо картку…",
          "جارٍ تحميل بطاقتك…")))
  }

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 15) {
        if let card {
          Group {
            membership(card)
          }
          .transition(reduceMotion ? .identity : .offset(y: 12).combined(with: .opacity))
        } else if ready {
          if failed || (programLoadFailed && program == nil) {
            Text(t("Twoja karta", "Your card", "Ваша карта", "Ваша картка", "بطاقتك"))
              .font(palette.display(.title)).accessibilityAddTraits(.isHeader)
            Text(
              t(
                "Nie udało się pobrać karty. Sprawdź połączenie i spróbuj ponownie.",
                "We couldn’t load your card. Check the connection and try again.",
                "Не удалось загрузить карту. Проверьте соединение и повторите попытку.",
                "Не вдалося завантажити картку. Перевірте з’єднання та спробуйте ще раз.",
                "تعذّر تحميل بطاقتك. تحقّق من اتصالك وحاول مجدداً.")
            )
            .font(.subheadline).foregroundStyle(palette.muted)
            VenueNativeButton(
              title: t(
                "Spróbuj ponownie", "Try again", "Повторить", "Спробувати ще раз", "حاول مرة أخرى"),
              systemImage: "arrow.clockwise", palette: palette
            ) {
              Task {
                if programLoadFailed { await reloadProgram() }
                await refresh()
              }
            }
          } else if programUnavailable {
            ContentUnavailableView(
              t(
                "Karty niedostępne", "Cards unavailable", "Карты недоступны", "Картки недоступні",
                "البطاقات غير متاحة"),
              systemImage: "rectangle.on.rectangle.slash",
              description: Text(
                t(
                  "Ten lokal nie oferuje teraz nowych kart.",
                  "This venue isn't issuing new cards right now.",
                  "Это заведение сейчас не выдаёт новые карты.",
                  "Цей заклад зараз не видає нових карток.",
                  "هذا المكان لا يصدر بطاقات جديدة حالياً.")))
          } else if program == nil {
            cardSkeleton
          } else {
            Group {
              membership(nil)
            }
            .transition(reduceMotion ? .identity : .opacity)
            if issuanceFailed {
              Label(
                t(
                  "Nie udało się utworzyć karty. Spróbuj ponownie.",
                  "Couldn’t create your card. Please try again.",
                  "Не удалось создать карту. Попробуйте ещё раз.",
                  "Не вдалося створити картку. Спробуйте ще раз.", "تعذّر إنشاء بطاقتك. حاول مجدداً."),
                systemImage: "exclamationmark.circle"
              )
              .font(.footnote).foregroundStyle(palette.ink)
            }
          }
        } else {
          cardSkeleton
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
    .sensoryFeedback(trigger: stampMotion) { _, _ in
      isSweeto && !rewardArrival ? .impact(weight: .light) : .success
    }
    .task(id: reduceMotion) {
      if palette.usesSweetoSeal && !reduceMotion { await SweetoStampMotionSource.prepare() }
    }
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
                "Картку додано до Wallet.", "تمت إضافة البطاقة إلى المحفظة.")
            ).post()
          }
          break
        }
        installedPass = nil
      }
      pendingWalletCheck = nil
    }
    .onChange(of: scenePhase) { _, phase in
      if phase != .active {
        stampPlayback?.settle()
        receivedStamps = 0
      }
    }
    .sheet(item: $wallet) { pass in
      WalletPresentation(controller: pass.controller) { wallet = nil }
    }
    .sheet(isPresented: $preview) { cardPreview }
    .alert(
      walletFailure == .addGoogle
        ? t(
          "Nie udało się otworzyć Portfela Google", "Couldn’t open Google Wallet",
          "Не удалось открыть Google Кошелек", "Не вдалося відкрити Google Гаманець",
          "تعذّر فتح محفظة Google")
        : t(
          "Nie udało się otworzyć Apple Wallet", "Couldn’t open Apple Wallet",
          "Не удалось открыть Apple Wallet", "Не вдалося відкрити Apple Wallet",
          "تعذّر فتح محفظة Apple"),
      isPresented: Binding(get: { walletFailure != nil }, set: { if !$0 { walletFailure = nil } })
    ) {
      Button("OK", role: .cancel) { walletFailure = nil }
    } message: {
      Text(
        t(
          "Spróbuj ponownie. Nadal możesz pokazać kod QR przy kasie.",
          "Try again. You can still show your QR code at the counter.",
          "Попробуйте ещё раз. Вы по-прежнему можете показать QR-код на кассе.",
          "Спробуйте ще раз. Ви й далі можете показати QR-код на касі.",
          "حاول مجدداً. ما زال بإمكانك عرض رمز QR عند الصندوق."))
    }
  }

  @ScaledMetric(relativeTo: .largeTitle) private var balanceSize: CGFloat = 65
  @ScaledMetric(relativeTo: .title) private var goalSize: CGFloat = 34

  private func membership(_ card: VenueLoyaltyCard?) -> some View {
    let backVisible = card != nil && showingCheckout
    let radius: CGFloat = 26
    return VStack(alignment: .leading, spacing: 16) {
      HStack(spacing: 10) {
        Text(t("Twoja karta", "Your card", "Ваша карта", "Ваша картка", "بطاقتك"))
          .font(palette.display(.largeTitle)).tracking(-1.1)
          .fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader)
        Spacer(minLength: 0)
      }
      .padding(.vertical, 4)
      PocketCardLayout {
        stampFace(card)
          .background(cardStock)
          .clipShape(.rect(cornerRadius: radius))
          .contentShape(.rect(cornerRadius: radius))
          .overlay {
            if card != nil {
              Color.clear.contentShape(.rect).onTapGesture(perform: turnCard)
                .accessibilityHidden(true)
            }
          }
          .modifier(PocketCardSide(degrees: backVisible ? 180 : 0))
          .accessibilityHidden(backVisible)
          .allowsHitTesting(!backVisible)
        if let card {
          checkoutFace(card)
            .background(cardStock)
            .clipShape(.rect(cornerRadius: radius))
            .contentShape(.rect(cornerRadius: radius))
            .onTapGesture(perform: turnCard)
            .modifier(PocketCardSide(degrees: backVisible ? 0 : -180))
            .accessibilityHidden(!backVisible)
            .allowsHitTesting(backVisible)
        }
      }
      .frame(maxWidth: .infinity)
      .shadow(color: receiptInk.opacity(0.17), radius: 8, x: 0, y: 5)
      .sensoryFeedback(.selection, trigger: backVisible)
      .task(id: card?.checkout) {
        guard card != nil, focusCheckoutOnCreate else { return }
        await Task.yield()
        guard !Task.isCancelled else { return }
        focusedHeading = backVisible ? .checkout : .stamps
        focusCheckoutOnCreate = false
      }
      if let card {
        cardEntryButton(
          title: backVisible
            ? t(
              "Pokaż pieczątki", "Show stamps", "Показать отметки", "Показати штампи",
              "اعرض الأختام")
            : t(
              "Pokaż przy kasie", "Show at checkout", "Показать на кассе", "Показати на касі",
              "اعرض الرمز عند الدفع"),
          systemImage: backVisible ? "rectangle.2.swap" : "qrcode"
        ) { turnCard() }
        .accessibilityIdentifier("sweeto-membership-turn")
        if showingSavedBalance { savedBalanceStatus }
        if receivedStamps > 0 && !showingSavedBalance {
          HStack(spacing: 8) {
            printedSeal(playback: stampPlayback, isReward: rewardArrival)
              .frame(width: 32, height: 32)
            Text(stampReceipt(receivedStamps)).font(.footnote.weight(.semibold))
          }
        }
        if card.rewardAvailable && !showingSavedBalance {
          VStack(alignment: .leading, spacing: 4) {
            if let reward = card.terms?.rewardName(language) {
              Label(reward, systemImage: "gift.fill").font(.headline)
            }
            Text(
              t(
                "Pokaż kod obsłudze, aby odebrać nagrodę.",
                "Show your code to staff to claim your reward.",
                "Покажите код сотрудникам, чтобы получить награду.",
                "Покажіть код на касі, щоб отримати винагороду.", "أرِ الموظف الرمز لاستلام مكافأتك."
              )
            )
            .font(.subheadline)
          }
        }
        if balanceConfirmed { cardDetails(card) }
        walletSection
      } else {
        if let replacedVersion {
          let stale = program?.version == replacedVersion
          Label(
            stale
              ? t(
                "Zasady się zmieniły. Odśwież kartę.", "The rules changed. Reload the card.",
                "Условия изменились. Обновите карту.", "Умови змінилися. Оновіть картку.",
                "تغيّرت الشروط. أعد تحميل البطاقة.")
              : t(
                "Zasady się zmieniły. Sprawdź je przed dołączeniem.",
                "The rules changed. Review them before joining.",
                "Условия изменились. Ознакомьтесь с ними перед регистрацией.",
                "Умови змінилися. Перегляньте їх перед приєднанням.",
                "تغيّرت الشروط. راجعها قبل الانضمام."),
            systemImage: "arrow.triangle.2.circlepath"
          )
          .font(.subheadline.weight(.semibold))
        }
        if let replacedVersion, program?.version == replacedVersion {
          cardEntryButton(
            title: t("Odśwież", "Reload", "Обновить", "Оновити", "إعادة التحميل"),
            systemImage: "arrow.clockwise"
          ) { Task { await reloadProgram() } }
          .disabled(creating)
        } else {
          joinOffer
        }
      }
    }
  }

  @ViewBuilder private var joinOffer: some View {
    VenueCardInstructions(palette: palette, rules: program)
    DisclosureGroup {
      Text(
        t(
          "Pokaż kod z Portfela lub z przeglądarki, w której powstała karta. Pieczątki z różnych kart nie łączą się.",
          "Show the code in Wallet or in the browser you used to join. Separate cards have separate balances.",
          "Покажите код из Wallet или из браузера, где создали карту. Отметки разных карт не суммируются.",
          "Покажіть код у Wallet або в браузері, де ви створили картку. Штампи різних карток не додаються.",
          "اعرض الرمز من المحفظة أو المتصفح الذي استخدمته عند الانضمام. لكل بطاقة رصيد مستقل."
        )
      )
      .font(.subheadline)
      .fixedSize(horizontal: false, vertical: true)
      .padding(.bottom, 8)
    } label: {
      Label(
        t(
          "Masz już kartę?", "Already have a card?", "Уже есть карта?", "Уже маєте картку?",
          "لديك بطاقة بالفعل؟"), systemImage: "wallet.pass"
      )
      .font(.subheadline.weight(.semibold))
      .frame(minHeight: 44)
    }
    .tint(palette.ink)
    cardEntryButton(
      title: creating
        ? t(
          "Tworzenie karty…", "Creating your card…", "Создаём карту…", "Створюємо картку…",
          "جارٍ إنشاء بطاقتك…")
        : t(
          "Utwórz kartę", "Create my card", "Создать карту", "Створити картку", "أنشئ بطاقتي"),
      systemImage: "arrow.forward"
    ) { Task { await createCard() } }
    .disabled(creating)
  }

  private func turnCard() {
    withAnimation(reduceMotion ? nil : .timingCurve(0.32, 0.02, 0.18, 1, duration: 0.55)) {
      showingCheckout.toggle()
    }
    focusedHeading = showingCheckout ? .checkout : .stamps
  }

  private var cardStock: some View {
    LinearGradient(
      colors: [receiptInk, palette.forest, Papu.green], startPoint: .bottomLeading,
      endPoint: .topTrailing
    )
    .overlay { GuestPaperGrain(ink: cream).opacity(0.36) }
  }

  private func stampFace(_ card: VenueLoyaltyCard?) -> some View {
    let fruitWidth: CGFloat = typeSize.isAccessibilitySize ? 72 : (typeSize >= .xxLarge ? 100 : 116)
    let balance = card?.stamps ?? 0
    let goal = card?.goal ?? program?.stampsRequired ?? 0
    let summary =
      if let card {
        showingSavedBalance
          ? t(
            "Zapisane pieczątki", "Last saved stamps", "Сохранённые отметки", "Збережені штампи",
            "آخر رصيد محفوظ")
          : card.rewardAvailable
            ? t(
              "Nagroda do odbioru", "Reward ready to claim", "Награда готова", "Винагорода готова",
              "مكافأتك جاهزة للاستلام")
            : t(
              "\(remainingStamps(card)) do nagrody", "\(remainingStamps(card)) to your reward",
              "\(remainingStamps(card)) до награды", "До винагороди ще \(remainingStamps(card))",
              "بقي \(remainingStamps(card)) للمكافأة")
      } else {
        t(
          "Zbierz komplet pieczątek", "Collect your stamps", "Соберите все отметки",
          "Зберіть усі штампи", "اجمع أختامك")
      }
    return VStack(spacing: 0) {
      HStack(spacing: 4) {
        VStack(alignment: .leading, spacing: 6) {
          VenueIdentityMark(name: venueName, isSweeto: isSweeto, logo: logo, ink: cream, width: 111)
          Spacer(minLength: 9)
          if goal > 0 {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
              Text(String(balance)).font(
                .system(size: balanceSize, weight: .black, design: .rounded)
              )
              .tracking(-2)
              Text("/ " + String(goal)).font(
                .system(size: goalSize, weight: .black, design: .rounded)
              )
              .foregroundStyle(palette.primary)
            }
            .environment(\.layoutDirection, .leftToRight)
            .lineLimit(1).minimumScaleFactor(0.64)
            .contentTransition(reduceMotion ? .identity : .numericText())
            .animation(reduceMotion ? nil : .easeOut(duration: 0.20), value: balance)
          }
          Text(summary)
            .font(.system(.subheadline, design: .rounded, weight: .semibold))
            .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        PapayaMark()
          .frame(width: fruitWidth, height: fruitWidth * 1.1)
          .rotationEffect(.degrees(-9))
          .shadow(color: .black.opacity(0.2), radius: 6, y: 7)
          .overlay(alignment: .topLeading) {
            Image(systemName: "sparkle").font(.system(size: fruitWidth * 0.19, weight: .bold))
              .offset(x: 8, y: 7)
          }
          .overlay(alignment: .bottomTrailing) {
            Image(systemName: "sparkle").font(.system(size: fruitWidth * 0.15, weight: .bold))
              .offset(x: -3, y: -8)
          }
          .accessibilityHidden(true)
      }
      .padding(.horizontal, 22).padding(.vertical, 18)
      .foregroundStyle(cream)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
      if goal > 0 {
        stampRow(count: balance, goal: goal)
          .accessibilityHidden(true)
          .padding(.horizontal, 17).padding(.vertical, 19)
          .background(
            rewardBand(
              available: card?.rewardAvailable == true && balanceConfirmed)
          )
          .overlay(alignment: .top) {
            GuestPerforation(
              color: palette.forest.opacity(0.4)
            )

          }
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(t("Pieczątki", "Stamps", "Отметки", "Штампи", "الأختام"))
    .accessibilityValue(
      goal > 0
        ? t(
          "\(balance) z \(goal)", "\(balance) of \(goal)", "\(balance) из \(goal)",
          "\(balance) із \(goal)", "\(balance) من \(goal)") + ". " + summary
        : summary
    )
    .accessibilityFocused($focusedHeading, equals: .stamps)
  }

  @ViewBuilder private func cardDetails(_ card: VenueLoyaltyCard) -> some View {
    let rewards = card.rewardsAvailable ?? (card.rewardAvailable ? 1 : 0)
    if card.visits != nil || rewards > 0 || card.terms != nil || card.nextStampExpiry != nil {
      VStack(alignment: .leading, spacing: 12) {
        if let visits = card.visits {
          detailRow(
            "storefront", t("Wizyty", "Visits", "Визиты", "Візити", "الزيارات"), String(visits))
        }
        detailRow(
          "gift",
          t(
            "Nagrody do odbioru", "Rewards ready", "Доступно наград", "Доступні винагороди",
            "مكافآت جاهزة"),
          String(rewards))
        if let date = card.nextStampExpiry {
          detailRow(
            "calendar",
            t(
              "Najbliższy termin ważności pieczątek", "Next stamp expiry",
              "Ближайшее сгорание отметок", "Найближче закінчення дії штампів",
              "أقرب انتهاء لصلاحية الأختام"),
            date.formatted(
              .dateTime.day().month(.abbreviated).year().locale(
                Locale(identifier: language.rawValue))))
        }
        if let terms = card.terms {
          Divider()
          DisclosureGroup {
            VenueCardInstructions(palette: palette, rules: terms)
          } label: {
            Text(
              t(
                "Zasady i nagroda", "Rules and reward", "Условия и награда",
                "Умови та винагорода", "الشروط والمكافأة")
            )
            .font(.subheadline.weight(.semibold)).frame(minHeight: 44)
          }
          .tint(palette.ink)
        }
      }
      .padding(18)
      .background(palette.surface, in: .rect(cornerRadius: 22))
      .overlay { RoundedRectangle(cornerRadius: 22).strokeBorder(palette.line) }
    }
  }

  private func detailRow(_ symbol: String, _ label: String, _ value: String) -> some View {
    let layout =
      typeSize.isAccessibilitySize
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: 3))
      : AnyLayout(HStackLayout(spacing: 12))
    return layout {
      Label(label, systemImage: symbol)
        .font(.subheadline.weight(.medium))
        .frame(maxWidth: .infinity, alignment: .leading)
      Text(value).font(palette.display(.headline)).monospacedDigit()
        .multilineTextAlignment(typeSize.isAccessibilitySize ? .leading : .trailing)
        .layoutPriority(1)
    }
    .fixedSize(horizontal: false, vertical: true)
    .accessibilityElement(children: .combine)
  }

  private func checkoutFace(_ card: VenueLoyaltyCard) -> some View {
    let arrangement =
      typeSize >= .xxLarge
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: 14))
      : AnyLayout(HStackLayout(alignment: .center, spacing: 14))
    return arrangement {
      VStack(alignment: .leading, spacing: 8) {
        VenueIdentityMark(name: venueName, isSweeto: isSweeto, logo: logo, ink: cream, width: 98)
        Text(t("Kod przy kasie", "Checkout code", "Код на кассе", "Код для каси", "رمز الدفع"))
          .font(palette.display(.title2))
          .fixedSize(horizontal: false, vertical: true)
          .accessibilityAddTraits(.isHeader)
          .accessibilityFocused($focusedHeading, equals: .checkout)
        Text(card.code).font(.system(.footnote, design: .monospaced, weight: .semibold))
          .textSelection(.enabled)
          .accessibilityLabel(
            t(
              "Numer karty \(card.code)", "Card number \(card.code)", "Номер карты \(card.code)",
              "Номер картки \(card.code)", "رقم البطاقة \(card.code)"))
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      GuestCheckoutCode(
        value: card.checkout,
        unavailable: t(
          "Użyj numeru karty", "Use the card number", "Используйте номер карты",
          "Скористайтеся номером картки", "استخدم رقم البطاقة"), side: 172
      )
      .accessibilityLabel(
        t("Kod QR karty", "Card QR code", "QR-код карты", "QR-код картки", "رمز QR للبطاقة")
      )
      .frame(maxWidth: typeSize >= .xxLarge ? .infinity : 172)

    }
    .foregroundStyle(cream)
    .padding(15)
    .frame(maxHeight: .infinity, alignment: .center)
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
    if language == .ar {
      if n == 1 { return "ختم واحد" }
      if n == 2 { return "ختمان" }
      return "\(n) " + ((3...10).contains(n % 100) ? "أختام" : "ختمًا")
    }
    return "\(n) " + t(pl, n == 1 ? "stamp" : "stamps", ru, uk, "ختم")
  }

  private var savedBalanceStatus: some View {
    VStack(alignment: .leading, spacing: 6) {
      Label {
        Text(
          t(
            "Możesz pokazać zapisany kod przy kasie. Liczba pieczątek może się różnić.",
            "You can show your saved code at the counter. Your stamp count may have changed.",
            "Покажите сохранённый код на кассе. Количество отметок могло измениться.",
            "Покажіть збережений код на касі. Кількість штампів могла змінитися.",
            "يمكنك عرض الرمز المحفوظ عند الصندوق. قد يكون رصيد أختامك قد تغيّر.")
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
              "Перевірити кількість штампів", "تحقّق من رصيد الأختام"),
            systemImage: "arrow.clockwise"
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
    .background(palette.surface, in: .rect(cornerRadius: 18))
  }

  private func rewardBand(available: Bool) -> some View {
    let animation: Animation? =
      isSweeto && rewardArrival && available && !reduceMotion
        && scenePhase == .active
      ? .timingCurve(0.22, 0.68, 0.26, 1, duration: 0.40).delay(0.24)
      : nil
    return ZStack {
      stampStock
      ZStack {
        isSweeto ? palette.primary.opacity(0.24) : palette.peach
        if isSweeto {
          GuestPaperGrain(ink: receiptInk).opacity(0.42)
          VStack {
            Spacer(minLength: 0)
            GuestPerforation(color: receiptInk.opacity(0.31))
              .padding(.horizontal, 14).padding(.bottom, 2)
          }
        }
      }
      .mask(GuestRewardPaper(progress: available ? 1 : 0).fill(.white))
      .animation(animation, value: available)
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }

  @ViewBuilder private func printedSeal(
    playback: SweetoStampPlayback? = nil, isReward: Bool = false
  ) -> some View {
    let fallback = GuestPrintedSeal(
      palette: palette, fill: isSweeto ? palette.primary : palette.peach, ink: palette.ink)
    if palette.usesSweetoSeal {
      SweetoStampImprint(playback: playback, guideInk: receiptInk, isReward: isReward) {
        fallback.rotationEffect(.degrees(-11))
      }
    } else {
      fallback
    }
  }

  @ViewBuilder private func stampRow(count: Int, goal: Int)
    -> some View
  {
    let visible = max(1, min(goal, 12))
    let rows = Int(ceil(Double(visible) / (typeSize.isAccessibilitySize ? 3 : 6)))
    let columns = Array(
      repeating: GridItem(.flexible(), spacing: 6),
      count: (visible + rows - 1) / rows)
    if goal > 12 {
      ProgressView(value: Double(min(max(count, 0), goal)), total: Double(goal))
        .tint(receiptInk)
        .padding(.vertical, 8)
    } else {
      LazyVGrid(columns: columns, alignment: .center, spacing: 8) {
        ForEach(0..<visible, id: \.self) { index in
          let stamped = index < count
          let isReward = index == goal - 1
          ZStack {
            if stamped {
              printedSeal(
                playback: receivedStamps > 0 && index == count - 1 ? stampPlayback : nil,
                isReward: isReward)
            } else if isReward {
              Circle().fill(palette.primary)
              Image(systemName: "gift.fill").font(.system(size: 18, weight: .semibold))
                .foregroundStyle(
                  receiptInk)
            } else {
              Circle().fill(palette.surface)
              Circle().strokeBorder(
                receiptInk.opacity(0.5), style: StrokeStyle(lineWidth: 1.3, dash: [3, 3]))
              Text(String(index + 1)).font(.system(size: 14, weight: .bold, design: .rounded))
                .foregroundStyle(receiptInk)
            }
          }
          .frame(maxWidth: 46)
          .aspectRatio(1, contentMode: .fit)
          .accessibilityHidden(true)
        }
      }
      .animation(reduceMotion ? nil : .easeOut(duration: 0.22), value: count)
    }
  }

  @ViewBuilder private var walletSection: some View {
    if walletChecked, walletMembership == card?.checkout,
      walletLookup != nil || installedPass != nil
    {
      VStack(spacing: 11) {
        if walletLookupFailed, walletLookup != nil {
          cardEntryButton(
            title: t(
              "Sprawdź Wallet ponownie", "Retry Wallet setup", "Проверить Wallet ещё раз",
              "Ще раз перевірити Wallet", "أعد محاولة إعداد المحفظة"),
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
                      "Оновити картку у Wallet", "حدّث البطاقة في المحفظة"),
                    systemImage: "arrow.clockwise"
                  ) {
                    walletRequest = .refreshApple
                  }
                }
                if googleWalletAvailable {
                  Button(
                    t(
                      "Dodaj do Portfela Google", "Add to Google Wallet",
                      "Добавить в Google Кошелек", "Додати в Google Гаманець",
                      "أضف إلى محفظة Google"),
                    systemImage: "wallet.pass"
                  ) {
                    walletRequest = .addGoogle
                  }
                }
              } label: {
                Image(systemName: "ellipsis.circle").font(.title3).frame(width: 44, height: 44)
              }
              .accessibilityLabel(
                t(
                  "Opcje portfela", "Wallet options", "Параметры кошелька", "Налаштування гаманця",
                  "خيارات المحفظة")
              )
              .disabled(walletRequest != nil)
            }
          }
        } else if walletLookup != nil && googleWalletAvailable {
          googleWalletAction
        } else if showPreview {
          cardEntryButton(
            title: t(
              "Podgląd karty", "Preview card", "Предпросмотр карты", "Попередній перегляд картки",
              "معاينة البطاقة"),
            systemImage: "wallet.pass"
          ) { preview = true }
        }
        if walletRequest != nil {
          ProgressView().accessibilityLabel(
            t(
              "Przygotowujemy kartę…", "Preparing your pass…", "Подготавливаем карту…",
              "Готуємо картку…", "جارٍ تجهيز بطاقتك…"))
        }
      }
      .padding(.horizontal, 19).padding(.vertical, 6)
      .frame(maxWidth: .infinity)
    }
  }

  private var canAddApplePass: Bool {
    walletAvailable && PKAddPassesViewController.canAddPasses()
  }

  private var canRefreshPass: Bool {
    !isSweeto && installedPass != nil && canAddApplePass && !walletUpdates
  }

  @ViewBuilder private var appleWalletAction: some View {
    if let installedPass {
      if let url = installedPass.passURL {
        Button {
          if isSweeto && walletLookup != nil { walletRequest = .addApple } else { openURL(url) }
        } label: {
          HStack(spacing: 9) {
            Image("AppleWalletIcon").resizable().frame(width: 26, height: 26)
              .clipShape(.rect(cornerRadius: 6)).accessibilityHidden(true)
            Text(
              t(
                "Otwórz w Apple Wallet", "Open in Apple Wallet", "Открыть в Apple Wallet",
                "Відкрити в Apple Wallet", "افتح في محفظة Apple"))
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
            "Картка в Apple Wallet", "البطاقة في محفظة Apple"), systemImage: "checkmark.circle.fill"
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
          "GoogleWalletBadgePL", "GoogleWalletBadgeEN", "GoogleWalletBadgeRU",
          "GoogleWalletBadgeUK", "GoogleWalletBadgeAR")
      )
      .resizable().scaledToFit()
      .frame(height: 55)
      .accessibilityHidden(true)
    }
    .buttonStyle(.plain)
    .accessibilityLabel(
      t(
        "Dodaj do Portfela Google", "Add to Google Wallet", "Добавить в Google Кошелек",
        "Додати в Google Гаманець", "أضف إلى محفظة Google")
    )
    .accessibilityHint(
      t(
        "Otwiera stronę Portfela Google.", "Opens the Google Wallet website.",
        "Открывает сайт Google Кошелек.", "Відкриває сайт Google Гаманця.",
        "يفتح موقع محفظة Google.")
    )
    .disabled(walletLookup == nil || walletRequest != nil)
  }

  private var cardPreview: some View {
    NavigationStack {
      ScrollView {
        if let card {
          VStack(alignment: .leading, spacing: 16) {
            Text(
              t(
                "Podgląd karty", "Card preview", "Предпросмотр карты", "Попередній перегляд картки",
                "معاينة البطاقة")
            )
            .font(palette.display(.title))
            .foregroundStyle(receiptInk)
            .accessibilityAddTraits(.isHeader)
            VStack(spacing: 0) {
              stampFace(card)
              checkoutFace(card)
            }
            .background(cardStock)
            .clipShape(.rect(cornerRadius: 26))
            Text(
              t(
                "To podgląd karty. Przy kasie pokaż ten kod QR.",
                "This is a pass preview. You can show this QR code at the counter.",
                "Это предварительный просмотр. Покажите этот QR-код на кассе.",
                "Це попередній перегляд. Покажіть цей QR-код на касі.",
                "هذه معاينة للبطاقة. يمكنك عرض رمز QR هذا عند الصندوق.")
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
      .toolbar { Button(t("Gotowe", "Done", "Готово", "Готово", "تم")) { preview = false } }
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
        let priorRewards = card?.rewardsAvailable ?? (card?.rewardAvailable == true ? 1 : 0)
        rewardArrival = found.rewardAvailable && (found.rewardsAvailable ?? 1) > priorRewards
        // A Counter link should show the QR even if a stamp arrived while the app was closed.
        if ready && balanceConfirmed { showingCheckout = false }
        confirmStampMotion()
        let reward = t(
          "Nagroda do odbioru.", "Your reward is ready.", "Награда готова.", "Винагорода готова.",
          "مكافأتك جاهزة.")
        AccessibilityNotification.Announcement(
          stampReceipt(count) + (rewardArrival ? " " + reward : "")
        ).post()
      } else if card != found {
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
      guard let created = try await api.card(create: true, version: program?.version) else {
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
    } catch VenueGuestAPI.CardFailure.offerChanged {
      replacedVersion = program?.version
      await reloadProgram()
    } catch { issuanceFailed = true }
  }

  @MainActor private func confirmStampMotion() {
    stampPlayback =
      palette.usesSweetoSeal && !reduceMotion && scenePhase == .active
      ? SweetoStampPlayback(celebratesReward: rewardArrival) : nil
    stampMotion += 1
  }

  private func stampReceipt(_ count: Int) -> String {
    if count == 1 {
      return t(
        "Pieczątka dodana.", "Stamp collected.", "Отметка получена.", "Ви отримали штамп.",
        "حصلت على ختم.")
    }
    return t(
      "Nowe pieczątki: \(count).", "\(count) stamps collected.", "Новых отметок: \(count).",
      "Нових штампів: \(count).", "عدد الأختام الجديدة \(count)")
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
        var openInstalledPass = !isSweeto
        #if !PAPUPAY_APP_CLIP
          if request == .addApple && isSweeto {
            let library = PKPassLibrary()
            let saved = library.pass(
              withPassTypeIdentifier: pass.passTypeIdentifier, serialNumber: pass.serialNumber)
            let matches =
              saved?.userInfo?["artworkRevision"] as? Int == pass.userInfo?["artworkRevision"]
              as? Int
              && saved?.userInfo?["stamps"] as? Int == membership.stamps
            openInstalledPass = matches || library.replacePass(with: pass)
          }
        #endif
        if request == .addApple, openInstalledPass, let url = pass.passURL {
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
        if let stamp = palette.stamp {
          stamp.resizable().scaledToFit().foregroundStyle(ink)
            .frame(width: side * 0.53, height: side * 0.53)
        } else {
          GuestPapayaMark(palette: palette)
            .frame(width: side * 0.57, height: side * 0.64)
            .rotationEffect(.degrees(11))
        }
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

/// Keeps the printed card proportions at typical sizes and grows for larger type.
private struct PocketCardLayout: Layout {
  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width = proposal.width ?? 340
    let heights = subviews.map { $0.sizeThatFits(.init(width: width, height: nil)).height }
    return CGSize(width: width, height: max(width / 1.586, heights.max() ?? 0))
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    for face in subviews {
      face.place(at: bounds.origin, anchor: .topLeading, proposal: ProposedViewSize(bounds.size))
    }
  }
}

private struct PocketCardSide: ViewModifier, Animatable {
  var degrees: Double
  var animatableData: Double {
    get { degrees }
    set { degrees = newValue }
  }

  func body(content: Content) -> some View {
    let tilt = abs(sin(degrees * .pi / 180))
    content
      .compositingGroup()
      .overlay {
        RoundedRectangle(cornerRadius: 20)
          .fill(.black.opacity(0.13 * tilt)).allowsHitTesting(false)
      }
      .rotation3DEffect(.degrees(degrees), axis: (x: 0, y: 1, z: 0), perspective: 0.45)
      .scaleEffect(1 - 0.055 * tilt)
      .offset(y: -7 * tilt)
      .opacity(abs(degrees) < 90 ? 1 : 0)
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
    case .wpa, .wep:
      guard let password = details.password else { throw VenueWiFiJoinError.unavailable }
      config = NEHotspotConfiguration(
        ssid: details.ssid, passphrase: password, isWEP: details.security == .wep)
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
  var preview = false
  var busy = false
  let connect: () -> Void
  @Environment(\.dynamicTypeSize) private var typeSize
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var revealed = false
  @State private var copied = false
  @State private var copyCount = 0

  private func t(_ pl: String, _ en: String, _ ru: String, _ uk: String, _ ar: String) -> String {
    language.text(pl, en, ru, uk, ar)
  }

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        VStack(alignment: .leading, spacing: 0) {
          if preview {
            networkTicket(
              VenueGuestWiFi(
                ssid: "PapuPay Demo", security: .wpa, hidden: false, password: "papaya-demo"))
          } else if let details {
            networkTicket(details)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(palette.surface)
        .clipShape(.rect(cornerRadius: 26))
        .overlay { RoundedRectangle(cornerRadius: 26).strokeBorder(palette.line) }
        if failed && !preview {
          Label(
            t(
              "Wybierz tę sieć w ustawieniach Wi-Fi.", "Choose this network in Wi-Fi settings.",
              "Выберите эту сеть в настройках Wi-Fi.", "Виберіть цю мережу в параметрах Wi-Fi.",
              "اختر هذه الشبكة في إعدادات الواي فاي."), systemImage: "info.circle"
          )
          .font(.subheadline).foregroundStyle(palette.muted)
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

  private func networkTicket(_ details: VenueGuestWiFi) -> some View {
    VStack(spacing: 0) {
      VStack(spacing: 8) {
        Image(systemName: "wifi")
          .font(.system(size: 32, weight: .bold))
          .symbolEffect(
            .variableColor.iterative, options: .repeating, isActive: busy && !reduceMotion
          )
          .foregroundStyle(palette.onAccent)
          .frame(width: 72, height: 72)
          .background(palette.primary, in: .circle)
          .background {
            ForEach(1...3, id: \.self) { ring in
              Circle().stroke(palette.frosting.opacity(0.18 / Double(ring)), lineWidth: 1.5)
                .frame(width: 72 + 34 * CGFloat(ring), height: 72 + 34 * CGFloat(ring))
            }
          }
          .padding(.bottom, 24)
          .accessibilityHidden(true)
        Text(
          t("Wi-Fi dla gości", "Guest Wi-Fi", "Гостевой Wi-Fi", "Гостьовий Wi-Fi", "واي فاي للضيوف")
        )
        .font(.subheadline.weight(.semibold)).opacity(0.82)
        Text(details.ssid)
          .font(palette.display(.title)).textSelection(.enabled).accessibilityAddTraits(.isHeader)
          .fixedSize(horizontal: false, vertical: true)
        if details.security == .nopass {
          Text(
            t(
              "Sieć bez hasła", "No password required", "Пароль не нужен", "Пароль не потрібен",
              "لا تتطلب كلمة مرور")
          )
          .font(.footnote)
        }
        if preview {
          Label(
            t(
              "Podgląd Wi-Fi", "Wi-Fi preview", "Предпросмотр Wi-Fi", "Попередній перегляд Wi-Fi",
              "معاينة الواي فاي"),
            systemImage: "info.circle"
          )
          .font(.footnote.bold()).padding(.horizontal, 16).padding(.vertical, 10)
          .background(palette.frosting.opacity(0.13), in: .capsule).padding(.top, 10)
        } else {
          VenueNativeButton(
            title: busy
              ? t("Łączenie…", "Connecting…", "Подключение…", "Підключаємося…", "جارٍ الاتصال…")
              : t(
                "Połącz z Wi-Fi", "Connect to Wi-Fi", "Подключиться к Wi-Fi",
                "Підключитися до Wi-Fi", "اتصل بالواي فاي"),
            systemImage: busy ? "wifi" : "arrow.forward", palette: palette, action: connect
          )
          .disabled(busy).padding(.top, 14)
        }
      }
      .multilineTextAlignment(.center)
      .padding(.horizontal, 20).padding(.top, 40).padding(.bottom, 22)
      .frame(maxWidth: .infinity).foregroundStyle(palette.frosting)
      .background(palette.forest)
      if let password = details.password, details.security != .nopass {
        passwordSection(password)
          .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
  }

  private func passwordSection(_ password: String) -> some View {
    VStack(alignment: .leading, spacing: 7) {
      Text(t("Hasło", "Password", "Пароль", "Пароль", "كلمة المرور"))
        .font(.system(.caption, design: .monospaced, weight: .semibold))
        .textCase(.uppercase).foregroundStyle(palette.muted)
      Text(revealed ? password : "••••••••••••")
        .font(.body.monospaced().weight(.semibold)).textSelection(.enabled)
        .fixedSize(horizontal: false, vertical: true)
        .accessibilityLabel(
          revealed
            ? password
            : t(
              "Hasło ukryte", "Password hidden", "Пароль скрыт", "Пароль приховано",
              "كلمة المرور مخفية"))
      ViewThatFits(in: .horizontal) {
        HStack(spacing: 10) { passwordActions(password) }
        VStack(alignment: .leading, spacing: 8) { passwordActions(password) }
      }
      .font(.caption.weight(.semibold))
      .buttonStyle(.bordered)
      .buttonBorderShape(.capsule)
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
          ? t("Ukryj", "Hide", "Скрыть", "Сховати", "إخفاء")
          : t("Pokaż", "Show", "Показать", "Показати", "إظهار"),
        systemImage: revealed ? "eye.slash" : "eye"
      )
      .frame(minWidth: 65, minHeight: 34)
    }
    .accessibilityLabel(
      revealed
        ? t("Ukryj hasło", "Hide password", "Скрыть пароль", "Сховати пароль", "إخفاء كلمة المرور")
        : t(
          "Pokaż hasło", "Show password", "Показать пароль", "Показати пароль", "إظهار كلمة المرور")
    )
    Button {
      UIPasteboard.general.setItems(
        [["public.utf8-plain-text": password]],
        options: [
          .localOnly: true, .expirationDate: Date().addingTimeInterval(60),
        ])
      copied = true
      copyCount += 1
      AccessibilityNotification.Announcement(
        t(
          "Hasło skopiowane.", "Password copied.", "Пароль скопирован.", "Пароль скопійовано.",
          "تم نسخ كلمة المرور.")
      ).post()
    } label: {
      Label(
        copied
          ? t("Skopiowano", "Copied", "Скопировано", "Скопійовано", "تم النسخ")
          : t("Kopiuj", "Copy", "Копировать", "Копіювати", "نسخ"),
        systemImage: copied ? "checkmark" : "doc.on.doc"
      )
      .frame(minWidth: 65, minHeight: 34)
      .contentTransition(reduceMotion ? .identity : .symbolEffect(.replace))
      .animation(reduceMotion ? nil : .easeInOut(duration: 0.18), value: copied)
    }
    .accessibilityLabel(
      t(
        "Kopiuj hasło", "Copy password", "Скопировать пароль", "Скопіювати пароль",
        "نسخ كلمة المرور")
    )
    .accessibilityValue(
      copied ? t("Skopiowano", "Copied", "Скопировано", "Скопійовано", "تم النسخ") : "")
  }
}

struct VenueFeedbackView: View {
  let api: VenueGuestAPI
  let palette: VenueGuestPalette
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.dismiss) private var dismiss
  @FocusState private var editing: Bool
  @State private var message = ""
  @State private var sending = false
  @State private var sent = false
  @State private var failed = false
  private var trimmed: String { message.trimmingCharacters(in: .whitespacesAndNewlines) }
  private func t(_ pl: String, _ en: String, _ ru: String, _ uk: String, _ ar: String) -> String {
    palette.language.text(pl, en, ru, uk, ar)
  }
  @AccessibilityFocusState private var receiptFocused: Bool

  var body: some View {
    ScrollViewReader { reader in
      ScrollView {
        VStack(spacing: 24) {
          SuggestionBoxArt(sent: sent)
            .id(sent)
            .transition(.identity)
            .frame(maxWidth: editing ? 148 : 300)
            .animation(reduceMotion ? nil : .easeInOut(duration: 0.24), value: editing)
            .frame(maxWidth: .infinity)
            .id("suggestion-box")
          VStack(spacing: 10) {
            Text(
              sent
                ? t("Dziękujemy!", "Thank you!", "Спасибо!", "Дякуємо!", "شكراً لك!")
                : t("Masz pomysł?", "Any ideas?", "Есть идея?", "Маєте ідею?", "لديك اقتراح؟")
            )
            .font(palette.display(.largeTitle))
            .accessibilityAddTraits(.isHeader)
            .accessibilityFocused($receiptFocused)
            Text(
              sent
                ? t(
                  "Twoja wiadomość trafiła do zespołu.", "The team received your message.",
                  "Команда получила ваше сообщение.", "Команда отримала ваше повідомлення.",
                  "وصلت رسالتك إلى الفريق.")
                : t(
                  "Co możemy poprawić? Wiadomość zobaczy tylko zespół lokalu.",
                  "What could we improve? Only the venue team will see your note.",
                  "Что можно улучшить? Сообщение увидит только команда заведения.",
                  "Що ми можемо покращити? Повідомлення побачить лише команда закладу.",
                  "كيف يمكننا التحسين؟ فريق المكان وحده سيطّلع على رسالتك.")
            )
            .foregroundStyle(palette.muted)
            .lineSpacing(3)
            .fixedSize(horizontal: false, vertical: true)
          }
          .multilineTextAlignment(.center)
          .padding(.horizontal, 8)
          .contentTransition(reduceMotion ? .identity : .opacity)
          if sent {
            VenueNativeButton(
              title: t("Gotowe", "Done", "Готово", "Готово", "تم"), systemImage: "checkmark",
              palette: palette
            ) { dismiss() }
            .padding(.top, 12)
            .transition(.opacity.combined(with: .offset(y: 12)))
          } else {
            note
            if failed {
              Text(
                t(
                  "Nie udało się wysłać. Spróbuj ponownie.", "Couldn’t send. Please try again.",
                  "Не удалось отправить. Повторите попытку.",
                  "Не вдалося надіслати. Спробуйте ще раз.", "تعذّر الإرسال. حاول مجدداً.")
              )
              .foregroundStyle(.red)
            }
            VenueNativeButton(
              title: sending
                ? t("Wysyłanie…", "Sending…", "Отправка…", "Надсилання…", "جارٍ الإرسال…")
                : t("Wyślij sugestię", "Send feedback", "Отправить", "Надіслати", "أرسل اقتراحك"),
              systemImage: sending ? "ellipsis" : "paperplane.fill", palette: palette
            ) { Task { await send() } }
            .disabled(sending || trimmed.isEmpty || message.utf16.count > 1000)
          }
        }
        .padding(.horizontal, 24)
        .padding(.top, sent ? 72 : 24)
        .padding(.bottom, 32)
        .frame(maxWidth: 520)
        .frame(maxWidth: .infinity)
      }
      .scrollDismissesKeyboard(.interactively)
      .onChange(of: sent) { _, delivered in
        if delivered {
          reader.scrollTo("suggestion-box", anchor: .top)
          receiptFocused = true
        }
      }
    }
    .foregroundStyle(palette.ink)
    .background(palette.paper.ignoresSafeArea())
    .sensoryFeedback(.success, trigger: sent)
  }

  private var note: some View {
    VStack(alignment: .trailing, spacing: 12) {
      TextField(
        t(
          "Twoja sugestia", "Your suggestion", "Ваше предложение", "Ваша пропозиція", "اكتب اقتراحك"
        ),
        text: $message, axis: .vertical
      )
      .focused($editing)
      .lineLimit(4...8)
      .disabled(sending)
      Text(String(message.utf16.count) + " / 1000")
        .font(.caption.monospacedDigit())
        .foregroundStyle(message.utf16.count > 1000 ? Color.red : palette.muted)
    }
    .padding(20)
    .background(palette.surface, in: .rect(cornerRadius: 22))
    .overlay {
      RoundedRectangle(cornerRadius: 22).strokeBorder(
        editing ? palette.primary : palette.line, lineWidth: editing ? 2 : 1)
    }
    .contentShape(.rect)
    .onTapGesture { if !sending { editing = true } }
  }

  @MainActor private func send() async {
    guard !sending, !sent, !trimmed.isEmpty, message.utf16.count <= 1000 else { return }
    editing = false
    failed = false
    sending = true
    do {
      try await api.sendFeedback(trimmed)
      withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.36)) {
        sending = false
        sent = true
        message = ""
      }
    } catch {
      sending = false
      failed = true
    }
  }
}
