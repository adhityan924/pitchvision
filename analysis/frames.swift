import AVFoundation
import ImageIO

let width = 1280, height = 720
guard CommandLine.arguments.count == 2, let count = Int(CommandLine.arguments[1]), (1...150).contains(count) else {
    throw CocoaError(.fileReadInvalidFileName)
}
let movie = AVURLAsset(url: URL(fileURLWithPath: "web/sample.mp4"))
let sampler = AVAssetImageGenerator(asset: movie)
sampler.maximumSize = CGSize(width: width, height: height)
sampler.requestedTimeToleranceBefore = .zero
sampler.requestedTimeToleranceAfter = .zero
let folder = URL(fileURLWithPath: "web/frames", isDirectory: true)
try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)

for index in 0..<count {
    let time = CMTime(value: Int64(index * 6006 + 250), timescale: 30000)
    let (image, actual) = try await sampler.image(at: time)
    guard abs(time.seconds - actual.seconds) < 0.017, image.width == width, image.height == height else {
        throw CocoaError(.fileReadCorruptFile)
    }
    try autoreleasepool {
        let path = folder.appendingPathComponent("\(index).jpg")
        guard let jpeg = CGImageDestinationCreateWithURL(path as CFURL, "public.jpeg" as CFString, 1, nil),
              let canvas = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8,
                                     bytesPerRow: width * 4, space: CGColorSpaceCreateDeviceRGB(),
                                     bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue),
              let bytes = canvas.data else { throw CocoaError(.fileWriteUnknown) }
        CGImageDestinationAddImage(jpeg, image, [kCGImageDestinationLossyCompressionQuality: 0.8] as CFDictionary)
        guard CGImageDestinationFinalize(jpeg) else { throw CocoaError(.fileWriteUnknown) }
        canvas.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
        try FileHandle.standardOutput.write(contentsOf: Data(bytes: bytes, count: width * height * 4))
    }
}
