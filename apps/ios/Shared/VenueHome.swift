import SwiftUI

enum HomeStampState { case loading, ready, unavailable }

/// Keep the structure visible during a network read without exposing fake controls.
struct VenueSkeleton: ViewModifier {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  var label: String? = nil

  func body(content: Content) -> some View {
    Group {
      if reduceMotion {
        content
      } else {
        content.phaseAnimator([false, true]) { view, dimmed in
          view.opacity(dimmed ? 0.68 : 1)
        } animation: { _ in
          .easeInOut(duration: 1.15)
        }
      }
    }
    .allowsHitTesting(false)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(label ?? "")
    .accessibilityHidden(label == nil)
  }
}

/// One venue experience for the installed app and its App Clip.
struct VenueHome<Header: View, Cover: View, Footer: View>: View {
  let palette: VenueGuestPalette
  let loading: Bool
  let hasPhoto: Bool
  let hasMenu: Bool
  let stamps: VenueLoyaltyCard?
  let stampState: HomeStampState
  let goal: Int?
  let programUnavailable: Bool
  let caption: String
  let hasLoyalty: Bool
  let hasWifi: Bool
  let portal: URL?
  let hasFeedback: Bool
  let ticketPull: CGFloat
  let pull: (CGFloat) -> Void
  let release: (Bool) -> Void
  let openCard: () -> Void
  let openReview: (() -> Void)?
  let transition: Namespace.ID
  @ViewBuilder let header: () -> Header
  @ViewBuilder let cover: () -> Cover
  @ViewBuilder let footer: () -> Footer
  @Environment(\.dynamicTypeSize) private var typeSize
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  @State private var contentHeight: CGFloat = 0

  private var threeServices: Bool { hasWifi && hasFeedback && openReview != nil }
  private var compactTiles: Bool { threeServices && !typeSize.isAccessibilitySize }
  private var actionFont: Font {
    palette.display(typeSize > .large && !typeSize.isAccessibilitySize ? .headline : .title2)
  }

  private func t(_ pl: String, _ en: String, _ ru: String, _ uk: String, _ ar: String) -> String {
    palette.language.text(pl, en, ru, uk, ar)
  }

  var body: some View {
    GeometryReader { viewport in
      let inset = viewport.safeAreaInsets.top
      let height = viewport.size.height + inset
      // Measure the actual actions and footer, including translations and Dynamic Type.
      // Let the photograph give up space before pushing controls below the safe area.
      let menuGap: CGFloat = 6
      let heroHeight = min(
        viewport.size.width + inset, height * 0.44,
        max(inset + 202, height - contentHeight - menuGap))
      ScrollView {
        VStack(spacing: 0) {
          ZStack(alignment: .top) {
            Group {
              cover()
            }
            .frame(height: heroHeight)
            .clipShape(VenueWave())
            .accessibilityHidden(true)
            header()
              .padding(.horizontal, 22)
              .padding(.top, inset)
              .frame(maxWidth: 560)
          }
          .overlay {
            if hasPhoto && hasMenu {
              NavigationLink(value: VenueGuestScreen.menu) {
                Color.clear.contentShape(.rect)
              }
              .buttonStyle(.plain)
              .accessibilityHidden(true)
              .padding(.top, inset + 60)
              .padding(.bottom, 50)
            }
          }
          VStack(spacing: 10) {
            VStack(spacing: 14) {
              if loading {
                actionSkeleton
              } else {
                if hasMenu { menuButton }
                if hasLoyalty && (stamps != nil || !programUnavailable) { loyaltyButton }
                if hasWifi || hasFeedback || openReview != nil { services }
              }
            }
            .buttonStyle(GuestActionPress(prominent: true, cornerRadius: 24))
            .padding(.horizontal, 19)
            footer().padding(.horizontal, 22)
          }
          .padding(.bottom, 6)
          .frame(maxWidth: 560)
          .fixedSize(horizontal: false, vertical: true)
          .onGeometryChange(for: CGFloat.self) {
            $0.size.height
          } action: {
            contentHeight = $0
          }
          .padding(.top, menuGap)
        }
        .frame(minHeight: height, alignment: .top)
      }
      .scrollBounceBehavior(.basedOnSize)
      .overlay(alignment: .top) {
        LinearGradient(
          colors: [palette.forest.opacity(0.8), .clear], startPoint: .top, endPoint: .bottom
        )
        .frame(height: inset + 8)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
      }
      .ignoresSafeArea(.container, edges: .top)
    }
    .foregroundStyle(palette.ink)
    .background(alignment: .top) {
      palette.forest.frame(height: 110).ignoresSafeArea(.container, edges: .top)
    }
    .background(palette.paper.ignoresSafeArea())
  }

  private var actionSkeleton: some View {
    let tiles =
      typeSize.isAccessibilitySize
      ? AnyLayout(VStackLayout(spacing: 12)) : AnyLayout(HStackLayout(spacing: 12))
    return VStack(spacing: 14) {
      RoundedRectangle(cornerRadius: 26).frame(height: 64)
      RoundedRectangle(cornerRadius: 24).frame(height: 129)
      tiles {
        RoundedRectangle(cornerRadius: 22).frame(height: 110)
        RoundedRectangle(cornerRadius: 22).frame(height: 110)
      }
    }
    .foregroundStyle(palette.ink.opacity(0.095))
    .modifier(VenueSkeleton(label: palette.loadingVenue))
  }

  private var menuButton: some View {
    NavigationLink(value: VenueGuestScreen.menu) {
      HStack(spacing: 14) {
        Image(systemName: "book.pages")
          .font(.system(size: 24, weight: .semibold))
          .accessibilityHidden(true)
        Text(t("Zobacz menu", "View menu", "Открыть меню", "Відкрити меню", "اعرض القائمة"))
          .font(actionFont)
          .multilineTextAlignment(.leading)
          .fixedSize(horizontal: false, vertical: true)
        Spacer(minLength: 0)
        arrow.background(palette.ink, in: .circle).foregroundStyle(palette.frosting)
      }
      .padding(.leading, 22).padding(.trailing, 14)
      .padding(.vertical, 11)
      .frame(maxWidth: .infinity, minHeight: 64)
      .foregroundStyle(palette.onAccent)
      .background(palette.primary, in: .rect(cornerRadius: 26))
      .shadow(color: palette.forest.opacity(0.14), radius: 6, y: 4)
      .contentShape(.rect(cornerRadius: 26))
    }
    .accessibilityIdentifier("venue-menu")
    .modifier(
      GuestPaperNavigation(
        screen: .menu, namespace: transition, reduceMotion: reduceMotion || palette.isSweeto))
  }

  private var loyaltyButton: some View {
    let title =
      stamps == nil
      ? t("Otwórz kartę", "Open your card", "Открыть карту", "Відкрити картку", "افتح بطاقتك")
      : t("Twoja karta", "Your stamp card", "Ваша карта", "Ваша картка", "بطاقة الأختام")
    return Button(action: openCard) {
      HStack(spacing: 0) {
        VStack(alignment: .leading, spacing: 3) {
          Text(title).font(actionFont).tracking(-0.4)
          Text(caption).font(.system(.subheadline, design: .rounded, weight: .medium))
            .foregroundStyle(palette.frosting.opacity(0.86))
            .contentTransition(reduceMotion ? .identity : .numericText())
          if stampState == .loading {
            Capsule().fill(palette.frosting.opacity(0.16))
              .frame(maxWidth: 168).frame(height: 19)
              .padding(.vertical, 10)
              .modifier(VenueSkeleton())
          } else if stampState == .ready, let target = stamps?.goal ?? goal, target > 0 {
            VenueStamps(balance: stamps?.stamps ?? 0, goal: target, palette: palette)
              .padding(.top, 8)
          }
        }
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.leading, 20).padding(.trailing, 14)
        .padding(.vertical, 15)
        arrow.foregroundStyle(palette.primary).frame(width: 64)
          .frame(maxHeight: .infinity)
          .overlay(alignment: .leading) {
            GuestPerforation(
              color: palette.frosting.opacity(0.46), vertical: true
            )

          }
          .offset(x: reduceMotion ? 0 : ticketPull * 6)
      }
      .frame(minHeight: 124)
      .foregroundStyle(palette.frosting)
      .background(palette.forest, in: .rect(cornerRadius: 24))
      .overlay { GuestPaperGrain(ink: palette.frosting).opacity(0.28) }
      .contentShape(.rect(cornerRadius: 24))
    }
    .accessibilityLabel(title)
    .accessibilityValue(caption)
    .accessibilityIdentifier("venue-card")
    .overlay(alignment: .trailing) {
      GuestTicketPull(opensOnRelease: palette.isSweeto, pull: pull, release: release, tap: openCard)
        .frame(width: 64).accessibilityHidden(true)
    }
    .modifier(
      GuestPaperNavigation(screen: .card, namespace: transition, reduceMotion: reduceMotion))
  }

  private var arrow: some View {
    Image(systemName: "arrow.forward")
      .font(.system(size: 20, weight: .bold)).frame(width: 42, height: 42)
      .accessibilityHidden(true)
  }

  private var wifiTile: some View {
    tile(
      t("Wi-Fi dla gości", "Guest Wi-Fi", "Wi-Fi", "Wi-Fi", "واي فاي للضيوف"), short: "Wi-Fi",
      symbol: "wifi",
      detail: t("Połącz się", "Connect", "Подключиться", "Під’єднатися", "اتصل"),
      external: portal != nil)
  }
  private var feedbackTitle: String {
    t("Masz pomysł?", "Any ideas?", "Есть идея?", "Маєте ідею?", "لديك اقتراح؟")
  }
  private var feedbackTile: some View {
    NavigationLink(value: VenueGuestScreen.feedback) {
      tile(
        feedbackTitle, short: t("Sugestie", "Feedback", "Идеи", "Ідеї", "اقتراحات"),
        symbol: "paperplane.fill",
        detail: t(
          "Wyślij sugestię", "Send feedback", "Напишите нам", "Напишіть нам", "أرسل اقتراحك"))
    }
  }
  private var services: some View {
    let layout =
      typeSize.isAccessibilitySize
      ? AnyLayout(VStackLayout(spacing: 12))
      : AnyLayout(HStackLayout(spacing: threeServices ? 9 : 12))
    return layout {
      if hasWifi {
        if let portal {
          Link(destination: portal) { wifiTile }
        } else {
          NavigationLink(value: VenueGuestScreen.wifi) { wifiTile }
        }
      }
      if let openReview {
        Button(action: openReview) {
          tile(
            t("Oceń w Google", "Rate us", "Оценить", "Оцінити", "قيّمنا"),
            short: t("Oceń nas", "Rate us", "Оценить", "Оцінити", "قيّمنا"), symbol: "star.fill",
            detail: t(
              "Dodaj opinię", "Google Reviews", "Отзывы Google", "Відгуки Google", "تقييمات Google"),
            external: true)
        }
        .accessibilityHint(
          t("Otwiera Google", "Opens Google", "Открывает Google", "Відкриває Google", "يفتح Google")
        )
      }
      if hasFeedback { feedbackTile }
    }
    .fixedSize(horizontal: false, vertical: true)
    .buttonStyle(GuestActionPress(palette: palette, cornerRadius: 22, tactileEdge: true))
  }

  private func tile(
    _ title: String, short: String, symbol: String, detail: String,
    external: Bool = false
  ) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(spacing: 2) {
        Image(systemName: symbol)
          .font(.system(size: compactTiles ? 23 : 26, weight: .bold))
          .rotationEffect(.degrees(symbol == "wifi" ? -8 : 10))
        Spacer(minLength: 0)
        Image(systemName: external ? "arrow.up.right" : "arrow.forward")
          .font(.system(size: compactTiles ? 12 : 14, weight: .bold))
          .frame(width: compactTiles ? 26 : 31, height: compactTiles ? 26 : 31)
          .background(palette.primary, in: .circle)
      }
      .accessibilityHidden(true)
      .padding(.bottom, 10)
      if compactTiles {
        Text(short).font(.system(.subheadline, design: .rounded, weight: .heavy))
          .tracking(-0.4).lineLimit(1).minimumScaleFactor(0.74)
          .accessibilityLabel(title)
      } else {
        Text(title).font(palette.display(.headline))
          .fixedSize(horizontal: false, vertical: true)
        Text(detail).font(.footnote.weight(.medium)).foregroundStyle(palette.muted)
          .fixedSize(horizontal: false, vertical: true)
          .accessibilityHidden(true)
      }
    }
    .multilineTextAlignment(.leading)
    .padding(.horizontal, compactTiles ? 11 : 15).padding(.vertical, 14)
    .frame(
      maxWidth: .infinity, minHeight: compactTiles ? 90 : 110, maxHeight: .infinity,
      alignment: .leading
    )
    .background(palette.surface, in: .rect(cornerRadius: 22))
    .overlay { RoundedRectangle(cornerRadius: 22).strokeBorder(palette.ink.opacity(0.16)) }
    .contentShape(.rect(cornerRadius: 22))
  }
}

private struct VenueStamps: View {
  let balance: Int
  let goal: Int
  let palette: VenueGuestPalette

  var body: some View {
    Group {
      if goal <= 8 {
        HStack(spacing: 6) {
          ForEach(0..<goal, id: \.self) { index in
            ZStack {
              if index < balance {
                if palette.usesSweetoSeal {
                  Image("sweeto-pass-settled").resizable().scaledToFit()
                } else {
                  Circle().fill(palette.stampUsesLogo ? .white : palette.primary)
                  (palette.stamp ?? Image(systemName: "checkmark")).resizable().scaledToFit()
                    .padding(5).foregroundStyle(palette.onAccent)
                }
              } else if index == goal - 1 {
                Circle().fill(palette.primary)
                Image(systemName: "gift.fill").foregroundStyle(palette.ink)
                  .font(.system(size: 15, weight: .medium))
              } else {
                Circle().fill(palette.frosting.opacity(0.08))
                Circle().strokeBorder(
                  palette.frosting.opacity(0.7),
                  style: StrokeStyle(lineWidth: 1.25, dash: [3, 3]))
              }
            }
            .frame(maxWidth: 39).aspectRatio(1, contentMode: .fit)
          }
        }
      } else {
        ProgressView(value: Double(min(max(balance, 0), goal)), total: Double(goal)).tint(
          palette.primary)
      }
    }
    .accessibilityHidden(true)
  }
}

private struct VenueWave: Shape {
  func path(in rect: CGRect) -> Path {
    var path = Path()
    path.move(to: .zero)
    path.addLine(to: CGPoint(x: 0, y: rect.height * 0.956))
    path.addCurve(
      to: CGPoint(x: rect.maxX, y: rect.height * 0.972),
      control1: CGPoint(x: rect.width * 0.29, y: rect.height * 1.078),
      control2: CGPoint(x: rect.width * 0.68, y: rect.height * 0.855))
    path.addLine(to: CGPoint(x: rect.maxX, y: 0))
    path.closeSubpath()
    return path
  }
}

/// A continuous field of colour behind both the loading and downloaded photo.
struct VenuePhotoBackdrop: View {
  let palette: VenueGuestPalette

  var body: some View {
    palette.forest.overlay {
      EllipticalGradient(
        colors: [.black.opacity(0.54), .clear],
        center: UnitPoint(x: 0.46, y: 0.65), endRadiusFraction: 0.82)
    }.overlay {
      EllipticalGradient(
        colors: [palette.peach.opacity(0.08), .clear],
        center: UnitPoint(x: 0.7, y: 0.76), endRadiusFraction: 0.56)
    }
  }
}

struct VenuePhotoCover: View {
  let palette: VenueGuestPalette
  let photo: Image
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var arrived = false

  var body: some View {
    GeometryReader { frame in
      let size = frame.size
      let side = min(size.width, size.height * 0.94)
      ZStack {
        VenuePhotoBackdrop(palette: palette)
        // The soft perimeter blends one sharp photo into the venue colour.
        photo.resizable().scaledToFill()
          .frame(width: side, height: side)
          .mask {
            let center = UnitPoint(x: 0.5, y: 0.55)
            RadialGradient(
              stops: [
                .init(color: .black, location: 0.73),
                .init(color: .black.opacity(0.94), location: 0.83),
                .init(color: .black.opacity(0.4), location: 0.94),
                .init(color: .clear, location: 1),
              ], center: center, startRadius: 0, endRadius: side * 0.5
            )
            .scaleEffect(x: 1, y: 1.46, anchor: center)
          }
          .mask {
            LinearGradient(
              stops: [
                .init(color: .clear, location: 0.19),
                .init(color: .black.opacity(0.24), location: 0.225),
                .init(color: .black, location: 0.30),
                .init(color: .black, location: 0.90),
                .init(color: .clear, location: 1),
              ], startPoint: .top, endPoint: .bottom)
          }
          .offset(y: (size.height - side) / 2 + side * 0.03)
        ForEach(0..<3) { index in
          Image(systemName: "sparkle")
            .font(.system(size: [24, 13, 23][index], weight: .black))
            .foregroundStyle(palette.frosting)
            .scaleEffect(arrived || reduceMotion ? 1 : 0.4)
            .position(
              x: size.width * [0.124, 0.075, 0.91][index],
              y: size.height * [0.39, 0.425, 0.625][index])
        }
      }
      .frame(width: size.width, height: size.height)
      .clipped()
    }
    .onAppear {
      withAnimation(reduceMotion ? nil : .spring(duration: 0.45, bounce: 0.2)) {
        arrived = true
      }
    }
  }
}

/// Keep room for larger type in the dessert catalog.
struct VenueHeading: View {
  let title: String
  let subtitle: String?
  let palette: VenueGuestPalette
  @Environment(\.dynamicTypeSize) private var typeSize

  var body: some View {
    HStack(spacing: 10) {
      VStack(alignment: .leading, spacing: 5) {
        Text(title)
          .font(palette.display(typeSize > .large ? .title : .largeTitle)).tracking(-1.1)
          .foregroundStyle(palette.forest)
          .accessibilityAddTraits(.isHeader)
        if let subtitle {
          Text(subtitle)
            .font(.subheadline.weight(.medium))
            .foregroundStyle(palette.muted)
        }
      }
      .fixedSize(horizontal: false, vertical: true)
      Spacer(minLength: 0)
    }
  }
}

struct VenueMenuPrice: View {
  let dish: GuestMenuDish
  let palette: VenueGuestPalette

  var body: some View {
    let price = dish.price(palette.language)
    if price != nil || dish.soldOut == true {
      VStack(alignment: .leading, spacing: 5) {
        if let price {
          Text(price)
            .font(.subheadline.weight(.bold)).monospacedDigit()
        }
        if dish.soldOut == true {
          Text(
            palette.language.text(
              "Wyprzedane", "Sold out", "Распродано", "Розпродано", "نفدت الكمية")
          )
          .font(.caption.weight(.bold))
          .foregroundStyle(palette.frosting)
          .padding(.horizontal, 9)
          .padding(.vertical, 4)
          .background(palette.ink, in: .rect(cornerRadius: 9))
        }
      }
      .fixedSize(horizontal: false, vertical: true)
    }
  }
}

struct VenueDishPhoto: View {
  let url: URL
  let palette: VenueGuestPalette
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    AsyncImage(
      url: url,
      transaction: Transaction(animation: reduceMotion ? nil : .easeOut(duration: 0.18))
    ) { phase in
      if let image = phase.image {
        image.resizable().scaledToFit()
      } else if phase.error != nil {
        Image(systemName: "fork.knife").font(.title2).foregroundStyle(palette.muted)
      } else {
        palette.ink.opacity(0.09).modifier(VenueSkeleton())
      }
    }
  }
}

struct VenueDessertTile: View {
  let photo: URL?
  let dish: GuestMenuDish
  let palette: VenueGuestPalette
  @Environment(\.dynamicTypeSize) private var typeSize

  var body: some View {
    let words = dish.text(for: palette.language)
    VStack(alignment: .leading, spacing: 0) {
      if let photo {
        palette.peach.opacity(0.23)
          .frame(height: typeSize.isAccessibilitySize ? 210 : 124)
          .overlay {
            VenueDishPhoto(url: photo, palette: palette)
              .saturation(dish.soldOut == true ? 0.3 : 1)
          }
          .clipped()
          .overlay(alignment: .bottomTrailing) {
            Image(systemName: "arrow.up.right")
              .font(.system(size: 13, weight: .bold)).frame(width: 31, height: 31)
              .background(palette.surface, in: .circle).padding(9)
          }
          .accessibilityHidden(true)
      }
      VStack(alignment: .leading, spacing: 5) {
        Text(words.name)
          .font(
            palette.isSweeto
              ? .custom("Nunito-Black", size: 16, relativeTo: .headline)
              : palette.display(.headline)
          )
          .tracking(-0.35)
        VenueMenuPrice(dish: dish, palette: palette)
        if let energy = dish.estimatedEnergy(palette.language) {
          Text(energy).font(.caption.weight(.medium)).foregroundStyle(palette.muted)
        }
        if !words.summary.isEmpty {
          Text(words.summary).font(.caption.weight(.medium)).foregroundStyle(palette.muted)
        }
      }
      .fixedSize(horizontal: false, vertical: true)
      .padding(13)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
    .multilineTextAlignment(.leading)
    .background(palette.surface)
    .clipShape(.rect(cornerRadius: 22))
    .overlay { RoundedRectangle(cornerRadius: 22).strokeBorder(palette.line) }
    .contentShape(.rect(cornerRadius: 22))
  }
}

struct VenueCardInstructions: View {
  let palette: VenueGuestPalette
  let rules: VenueGuestLoyalty?

  private var language: GuestLanguage { palette.language }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      step(
        "qrcode", palette.line,
        language.text(
          "Pokaż kod przy kasie.", "Show your code at checkout.",
          "Покажите код на кассе.", "Покажіть код на касі.", "اعرض الرمز عند الدفع."),
        detail: rules?.earningDescription(language))
      step(
        "gift.fill", palette.peach,
        language.text(
          "Nagroda za komplet", "Reward for a full card", "Награда за полную карту",
          "Винагорода за повну картку", "مكافأة عند اكتمال البطاقة"),
        detail: rules?.rewardName(language)
          ?? language.text(
            "Zapytaj obsługę o nagrodę.", "Ask staff about the reward.",
            "Уточните награду у сотрудников.", "Запитайте про винагороду у персоналу.",
            "اسأل الموظفين عن المكافأة."))
      if let rules {
        if rules.earnMethod != "PER_PURCHASE", let limit = rules.maxPerTransaction {
          limitRow(
            language.text(
              "Limit pieczątek na zakup", "Stamp limit per purchase", "Лимит отметок за покупку",
              "Ліміт штампів за покупку", "الحد الأقصى للأختام لكل عملية شراء"), limit)
        }
        if let limit = rules.maxPerDay {
          limitRow(
            language.text(
              "Dzienny limit pieczątek", "Daily stamp limit", "Лимит отметок в день",
              "Денний ліміт штампів", "الحد اليومي للأختام"), limit)
        }
        if let months = rules.expiryMonths {
          limitRow(
            language.text(
              "Ważność pieczątek w miesiącach", "Stamp validity in months",
              "Срок действия отметок в месяцах", "Термін дії штампів у місяцях",
              "مدة صلاحية الأختام بالأشهر"), months)
        }
        if rules.requireReceipt == true {
          Label(
            language.text(
              "Wymagany paragon", "Receipt required", "Нужен чек", "Потрібен чек",
              "إيصال الشراء مطلوب"), systemImage: "doc.text"
          )
          .font(.subheadline.weight(.semibold))
        }
      }
    }
    .padding(.vertical, 6)
  }

  private func limitRow(_ title: String, _ limit: Int) -> some View {
    HStack {
      Text(title).fixedSize(horizontal: false, vertical: true)
      Spacer(minLength: 8)
      Text(String(limit)).bold().monospacedDigit()
    }
    .font(.subheadline)
    .accessibilityElement(children: .combine)
  }

  private func step(_ symbol: String, _ tint: Color, _ text: String, detail: String?) -> some View {
    HStack(spacing: 14) {
      Image(systemName: symbol).font(.system(size: 21, weight: .semibold))
        .foregroundStyle(Papu.ink)
        .frame(width: 44, height: 44).background(tint, in: .circle).accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 3) {
        Text(text).font(.subheadline)
        if let detail {
          Text(detail).font(.system(.body, design: .rounded, weight: .semibold))
        }
      }
      .fixedSize(horizontal: false, vertical: true)
    }
    .accessibilityElement(children: .combine)
  }
}
