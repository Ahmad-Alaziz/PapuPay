// From the repo root on macOS: xcrun swift scripts/render-sweeto-wallet.swift
// Artwork is pre-rendered so signing a pass needs neither macOS nor an image service.
import AppKit

let output = URL(fileURLWithPath: "src/guest-api/wallet-assets", isDirectory: true)
let fruit = NSImage(
  contentsOfFile: "apps/ios/Resources/Assets.xcassets/papaya3d.imageset/papaya.png")!
let seal = NSImage(contentsOfFile: "packages/motion/sweeto-pass/runtime/sweeto-pass-settled.png")!

func color(_ hex: Int) -> NSColor {
  NSColor(
    srgbRed: CGFloat(hex >> 16) / 255, green: CGFloat(hex >> 8 & 255) / 255,
    blue: CGFloat(hex & 255) / 255, alpha: 1)
}

let forest = color(0x123C2D)
let paper = color(0xFAF6ED)
let orange = color(0xFF7837)
let green = color(0x2B744B)
let butter = color(0xFFF2D6)
let footer = color(0x527A63)

func label(_ text: String, _ size: CGFloat, _ ink: NSColor, _ weight: NSFont.Weight = .black)
  -> NSAttributedString
{
  let system = NSFont.systemFont(ofSize: size, weight: weight)
  let font = NSFont(descriptor: system.fontDescriptor.withDesign(.rounded)!, size: size)!
  return NSAttributedString(string: text, attributes: [.font: font, .foregroundColor: ink])
}

func symbol(_ name: String, _ ink: NSColor, _ x: CGFloat, _ y: CGFloat, _ size: CGFloat) {
  let config = NSImage.SymbolConfiguration(pointSize: size, weight: .semibold)
    .applying(.init(paletteColors: [ink]))
  let image = NSImage(systemSymbolName: name, accessibilityDescription: nil)!
    .withSymbolConfiguration(config)!
  image.draw(
    at: CGPoint(x: x - image.size.width / 2, y: y - image.size.height / 2),
    from: .zero, operation: .sourceOver, fraction: 1)
}

func impressions(_ stamps: Int, _ band: CGRect, poster: Bool) {
  // Wallet crops about 14 points from either side of the poster. Round the
  // visible lower corners into the QR background and keep the seam full width.
  let radius: CGFloat = 20
  let visible = band.insetBy(dx: poster ? 13 : 0, dy: 0)
  (stamps == 6 ? color(0xFFD5B0) : butter).setFill()
  NSBezierPath(roundedRect: visible, xRadius: radius, yRadius: radius).fill()
  band.divided(atDistance: radius, from: .minYEdge).remainder.fill()
  let seam = NSBezierPath()
  seam.move(to: CGPoint(x: band.minX, y: band.maxY))
  seam.line(to: CGPoint(x: band.maxX, y: band.maxY))
  seam.setLineDash([3, 3], count: 2, phase: 0)
  forest.withAlphaComponent(0.4).setStroke()
  seam.stroke()
  let inset: CGFloat = poster ? 27 : 12
  let step = (band.width - 2 * inset) / 6
  let d = min(46, step - 6)
  for i in 0..<6 {
    let x = band.minX + inset + step * (CGFloat(i) + 0.5)
    let y = band.midY
    let slot = CGRect(x: x - d / 2, y: y - d / 2, width: d, height: d)
    if i < stamps {
      seal.draw(in: slot)
    } else if i == 5 {
      orange.setFill()
      NSBezierPath(ovalIn: slot).fill()
      symbol("gift.fill", forest, x, y, d * 0.38)
    } else {
      let circle = NSBezierPath(ovalIn: slot.insetBy(dx: 0.6, dy: 0.6))
      color(0xFFFCF6).setFill()
      circle.fill()
      forest.withAlphaComponent(0.5).setStroke()
      circle.lineWidth = 1.2
      circle.setLineDash([3, 3], count: 2, phase: 0)
      circle.stroke()
      let number = label(String(i + 1), d * 0.30, forest, .bold)
      number.draw(at: CGPoint(x: x - number.size().width / 2, y: y - number.size().height / 2))
    }
  }
}

func draw(_ count: Int, poster: Bool, scale: Int) throws {
  let width = poster ? 358 : 375
  let height = poster ? 448 : 144
  let bitmap = NSBitmapImageRep(
    bitmapDataPlanes: nil, pixelsWide: width * scale, pixelsHigh: height * scale,
    bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
    colorSpaceName: .deviceRGB,
    bytesPerRow: 0, bitsPerPixel: 0)!
  let graphics = NSGraphicsContext(bitmapImageRep: bitmap)!
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = graphics
  defer { NSGraphicsContext.restoreGraphicsState() }
  let ctx = graphics.cgContext
  ctx.scaleBy(x: CGFloat(scale), y: CGFloat(scale))
  graphics.imageInterpolation = .high
  // The storeCard strip shares its background with the native header and QR area.
  (poster ? footer : forest).setFill()
  CGRect(x: 0, y: 0, width: width, height: height).fill()

  // Wallet overlays primaryLogo and the native centered barcode on the poster.
  // Leave their safe areas clear. The storeCard strip sits below its own header.
  // Wallet clips the outer edges of poster artwork. Bleed both colours to the
  // full canvas and inset only the content, leaving the QR quiet zone below.
  let face =
    poster
    ? CGRect(x: 0, y: 249, width: 358, height: 199) : CGRect(x: 0, y: 0, width: 375, height: 144)
  let band = CGRect(x: face.minX, y: face.minY, width: face.width, height: 67)
  let inset: CGFloat = poster ? 27 : 12
  if poster {
    ctx.saveGState()
    ctx.clip(to: face.divided(atDistance: band.height, from: .minYEdge).remainder)
    let gradient = CGGradient(
      colorsSpace: CGColorSpace(name: CGColorSpace.sRGB)!,
      colors: [forest.cgColor, forest.cgColor, green.cgColor] as CFArray, locations: [0, 0.48, 1])!
    ctx.drawLinearGradient(
      gradient, start: CGPoint(x: face.minX, y: face.minY),
      end: CGPoint(x: face.maxX, y: face.maxY), options: [])
    ctx.restoreGState()
  }
  let x = face.minX + inset + (poster ? 2 : 7)
  let baseline = band.maxY + (poster ? 21 : 13)
  let number = label(String(count), poster ? 63 : 51, paper)
  number.draw(at: CGPoint(x: x, y: baseline - (poster ? 15 : 12)))
  label("/ 6", poster ? 32 : 27, orange).draw(
    at: CGPoint(x: x + number.size().width + 6, y: baseline - 7))
  let size: CGFloat = poster ? 86 : 67
  let cx = face.maxX - size * 0.5 - inset - 8
  let cy = (band.maxY + face.maxY) / 2 - (poster ? 19 : 0)
  ctx.saveGState()
  ctx.translateBy(x: cx, y: cy)
  ctx.rotate(by: .pi / 20)
  ctx.setShadow(
    offset: CGSize(width: 0, height: -6), blur: 6,
    color: NSColor.black.withAlphaComponent(0.2).cgColor)
  fruit.draw(in: CGRect(x: -size / 2, y: -size / 2, width: size, height: size))
  ctx.restoreGState()
  symbol("sparkle", paper, cx - size * 0.36, cy + size * 0.4, size * 0.18)
  symbol("sparkle", paper, cx + size * 0.41, cy - size * 0.39, size * 0.14)
  impressions(count, band, poster: poster)
  let slot = poster ? "artwork" : "strip"
  let suffix = (count == 0 ? "" : "-\(count)") + (scale == 1 ? "" : "@\(scale)x")
  try bitmap.representation(using: .png, properties: [:])!.write(
    to: output.appendingPathComponent("sweeto-\(slot)\(suffix).png"))
}

for count in 0...6 {
  for scale in 1...3 {
    for poster in [true, false] {
      try autoreleasepool { try draw(count, poster: poster, scale: scale) }
    }
  }
}
