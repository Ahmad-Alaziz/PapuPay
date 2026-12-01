import SwiftUI

import class RiveRuntime.File
import class RiveRuntime.Rive
import struct RiveRuntime.RiveUIViewRepresentable
import class RiveRuntime.Worker

/// PapuPay's launch animation: plays over the system launch screen, then fades
/// into the venue. Falls back to the static launch lockup if Rive can't load.
struct PapuLaunchHandoff: View {
  @State private var player: Rive?

  var body: some View {
    ZStack {
      Color("GuestLaunchPaper")
      if let player {
        RiveUIViewRepresentable(rive: player).frameRate(.fps(60)).paused(false)
          .aspectRatio(340.0 / 110, contentMode: .fit)
          .frame(maxWidth: 306)
      } else {
        Image("PapuPayLaunchLockup").resizable().scaledToFit()
          .frame(width: 180, height: 44)
      }
    }
    .ignoresSafeArea()
    .allowsHitTesting(false)
    .accessibilityHidden(true)
    .task {
      do {
        let worker = try await Worker()
        let file = try await File(source: .local("papupay-arrival", Bundle.main), worker: worker)
        let artboard = try await file.createArtboard("PapuPay")
        let machine = try await artboard.createStateMachine("Arrival")
        let animation = try await Rive(
          file: file, artboard: artboard, stateMachine: machine, dataBind: .none)
        try Task.checkCancellation()
        player = animation
      } catch { /* The system launch lockup remains available. */  }
    }
  }
}
