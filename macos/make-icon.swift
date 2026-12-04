import AppKit

let out = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "/tmp/myuzik-icon.png"
let size = 1024
let image = NSImage(size: NSSize(width: size, height: size))
image.lockFocus()
NSColor.black.setFill()
NSRect(x: 0, y: 0, width: size, height: size).fill()
let text = "M" as NSString
let font = NSFont.systemFont(ofSize: 640, weight: .bold)
let attrs: [NSAttributedString.Key: Any] = [
    .font: font,
    .foregroundColor: NSColor.white,
]
let bounds = text.size(withAttributes: attrs)
text.draw(
    at: NSPoint(x: (CGFloat(size) - bounds.width) / 2, y: (CGFloat(size) - bounds.height) / 2 - 36),
    withAttributes: attrs
)
image.unlockFocus()

guard let tiff = image.tiffRepresentation,
      let rep = NSBitmapImageRep(data: tiff),
      let png = rep.representation(using: .png, properties: [:]) else {
    fputs("could not draw the icon\n", stderr)
    exit(1)
}
try png.write(to: URL(fileURLWithPath: out))
