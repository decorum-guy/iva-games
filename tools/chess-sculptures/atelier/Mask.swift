import AppKit
import CoreImage
import Vision
let input = URL(fileURLWithPath: CommandLine.arguments[1])
let output = URL(fileURLWithPath: CommandLine.arguments[2])
let handler = VNImageRequestHandler(url: input)
let request = VNGenerateForegroundInstanceMaskRequest()
try handler.perform([request])
guard let observation = request.results?.first else { exit(3) }
let mask = try observation.generateScaledMaskForImage(forInstances: observation.allInstances, from: handler)
let ci = CIImage(cvPixelBuffer: mask)
let context = CIContext()
try context.writePNGRepresentation(of: ci, to: output, format: .L8, colorSpace: CGColorSpaceCreateDeviceGray())
print(observation.allInstances.count)
