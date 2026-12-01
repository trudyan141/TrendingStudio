import Foundation
import Vision

struct OcrItem: Codable {
    let id: String
    let path: String
}

struct OcrBox: Codable {
    let text: String
    let confidence: Float
    let x: Double
    let y: Double      // top-down normalized [0..1] relative to the input image
    let w: Double
    let h: Double
}

struct OcrResult: Codable {
    let id: String
    let boxes: [OcrBox]
    let error: String?
}

func runOcr(imagePath: String, languages: [String]) -> ([OcrBox], String?) {
    let url = URL(fileURLWithPath: imagePath)
    var results: [OcrBox] = []
    var errMsg: String? = nil

    let request = VNRecognizeTextRequest { req, err in
        if let err = err {
            errMsg = err.localizedDescription
            return
        }
        guard let obs = req.results as? [VNRecognizedTextObservation] else { return }
        for o in obs {
            guard let top = o.topCandidates(1).first else { continue }
            let bb = o.boundingBox // Vision bottom-left origin
            let topY = max(0.0, min(1.0, 1.0 - (bb.origin.y + bb.size.height)))
            results.append(OcrBox(
                text: top.string,
                confidence: top.confidence,
                x: Double(bb.origin.x),
                y: Double(topY),
                w: Double(bb.size.width),
                h: Double(bb.size.height)
            ))
        }
    }
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true
    request.recognitionLanguages = languages

    let handler = VNImageRequestHandler(url: url, options: [:])
    do {
        try handler.perform([request])
    } catch {
        return ([], error.localizedDescription)
    }

    results.sort { a, b in
        if abs(a.y - b.y) > 0.04 { return a.y < b.y }
        return a.x < b.x
    }
    return (results, errMsg)
}

func main() {
    let args = CommandLine.arguments
    guard args.count >= 2 else {
        fputs("Usage: macos_ocr <manifest.json> [langs_csv]\n", stderr)
        exit(2)
    }
    let manifestPath = args[1]
    let langsCsv = args.count >= 3 ? args[2] : "zh-Hans,zh-Hant,en-US,ja-JP,ko-KR,vi-VN"
    let langs = langsCsv.split(separator: ",").map { String($0).trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }

    guard let data = FileManager.default.contents(atPath: manifestPath),
          let items = try? JSONDecoder().decode([OcrItem].self, from: data) else {
        fputs("Failed to parse manifest JSON\n", stderr)
        exit(2)
    }

    var out: [OcrResult] = []
    out.reserveCapacity(items.count)
    for item in items {
        let (boxes, err) = runOcr(imagePath: item.path, languages: langs)
        out.append(OcrResult(id: item.id, boxes: boxes, error: err))
    }

    let encoder = JSONEncoder()
    if let json = try? encoder.encode(out), let str = String(data: json, encoding: .utf8) {
        print(str)
    } else {
        fputs("Failed to encode JSON\n", stderr)
        exit(1)
    }
}

main()
