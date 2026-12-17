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
    print("Guest links, languages, Wi-Fi preview rules and card decoding passed.")
  }
}
