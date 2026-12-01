import SwiftUI

/// PapuPay's launch: the logo over the launch paper, the mark landing with a small bounce
/// (as on the web's loading screen), then fading into the venue.
struct PapuLaunchHandoff: View {
  @State private var landed = false

  var body: some View {
    ZStack {
      Color("GuestLaunchPaper")
      HStack(spacing: 64 * 0.16) {
        Image("PapuPayMark").resizable().scaledToFit()
          .frame(width: 64 * 100 / 104, height: 64)
          .rotationEffect(.degrees(landed ? 0 : -12))
          .scaleEffect(landed ? 1 : 0.92)
          .offset(y: landed ? 0 : 3)
        (Text("papu").foregroundStyle(Color(hex: "173D2B"))
          + Text("pay").foregroundStyle(Color(hex: "FF7938")))
          .font(.custom("PapuOutfit-800", fixedSize: 64 * 0.82))
          .tracking(-64 * 0.82 * 0.04)
      }
    }
    .ignoresSafeArea()
    .allowsHitTesting(false)
    .accessibilityHidden(true)
    .onAppear {
      withAnimation(.spring(response: 0.48, dampingFraction: 0.55)) { landed = true }
    }
  }
}
