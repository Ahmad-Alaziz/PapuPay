// Build with VenueGuestAPI.swift using swiftc on macOS. No live venue is contacted.
import Foundation

@main
struct GuestChecks {
  static func main() throws {
    let origin = URL(string: "https://papupay.com")!
    let venue = VenueGuestLink(origin: origin, slug: "cafe-lumi")
    let links: [(String, VenueGuestScreen?)] = [
      ("go/cafe-lumi", nil), ("go/cafe-lumi/table", nil), ("go/cafe-lumi/menu", .menu),
      ("go/cafe-lumi/counter", .checkout), ("v/cafe-lumi", nil),
      ("v/cafe-lumi/menu", .menu), ("v/cafe-lumi/card", .card),
      ("v/cafe-lumi/wallet", .card), ("v/cafe-lumi/wifi", .wifi),
      ("v/cafe-lumi/reviews", .reviews), ("v/cafe-lumi/feedback", .feedback),
    ]
    for (path, screen) in links {
      for language in GuestLanguage.allCases {
        let url = origin.appending(path: path + "/")
          .appending(queryItems: [URLQueryItem(name: "lang", value: language.rawValue)])
        let parsed = VenueGuestLink.parse(url)
        precondition(parsed?.0 == venue && parsed?.1 == screen && parsed?.2 == language, path)
      }
    }
    for path in [
      "go/cafe-lumi/kitchen", "v/cafe-lumi/checkout", "go/invalid_slug/table",
      "v/cafe-lumi/restore",
    ] {
      precondition(VenueGuestLink.parse(origin.appending(path: path)) == nil, path)
    }
    precondition(VenueGuestLink.parse(URL(string: "https://example.org/v/cafe-lumi")!) == nil)

    let demo = URL(string: "https://appclip.apple.com/id?p=com.papupay.app.Clip")!
    precondition(VenueGuestLink.parse(demo)?.0.slug == "demo")

    let sweeto = VenueGuestLink(origin: origin, slug: "sweeto")
    precondition(VenueGuestLink.parse(origin.appending(path: "go/sweeto/table"))?.0 == sweeto)
    precondition(GuestLanguage.preferred(["fr-FR", "uk-UA", "en-US"]) == .uk)
    precondition(GuestLanguage.preferred(["ar-EG"]) == .ar)
    precondition(GuestLanguage.preferred(["de-DE"]) == .pl)
    func config(_ enabled: Bool, _ details: String = "") throws -> VenueGuestConfig {
      let text =
        #"{"features":{"menu":true,"loyalty":true,"wifi":\#(enabled),"reviews":true,"feedback":true}\#(details)}"#
      return try JSONDecoder().decode(VenueGuestConfig.self, from: Data(text.utf8))
    }
    let empty = try config(true)
    let disabled = try config(false)
    let network = try config(true, #","wifi":{"ssid":"Guest","security":"WPA","hidden":false}"#)
    let portal = try config(true, #","wifiUrl":"https://wifi.example.com""#)
    precondition(!empty.previewsWiFi(at: venue))
    precondition(!disabled.previewsWiFi(at: sweeto))
    precondition(!network.previewsWiFi(at: sweeto))
    precondition(!portal.previewsWiFi(at: sweeto))
    #if PAPUPAY_DEMO_WIFI
      precondition(empty.previewsWiFi(at: sweeto))
    #else
      precondition(!empty.previewsWiFi(at: sweeto))
    #endif

    let old = #"{"code":"example","checkout":"demo","stamps":3,"goal":6,"rewardAvailable":false}"#
    var card = try JSONDecoder().decode(VenueLoyaltyCard.self, from: Data(old.utf8))
    precondition(card.nextStampExpiry == nil && card.rewardsAvailable == nil)
    card.stampsExpireAt = "2027-01-21T17:00:00.000Z"
    card.updatedAt = "2027-01-21T17:00:00Z"
    precondition(card.nextStampExpiry != nil && card.nextStampExpiry == card.revisionDate)
    card.stampsExpireAt = "invalid"
    precondition(card.nextStampExpiry == nil)
    let multiple =
      #"{"code":"example","checkout":"demo","stamps":6,"goal":6,"rewardAvailable":true,"rewardsAvailable":2,"visits":20,"stampsExpireAt":"2027-01-21T17:00:00.000Z"}"#
    let active = try JSONDecoder().decode(VenueLoyaltyCard.self, from: Data(multiple.utf8))
    precondition(
      active.rewardsAvailable == 2 && active.visits == 20
        && active.nextStampExpiry == card.revisionDate)
    try checkMenu()
    try checkLoyalty(venue)
    print("Guest links, languages, Wi-Fi, menu, loyalty rules and stamp receipts passed.")
  }

  static func checkMenu() throws {
    let json = """
      [
        {"id":"a","category":"Kawa","name":"Latte","description":"","allergens":"",
         "priceMinor":1250,"currency":"PLN","soldOut":true,"kcal":130},
        {"id":"b","name":"Herbata","description":"Z cytryną","allergens":""},
        {"id":"c","category":"Kawa","name":"Espresso","description":"","allergens":"",
         "priceMinor":0,"kcal":0,"translations":{"en":{"category":"Coffee","name":"","summary":"","description":""}}}
      ]
      """
    let dishes = try JSONDecoder().decode([GuestMenuDish].self, from: Data(json.utf8))
    let groups = GuestMenuSection.group(dishes, language: .en)
    precondition(groups.map(\.title) == ["Coffee", "Other"])
    precondition(groups[0].items.map(\.id) == ["a", "c"])
    precondition(dishes[0].price(.pl)?.contains("12,50") == true && dishes[0].soldOut == true)
    precondition(dishes[1].price(.pl) == nil && dishes[1].soldOut != true)
    precondition(dishes[2].price(.en)?.contains("0.00") == true)
    precondition(dishes[0].estimatedEnergy(.pl) == "≈ 130 kcal")
    precondition(dishes[1].estimatedEnergy(.en) == nil)
    precondition(dishes[2].estimatedEnergy(.uk) == "≈ 0 ккал")
    precondition(GuestMenuSection.group([dishes[1]], language: .pl)[0].title == nil)
    precondition(GuestMenuSection.group([dishes[0]], language: .uk)[0].title == "Kawa")
  }

  static func checkLoyalty(_ venue: VenueGuestLink) throws {
    let api = VenueGuestAPI(venue: venue)
    let request = api.joinRequest(version: 4)
    precondition(request.httpMethod == "POST")
    precondition(
      request.url?.absoluteString == "https://papupay.com/api/v/cafe-lumi/loyalty/card?version=4")
    precondition(api.joinRequest(version: nil).url?.query == nil)
    let json = """
      {"code":"example","checkout":"demo","goal":6,"stamps":3,"visits":1,"stampsEarned":3,
      "rewardAvailable":false,"updatedAt":"2027-01-21T17:00:00Z",
      "rules":{"version":1,"reward":{"pl":"Herbata"},"stampsRequired":6,"earnMethod":"PER_AMOUNT",
      "currency":"PLN","amountPerStampMinor":1250,"maxPerDay":8,"expiryMonths":3,"requireReceipt":true}}
      """
    let member = try JSONDecoder().decode(VenueLoyaltyCard.self, from: Data(json.utf8))
    precondition(member.terms?.rewardName(.en) == "Herbata" && member.terms?.version == 1)
    precondition(member.terms?.earningDescription(.pl)?.contains("12,50") == true)
    precondition(member.terms?.requireReceipt == true && member.terms?.maxPerDay == 8)
    let encoded = try JSONEncoder().encode(member)
    let restored = try JSONDecoder().decode(VenueLoyaltyCard.self, from: encoded)
    precondition(restored == member)

    func observation(_ stamps: Int, _ total: Int?, _ visits: Int, _ minute: Int) throws
      -> VenueStampObservation
    {
      let payload = """
        {"code":"example","checkout":"demo","goal":6,"stamps":\(stamps),"visits":\(visits),
         "stampsEarned":\(total.map(String.init) ?? "null"),"rewardAvailable":\(stamps == 6),
         "updatedAt":"2027-01-21T17:0\(minute):00Z"}
        """
      let card = try JSONDecoder().decode(VenueLoyaltyCard.self, from: Data(payload.utf8))
      return VenueStampObservation.checkpoint(card, venue: venue)!
    }
    let joined = try observation(0, 0, 0, 0)
    let first = try observation(3, 3, 1, 1)
    let full = try observation(6, 8, 2, 2)
    let extra = try observation(6, 10, 3, 3)
    let redeemed = try observation(4, 10, 3, 4)
    let reversed = try observation(6, 10, 3, 5)
    precondition(first.change(since: nil) == .quiet)
    precondition(first.change(since: joined) == .earned(3))
    precondition(full.change(since: first) == .earned(5))
    precondition(extra.change(since: full) == .earned(2))
    precondition(redeemed.change(since: extra) == .quiet)
    precondition(reversed.change(since: redeemed) == .quiet)
    precondition(full.change(since: extra) == .stale)
    let legacy = try observation(1, nil, 1, 1)
    precondition(legacy.change(since: joined) == .earned(1))
  }
}
