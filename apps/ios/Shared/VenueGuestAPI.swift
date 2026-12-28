import CryptoKit
import Foundation
import Security

enum GuestLanguage: String, CaseIterable {
  case pl, en, ru, uk, ar

  static func preferred(_ languages: [String]) -> Self {
    for language in languages {
      if let code = Locale(identifier: language).language.languageCode?.identifier,
        let value = Self(rawValue: code)
      {
        return value
      }
    }
    return .pl
  }

  func price(minor: Int, currency: String) -> String? {
    guard minor >= 0, currency.range(of: "^[A-Z]{3}$", options: .regularExpression) != nil
    else { return nil }
    return (Decimal(minor) / 100).formatted(
      .currency(code: currency).locale(Locale(identifier: rawValue)))
  }

  var usesCyrillic: Bool { self == .ru || self == .uk }

  var label: String {
    switch self {
    case .pl: "Polski"
    case .en: "English"
    case .ru: "Русский"
    case .uk: "Українська"
    case .ar: "العربية"
    }
  }

  func text(
    _ polish: String, _ english: String, _ russian: String, _ ukrainian: String, _ arabic: String
  ) -> String {
    switch self {
    case .pl: polish
    case .en: english
    case .ru: russian
    case .uk: ukrainian
    case .ar: arabic
    }
  }
}

enum VenueGuestScreen: String, Hashable {
  case menu, card, checkout, reviews, wifi, feedback
}

struct VenueGuestLink: Hashable {
  var origin: URL
  var slug: String

  /// Stands in until the guest follows a venue link; never sent to the API.
  static let unset = VenueGuestLink(origin: configuredOrigin, slug: "")

  /// The venue the guest opened last, so the full app reopens it on launch.
  static var lastOpened: VenueGuestLink? {
    get {
      guard let value = UserDefaults.standard.string(forKey: lastOpenedKey),
        let url = URL(string: value),
        let (venue, _, _) = parse(url)
      else { return nil }
      return venue
    }
    set {
      let value = newValue.map { $0.origin.appending(path: "v/\($0.slug)").absoluteString }
      UserDefaults.standard.set(value, forKey: lastOpenedKey)
    }
  }
  private static let lastOpenedKey = "papupay-last-venue"

  private static let defaultOrigin = URL(string: "https://papupay.com")!
  private static var configuredOrigin: URL {
    guard let value = Bundle.main.object(forInfoDictionaryKey: "PapuPayWebOrigin") as? String,
      let url = URL(string: value), url.scheme == "https", url.host != nil
    else {
      return defaultOrigin
    }
    return url
  }

  /// A venue link with an optional language, or an Apple link for the public App Clip demo.
  static func parse(_ url: URL) -> (Self, VenueGuestScreen?, GuestLanguage?)? {
    // Apple's default and demo links have no venue in the URL. Open the public
    // Café Papaya demo only for the links Apple generated for this App Clip.
    if url.scheme == "https", url.port == nil, url.user == nil, url.password == nil,
      let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems
    {
      let clipID = "com.papupay.app.Clip"
      if (url.host == "appclip.apple.com" && url.path == "/id"
        && items.contains(URLQueryItem(name: "p", value: clipID)))
        || (url.host == "apps.apple.com" && url.path == "/demo/id6826778125"
          && items.contains(URLQueryItem(name: "app-clip-bundle-id", value: clipID)))
      {
        return (VenueGuestLink(origin: defaultOrigin, slug: "demo"), nil, nil)
      }
    }

    guard url.scheme == "https", url.user == nil, url.password == nil,
      let host = url.host,
      [defaultOrigin.host, "papupay.vercel.app", configuredOrigin.host].contains(host),
      var parts = URLComponents(url: url, resolvingAgainstBaseURL: false)
    else { return nil }
    let rawPath = parts.percentEncodedPath
    let trimmed = rawPath.hasSuffix("/") ? String(rawPath.dropLast()) : rawPath
    let path = trimmed.dropFirst().split(separator: "/", omittingEmptySubsequences: false)
      .map(String.init)
    guard (2...3).contains(path.count), ["v", "go"].contains(path[0]),
      path[1].range(of: "^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$", options: .regularExpression)
        != nil
    else { return nil }
    let slug = path[1]
    let screen: VenueGuestScreen?
    switch (path[0], path.count == 3 ? path[2] : nil) {
    case ("go", nil), ("go", "table"), ("v", nil): screen = nil
    case ("go", "counter"): screen = .checkout
    case ("v", "wallet"): screen = .card
    case ("go", "menu"): screen = .menu
    case ("v", let destination?):
      guard let value = VenueGuestScreen(rawValue: destination), value != .checkout else {
        return nil
      }
      screen = value
    default: return nil
    }
    let language = parts.queryItems?.first(where: { $0.name == "lang" })?.value
      .flatMap(GuestLanguage.init(rawValue:))
    parts.path = ""
    parts.query = nil
    parts.fragment = nil
    guard let origin = parts.url else { return nil }
    return (VenueGuestLink(origin: origin, slug: slug), screen, language)
  }

  func imageURL(_ value: String?) -> URL? {
    guard let value, let url = URL(string: value, relativeTo: origin)?.absoluteURL,
      url.scheme == "https", url.host != nil, url.user == nil, url.password == nil
    else { return nil }
    return url
  }

  func googleReviewURL(_ value: URL?) -> URL? {
    guard let url = validGoogleURL(value), let host = url.host else { return nil }
    let path = url.path
    switch host {
    case "search.google.com":
      let query = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems
      let placeID = query?.first(where: { $0.name == "placeid" })?.value
      return path == "/local/writereview" && placeID?.isEmpty == false ? url : nil
    case "g.page":
      return path.range(of: "^/r/[A-Za-z0-9_-]+/review/?$", options: .regularExpression) != nil
        ? url : nil
    case "maps.app.goo.gl":
      return path.range(of: "^/[A-Za-z0-9_-]+/?$", options: .regularExpression) != nil ? url : nil
    case "goo.gl":
      return path.range(of: "^/maps/[A-Za-z0-9_-]+/?$", options: .regularExpression) != nil
        ? url : nil
    case "www.google.com", "www.google.pl":
      return path.hasPrefix("/maps/place/") ? url : nil
    default:
      return nil
    }
  }

  func googleMapsURL(_ value: URL?) -> URL? {
    guard let url = validGoogleURL(value), let host = url.host else { return nil }
    if ["maps.google.com", "www.google.com", "www.google.pl", "google.com"].contains(host),
      url.path == "/maps" || url.path.hasPrefix("/maps/")
    {
      return url
    }
    return googleReviewURL(url)
  }

  private func validGoogleURL(_ value: URL?) -> URL? {
    guard let value, value.scheme == "https", value.port == nil, value.user == nil,
      value.password == nil
    else { return nil }
    return value
  }
}

struct VenueGuestTheme: Decodable {
  let background: String?
  let ink: String?
  let accent: String?
  let muted: String?
  let surface: String?
  let font: String?
  let customFont: String?
  let motionTheme: String?
}

struct VenueGuestWiFi: Decodable {
  enum Security: String, Decodable {
    case wpa = "WPA"
    case wep = "WEP"
    case nopass
  }
  let ssid: String
  let security: Security
  let hidden: Bool
  let password: String?
}

/// The venue offers the latest programme. A member's own rules stay with their card.
struct VenueGuestLoyalty: Codable, Equatable {
  struct Wording: Codable, Equatable {
    let name: String?
    let reward: String?
  }
  let stampsRequired: Int?
  /// The programme's one wording lives under "pl" (older programmes may carry other keys).
  let text: [String: Wording]?
  /// What an earned stamp shows: finger-heart, heart, star, coffee, check or logo.
  let stampIcon: String?
  let version: Int?
  let reward: [String: String]?
  let earnMethod: String?
  let amountPerStampMinor: Int?
  let currency: String?
  let maxPerTransaction: Int?
  let maxPerDay: Int?
  let expiryMonths: Int?
  let requireReceipt: Bool?

  func rewardName(_ language: GuestLanguage) -> String? {
    if let reward { return reward[language.rawValue]?.nonempty ?? reward["pl"]?.nonempty }
    return text?[language.rawValue]?.reward?.nonempty ?? text?["pl"]?.reward?.nonempty
  }

  var stampSymbol: String? {
    switch stampIcon {
    case "heart": "heart.fill"
    case "star": "star.fill"
    case "coffee": "cup.and.saucer.fill"
    case "check": "checkmark"
    default: nil
    }
  }

  func earningDescription(_ language: GuestLanguage) -> String? {
    switch earnMethod {
    case "PER_PURCHASE":
      return language.text(
        "1 pieczątka za zakup", "1 stamp per purchase", "1 отметка за покупку",
        "1 штамп за покупку", "ختم واحد لكل عملية شراء")
    case "PER_ITEM":
      return language.text(
        "1 pieczątka za każdy produkt objęty programem", "1 stamp per eligible item",
        "1 отметка за каждый товар по программе", "1 штамп за кожен товар у програмі",
        "ختم واحد لكل صنف مشمول بالبرنامج")
    case "PER_AMOUNT":
      guard let minor = amountPerStampMinor, minor > 0, let currency,
        let amount = language.price(minor: minor, currency: currency)
      else { return nil }
      return language.text(
        "1 pieczątka za każde wydane \(amount)", "1 stamp per \(amount) spent",
        "1 отметка за каждые \(amount) покупки", "1 штамп за кожні витрачені \(amount)",
        "ختم واحد مقابل كل \(amount) تنفقها")
    default: return nil
    }
  }
}

struct VenueGuestPhotoDrip: Decodable, Sendable {
  let x: Double
  let color: String
  /// Photo row that sits flush with the card's bottom edge.
  var y: Double? = nil
  /// Fraction of the fitted photo occupied by its sauce outlet.
  var width: Double? = nil

  var isValid: Bool {
    (0.1...0.9).contains(x)
      && color.range(of: #"^#[0-9a-fA-F]{6}$"#, options: .regularExpression) != nil
      && (y.map { (0.8...1).contains($0) } ?? true)
      && (width.map { (0.01...0.20).contains($0) } ?? true)
  }
}

struct GuestFeatures: Decodable {
  let menu, loyalty, wifi, reviews, feedback: Bool
}

struct GuestMenuDish: Decodable, Identifiable {
  struct Copy: Decodable {
    let name, summary, description: String
    var category: String?
  }
  let summary: String?
  let translations: [String: Copy]?
  func text(for language: GuestLanguage) -> Copy {
    let translated = translations?[language.rawValue]
    let detail = translated?.description.nonempty ?? description
    return Copy(
      name: translated?.name.nonempty ?? name,
      summary: translated?.summary.nonempty ?? translated?.description.nonempty ?? summary?.nonempty
        ?? detail,
      description: detail,
      category: translated?.category?.nonempty ?? category)
  }

  let id, name, description, allergens: String
  let photoUrl: String?
  let kcal: Int?
  let priceMinor: Int?
  let currency: String?
  let soldOut: Bool?
  let category: String?

  func price(_ language: GuestLanguage) -> String? {
    priceMinor.flatMap { language.price(minor: $0, currency: currency ?? "PLN") }
  }

  func estimatedEnergy(_ language: GuestLanguage) -> String? {
    guard let kcal else { return nil }
    return "≈ \(kcal) " + language.text("kcal", "kcal", "ккал", "ккал", "سعرة حرارية")
  }
}

struct GuestMenuSection: Identifiable {
  let id: String
  let title: String?
  let items: [GuestMenuDish]

  /// Preserve the venue's order, even when only some dishes have a translated heading.
  static func group(_ dishes: [GuestMenuDish], language: GuestLanguage) -> [Self] {
    var order: [String] = []
    var sections: [String: [GuestMenuDish]] = [:]
    for dish in dishes {
      let key = dish.category?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
      if sections[key] == nil { order.append(key) }
      sections[key, default: []].append(dish)
    }
    return order.map { key in
      let items = sections[key] ?? []
      let title: String?
      if key.isEmpty {
        title = order.count > 1 ? language.text("Inne", "Other", "Другое", "Інше", "أخرى") : nil
      } else {
        title =
          items.lazy.compactMap {
            $0.translations?[language.rawValue]?.category?.trimmingCharacters(
              in: .whitespacesAndNewlines
            ).nonempty
          }.first ?? key
      }
      return Self(id: key, title: title, items: items)
    }
  }
}

extension String {
  fileprivate var nonempty: String? { isEmpty ? nil : self }
}

struct VenueGuestConfig: Decodable {
  /// Only the dedicated internal demo can offer a preview in place of an unconfigured network.
  func previewsWiFi(at venue: VenueGuestLink) -> Bool {
    #if PAPUPAY_DEMO_WIFI
      (venue.slug == "sweeto" || venue.slug == "demo") && features?.wifi == true
        && wifi == nil && venue.imageURL(wifiUrl) == nil
    #else
      false
    #endif
  }

  let features: GuestFeatures?
  let menuItems: [GuestMenuDish]?
  let instagram: String?
  var instagramURL: URL? {
    guard let instagram,
      instagram.range(of: "^[a-z0-9._]{1,30}$", options: .regularExpression) != nil
    else { return nil }
    return URL(string: "https://www.instagram.com/\(instagram)/")
  }
  let wifiUrl: String?
  let bannerMode: String?
  let id: String?
  let name: String?
  let address: String?
  let logoUrl: String?
  /// Optional alternate logo for dark backgrounds.
  let logoWhiteUrl: String?
  let photoUrl: String?
  let photoMotion: String?
  let photoDrip: VenueGuestPhotoDrip?
  let menuFallback: String?
  let menuImageUrl: String?
  let dessertKcalPerServing: [String: Int]?
  let theme: VenueGuestTheme?
  let reviewUrl: URL?
  let mapUrl: URL?
  let menuPdf: [String: String?]?
  let wifi: VenueGuestWiFi?
  let loyalty: VenueGuestLoyalty?

  var animatesMenuSauce: Bool {
    photoMotion == "sauce-drip" || photoMotion == "chocolate-drip"
  }
}

struct VenueLoyaltyCard: Codable, Equatable {
  let code: String
  let checkout: String
  let stamps: Int
  let goal: Int
  let rewardAvailable: Bool
  var rewardsAvailable: Int?
  var stampsExpireAt: String?
  var visits: Int?
  var updatedAt: String?
  var stampsEarned: Int?
  var rules: VenueGuestLoyalty?

  var terms: VenueGuestLoyalty? {
    guard let rules, rules.stampsRequired == goal else { return nil }
    return rules
  }

  var nextStampExpiry: Date? { stampsExpireAt.flatMap(Self.timestamp) }
  var revisionDate: Date? { updatedAt.flatMap(Self.timestamp) }

  private static func timestamp(_ value: String) -> Date? {
    let milliseconds = Date.ISO8601FormatStyle(includingFractionalSeconds: true)
    return (try? milliseconds.parse(value)) ?? (try? Date(value, strategy: .iso8601))
  }

  func fingerprint(in venue: VenueGuestLink) -> Data {
    Data(
      SHA256.hash(
        data: Data((venue.origin.absoluteString + "|" + venue.slug + "|" + checkout).utf8)))
  }
}

/// A checkpoint of progress actually shown at checkout. No barcode or session token is stored.
struct VenueStampObservation: Codable, Equatable {
  let membership: Data
  let visits: Int
  let stamps: Int
  let goal: Int
  let updated: Date
  let stampsEarned: Int?

  enum Change: Equatable {
    case quiet, stale
    case earned(Int)
  }

  static func checkpoint(_ card: VenueLoyaltyCard, venue: VenueGuestLink) -> Self? {
    guard let visits = card.visits, let updated = card.revisionDate,
      visits >= 0, !card.checkout.isEmpty, card.goal > 0, (0...card.goal).contains(card.stamps),
      card.stampsEarned.map({ $0 >= max(card.stamps, visits) }) ?? true,
      card.rewardAvailable == (card.stamps == card.goal)
    else { return nil }
    return Self(
      membership: card.fingerprint(in: venue),
      visits: visits, stamps: card.stamps, goal: card.goal, updated: updated,
      stampsEarned: card.stampsEarned)
  }

  func change(since previous: Self?) -> Change {
    guard let previous, previous.membership == membership else { return .quiet }
    if updated < previous.updated { return .stale }
    guard previous.goal == goal else { return .quiet }
    // A single purchase can earn multiple stamps, including extras beyond a full card.
    // Old servers only report the visible balance, which can stop at the reward threshold.
    let gained: Int
    if let stampsEarned, let before = previous.stampsEarned {
      guard before >= 0 else { return .quiet }
      gained = stampsEarned - before
    } else {
      guard visits > previous.visits else { return .quiet }
      gained = stamps - previous.stamps
    }
    return gained > 0 ? .earned(gained) : .quiet
  }

  @MainActor static func record(
    _ card: VenueLoyaltyCard?, venue: VenueGuestLink, defaults: UserDefaults = .standard
  ) -> Change {
    let key = "papupay.observed-stamps.v1." + venue.origin.absoluteString + "/" + venue.slug
    guard let card else {
      defaults.removeObject(forKey: key)
      return .quiet
    }
    guard let current = checkpoint(card, venue: venue) else { return .quiet }
    let previous = defaults.data(forKey: key).flatMap {
      try? JSONDecoder().decode(Self.self, from: $0)
    }
    if previous == current { return .quiet }
    let change = current.change(since: previous)
    if change == .stale { return .stale }
    guard let data = try? JSONEncoder().encode(current) else { return .quiet }
    defaults.set(data, forKey: key)
    return change
  }
}

struct VenueGuestAPI {
  private struct CardResponse: Decodable { let card: VenueLoyaltyCard? }
  private struct WiFiResponse: Decodable { let wifi: VenueGuestWiFi? }
  private struct GoogleWalletResponse: Decodable { let url: URL }
  struct WalletResponse: Decodable {
    enum Status: String, Decodable {
      case unconfigured
      case requiresCard = "requires_card"
      case ready
    }
    let status: Status
    let passUrl: String?
    let updatesEnabled: Bool?
    let recoveryEnabled: Bool?
    let googleStatus: Status?
  }
  let venue: VenueGuestLink

  private func request(_ path: String, method: String = "GET") -> URLRequest {
    var request = URLRequest(
      url: venue.origin.appending(path: path), cachePolicy: .reloadIgnoringLocalCacheData)
    request.httpMethod = method
    request.timeoutInterval = 10
    return request
  }

  private func transport(
    _ request: URLRequest, contentType: String? = "application/json", session: URLSession = .shared
  ) async throws -> Data {
    let (data, response) = try await session.data(for: request)
    if let http = response as? HTTPURLResponse, http.statusCode == 409, http.url == request.url,
      request.httpMethod == "POST", request.url?.path == "/\(loyaltyPath)"
    {
      throw CardFailure.offerChanged
    }
    guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode),
      http.url?.scheme == "https", http.url?.host == venue.origin.host
    else { throw URLError(.badServerResponse) }
    if let contentType, http.mimeType != contentType { throw URLError(.cannotDecodeContentData) }
    return data
  }

  private func json<Value: Decodable>(_ path: String, _ method: String = "GET") async throws
    -> Value
  {
    let data = try await transport(request(path, method: method))
    return try JSONDecoder().decode(Value.self, from: data)
  }

  private var tenantPath: String { "api/v/\(venue.slug)" }
  private var venuePath: String { "\(tenantPath)/venue" }
  private var loyaltyPath: String { "\(tenantPath)/loyalty/card" }

  func configuration() async throws -> VenueGuestConfig { try await json(venuePath) }

  @MainActor func cachedCard() -> VenueLoyaltyCard? {
    let url = venue.origin.appending(path: loyaltyPath)
    return VenueMembership(venue: venue, requestURL: url).cachedCard()
  }

  enum CardFailure: Error { case offerChanged }

  func joinRequest(version: Int?) -> URLRequest {
    var join = request(loyaltyPath, method: "POST")
    if let version {
      join.url = join.url?.appending(queryItems: [.init(name: "version", value: String(version))])
    }
    return join
  }

  func card(create: Bool = false, version: Int? = nil) async throws -> VenueLoyaltyCard? {
    let cardRequest = request(loyaltyPath)
    guard let url = cardRequest.url else { throw URLError(.badURL) }
    let membership = VenueMembership(venue: venue, requestURL: url)
    let startedAt = ContinuousClock.now
    for credential in membership.candidates() {
      var validation = cardRequest
      validation.httpShouldHandleCookies = false
      validation.setValue(
        "\(membership.cookieName)=\(credential.token)", forHTTPHeaderField: "Cookie")
      let data = try await transport(validation, session: Self.membershipValidation)
      let decoded = try JSONDecoder().decode(CardResponse.self, from: data)
      try Task.checkCancellation()
      if let card = decoded.card {
        guard
          await membership.accept(credential, card: card, startedAt: startedAt, validating: true)
        else {
          throw CancellationError()
        }
        return card
      }
      guard await membership.discard(credential, startedAt: startedAt) else {
        throw CancellationError()
      }
    }
    let response = try await transport(create ? joinRequest(version: version) : cardRequest)
    let result = try JSONDecoder().decode(CardResponse.self, from: response)
    try Task.checkCancellation()
    if let card = result.card, let credential = membership.nativeCredential() {
      guard await membership.accept(credential, card: card, startedAt: startedAt) else {
        throw CancellationError()
      }
    }
    return result.card
  }

  // A migrated bearer token goes only to the exact checkout endpoint, never through a redirect.
  private static let membershipValidation = URLSession(
    configuration: .ephemeral, delegate: NoMembershipRedirects(), delegateQueue: nil
  )

  func wifi() async throws -> VenueGuestWiFi? {
    let result: WiFiResponse = try await json("\(venuePath)/wifi")
    return result.wifi
  }

  func sendFeedback(_ message: String) async throws {
    var submission = request(venuePath + "/feedback", method: "POST")
    submission.setValue("application/json", forHTTPHeaderField: "Content-Type")
    submission.httpBody = try JSONEncoder().encode(["message": message])
    _ = try await transport(submission)
  }

  func countReview() async {
    _ = try? await transport(request("\(venuePath)/review-click", method: "POST"), contentType: nil)
  }

  func wallet() async throws -> WalletResponse { try await json("\(tenantPath)/loyalty/wallet") }

  func applePass(language: GuestLanguage) async throws -> Data {
    var request = request("\(tenantPath)/loyalty/apple-wallet.pkpass")
    request.url = request.url?.appending(queryItems: [.init(name: "lang", value: language.rawValue)]
    )
    return try await transport(request, contentType: "application/vnd.apple.pkpass")
  }

  func googlePassURL() async throws -> URL {
    let response: GoogleWalletResponse = try await json(
      "\(tenantPath)/loyalty/google-wallet", "POST")
    let url = response.url
    guard url.scheme == "https", url.host == "pay.google.com", url.port == nil,
      url.user == nil, url.password == nil, url.query == nil, url.fragment == nil,
      url.path.range(
        of: #"^/gp/v/save/[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$"#,
        options: .regularExpression) != nil
    else { throw URLError(.badServerResponse) }
    return url
  }

  struct RecoveryPreview: Decodable {
    let code: String
    let stamps: Int
    let goal: Int
    var name: String?
  }

  enum RecoveryFailure: Error { case invalid, membershipChanged }

  // The link is a bearer capability. Keep it in memory and send it only in the
  // body of a POST to the exact venue origin, without redirects or URL caching.
  private func recover(_ token: String, preview: Bool) async throws -> (Data, HTTPURLResponse) {
    let path = "\(tenantPath)/loyalty/restore" + (preview ? "/preview" : "")
    var query = request(path, method: "POST")
    query.httpShouldHandleCookies = false
    query.setValue("application/json", forHTTPHeaderField: "Content-Type")
    query.httpBody = try JSONEncoder().encode(["token": token])
    let (body, response) = try await Self.membershipValidation.data(for: query)
    guard let http = response as? HTTPURLResponse, http.url == query.url else {
      throw URLError(.badServerResponse)
    }
    if [400, 401, 403, 410].contains(http.statusCode) { throw RecoveryFailure.invalid }
    guard http.statusCode == 200, http.mimeType == "application/json" else {
      throw URLError(.badServerResponse)
    }
    return (body, http)
  }

  func recoveryPreview(_ token: String) async throws -> RecoveryPreview {
    let (body, _) = try await recover(token, preview: true)
    return try JSONDecoder().decode(RecoveryPreview.self, from: body)
  }

  func restoreCard(_ token: String, expectedCode: String, replacing currentCode: String?)
    async throws -> VenueLoyaltyCard
  {
    let startedAt = ContinuousClock.now
    let (body, response) = try await recover(token, preview: false)
    let requestURL = venue.origin.appending(path: loyaltyPath)
    let membership = VenueMembership(venue: venue, requestURL: requestURL)
    guard let card = try JSONDecoder().decode(CardResponse.self, from: body).card,
      card.code == expectedCode,
      let header = response.value(forHTTPHeaderField: "Set-Cookie"),
      let cookie = HTTPCookie.cookies(
        withResponseHeaderFields: ["Set-Cookie": header], for: requestURL
      )
      .first(where: { $0.name == membership.cookieName && $0.isSecure })
    else { throw URLError(.badServerResponse) }
    let credential = VenueMembership.Credential(token: cookie.value, expires: cookie.expiresDate)
    try await membership.acceptRecovered(
      credential, card: card, startedAt: startedAt, replacing: currentCode)
    return card
  }
}

private final class NoMembershipRedirects: NSObject, URLSessionTaskDelegate {
  func urlSession(
    _ session: URLSession, task: URLSessionTask,
    willPerformHTTPRedirection response: HTTPURLResponse,
    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void
  ) {
    completionHandler(nil)
  }
}

struct VenueMembership {
  struct Credential: Codable {
    let token: String
    let expires: Date?
    var cachedCard: VenueLoyaltyCard?

    var isValid: Bool {
      token.range(of: "^[A-Za-z0-9_-]{43}$", options: .regularExpression) != nil
        && (expires.map { $0 > Date() } ?? true)
    }
  }

  private static let clipService = "com.papupay.app.membership.clip"
  private static let appService = "com.papupay.app.membership.full"
  private static let lastVenueAccount = "last-venue"
  @MainActor private static var lastResolvedRequest: [String: ContinuousClock.Instant] = [:]

  private static var currentService: String {
    #if PAPUPAY_APP_CLIP
      clipService
    #else
      appService
    #endif
  }

  private var services: [String] {
    #if PAPUPAY_APP_CLIP
      [Self.clipService]
    #else
      [Self.appService, Self.clipService]
    #endif
  }

  let venue: VenueGuestLink
  let requestURL: URL

  var cookieName: String { "papupay_\(venue.slug)_card" }
  private var account: String { venue.origin.absoluteString + "|" + venue.slug }
  private var nativeCookie: HTTPCookie? {
    HTTPCookieStorage.shared.cookies(for: requestURL)?.first(where: { $0.name == cookieName })
  }

  func nativeCredential() -> Credential? {
    guard let cookie = nativeCookie else { return nil }
    let credential = Credential(token: cookie.value, expires: cookie.expiresDate)
    return credential.isValid ? credential : nil
  }

  func candidates() -> [Credential] {
    var tokens = Set<String>()
    return ([nativeCredential()] + services.map(credential(for:))).compactMap { candidate in
      guard let candidate, tokens.insert(candidate.token).inserted else { return nil }
      return candidate
    }
  }

  @MainActor func cachedCard() -> VenueLoyaltyCard? {
    guard let token = candidates().first?.token else { return nil }
    return
      services
      .compactMap(credential(for:))
      .compactMap { $0.token == token ? $0.cachedCard : nil }
      .max { ($0.revisionDate ?? .distantPast) < ($1.revisionDate ?? .distantPast) }
  }

  @MainActor func acceptRecovered(
    _ credential: Credential, card: VenueLoyaltyCard, startedAt: ContinuousClock.Instant,
    replacing currentCode: String?
  ) throws {
    try Task.checkCancellation()
    // Compare and persist on the same actor. A different return, login, or migration can
    // change the active credential while the network request for this pass is in flight.
    if let currentCode {
      guard cachedCard()?.code == currentCode else {
        throw VenueGuestAPI.RecoveryFailure.membershipChanged
      }
    } else if !candidates().isEmpty {
      throw VenueGuestAPI.RecoveryFailure.membershipChanged
    }
    guard accept(credential, card: card, startedAt: startedAt) else { throw CancellationError() }
  }

  @MainActor func accept(
    _ credential: Credential, card: VenueLoyaltyCard, startedAt: ContinuousClock.Instant,
    validating: Bool = false
  ) -> Bool {
    let service = Self.currentService
    guard !Task.isCancelled, credential.isValid, let host = venue.origin.host,
      Self.lastResolvedRequest[account].map({ $0 <= startedAt }) ?? true,
      !validating || candidates().contains(where: { $0.token == credential.token })
    else { return false }
    Self.lastResolvedRequest[account] = startedAt
    if let previous = self.credential(for: service), previous.token == credential.token,
      let saved = previous.cachedCard, saved.checkout == card.checkout,
      let savedRevision = saved.revisionDate, let incomingRevision = card.revisionDate,
      incomingRevision < savedRevision
    {
      return true
    }
    if nativeCookie?.value != credential.token {
      var properties: [HTTPCookiePropertyKey: Any] = [
        .name: cookieName, .value: credential.token, .domain: host, .path: "/api",
        .secure: "TRUE", HTTPCookiePropertyKey("HttpOnly"): "TRUE",
      ]
      if let expires = credential.expires { properties[.expires] = expires }
      if let cookie = HTTPCookie(properties: properties) {
        HTTPCookieStorage.shared.setCookie(cookie)
      }
    }
    let encoder = JSONEncoder()
    encoder.outputFormatting = .sortedKeys
    // Keep an authenticated counter code readable while the venue is offline.
    // Code and valid credential are stored together in the device Keychain.
    // Confirmation and reward redemption remain server-side.
    let saved = Credential(
      token: credential.token, expires: credential.expires,
      cachedCard: Self.canStore(card) ? card : nil)
    if let data = try? encoder.encode(saved) {
      Self.write(data, service: service, account: account)
    }
    #if PAPUPAY_APP_CLIP
      let cardURL = venue.origin.appending(path: "v/\(venue.slug)/card")
      Self.write(
        Data(cardURL.absoluteString.utf8), service: Self.clipService, account: Self.lastVenueAccount
      )
    #endif
    return true
  }

  @MainActor func discard(_ credential: Credential, startedAt: ContinuousClock.Instant) -> Bool {
    guard !Task.isCancelled, Self.lastResolvedRequest[account].map({ $0 <= startedAt }) ?? true
    else { return false }
    Self.lastResolvedRequest[account] = startedAt
    if let cookie = nativeCookie, cookie.value == credential.token {
      HTTPCookieStorage.shared.deleteCookie(cookie)
    }
    for service in services where self.credential(for: service)?.token == credential.token {
      SecItemDelete(Self.key(service: service, account: account) as CFDictionary)
    }
    return true
  }

  private static func canStore(_ card: VenueLoyaltyCard) -> Bool {
    !card.checkout.isEmpty && !card.code.isEmpty && card.goal > 0
      && (0...card.goal).contains(card.stamps) && card.rewardAvailable == (card.stamps == card.goal)
  }

  private func credential(for service: String) -> Credential? {
    guard let data = Self.read(service: service, account: account),
      let item = try? JSONDecoder().decode(Credential.self, from: data), item.isValid
    else { return nil }
    return item
  }

  #if !PAPUPAY_APP_CLIP
    static func clipVenueForUpgrade() -> VenueGuestLink? {
      guard let data = read(service: clipService, account: lastVenueAccount),
        let urlString = String(data: data, encoding: .utf8), let url = URL(string: urlString),
        let (venue, screen, _) = VenueGuestLink.parse(url), screen == .card,
        VenueMembership(venue: venue, requestURL: url).credential(for: clipService) != nil
      else { return nil }
      return venue
    }
  #endif

  // Apple exposes an App Clip's default Keychain entries to its associated full app.
  // Separate services retain previous full-app entries across Clip and app reinstall cycles.
  private static func key(service: String, account: String) -> [String: Any] {
    [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: account,
    ]
  }

  private static func read(service: String, account: String) -> Data? {
    var query = key(service: service, account: account)
    query[kSecReturnData as String] = true
    query[kSecMatchLimit as String] = kSecMatchLimitOne
    var value: CFTypeRef?
    guard SecItemCopyMatching(query as CFDictionary, &value) == errSecSuccess else { return nil }
    return value as? Data
  }

  private static func write(_ data: Data, service: String, account: String) {
    guard read(service: service, account: account) != data else { return }
    let query = key(service: service, account: account)
    let update = [kSecValueData as String: data]
    if SecItemUpdate(query as CFDictionary, update as CFDictionary) == errSecItemNotFound {
      var item = query
      item[kSecValueData as String] = data
      item[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
      SecItemAdd(item as CFDictionary, nil)
    }
  }
}
