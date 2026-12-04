import Foundation

/// What the user explicitly shared with QORGAN. QORGAN cannot read Messages,
/// WhatsApp or Telegram on its own; it only sees what is shared to it.
public enum SharePayload: Equatable {
    case text(String)
    case link(String)
    case image(Data, mimeType: String)
}

public enum ShareRejection: String, Error { case empty = "EMPTY", unsupportedType = "UNSUPPORTED_TYPE", imageTooLarge = "IMAGE_TOO_LARGE" }

public struct ShareParsed: Equatable {
    public let payload: SharePayload
    public let truncated: Bool
}

/// Same rules as the Android ShareParser (mobile/android/core), which is unit-tested.
public enum ShareParser {
    public static let maxTextChars = 8000
    public static let maxImageBytes = 8 * 1024 * 1024
    static let allowedImageTypes: Set<String> = ["image/png", "image/jpeg", "image/webp"]
    static let singleURL = try! NSRegularExpression(
        pattern: #"^(https?://)?([\p{L}\p{N}-]+\.)+[\p{L}]{2,}(:\d{1,5})?(/\S*)?$"#, options: [.caseInsensitive])

    public static func fromText(_ text: String?, subject: String? = nil) -> Result<ShareParsed, ShareRejection> {
        let body = (text ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let subj = (subject ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let combined: String
        if body.isEmpty { combined = subj }
        else if subj.isEmpty || body.contains(subj) { combined = body }
        else { combined = "\(subj)\n\(body)" }
        if combined.isEmpty { return .failure(.empty) }
        let range = NSRange(combined.startIndex..<combined.endIndex, in: combined)
        if combined.rangeOfCharacter(from: .whitespacesAndNewlines) == nil,
           singleURL.firstMatch(in: combined, range: range) != nil {
            return .success(ShareParsed(payload: .link(combined), truncated: false))
        }
        let scalars = combined.unicodeScalars
        if scalars.count <= maxTextChars { return .success(ShareParsed(payload: .text(combined), truncated: false)) }
        // Cut on a code point boundary, as on Android.
        let end = scalars.index(scalars.startIndex, offsetBy: maxTextChars)
        return .success(ShareParsed(payload: .text(String(scalars[scalars.startIndex..<end])), truncated: true))
    }

    public static func fromImage(_ data: Data?, mimeType: String?) -> Result<ShareParsed, ShareRejection> {
        let type = mimeType?.lowercased().split(separator: ";").first.map { $0.trimmingCharacters(in: .whitespaces) }
        guard let type, allowedImageTypes.contains(type) else { return .failure(.unsupportedType) }
        guard let data, !data.isEmpty else { return .failure(.empty) }
        guard data.count <= maxImageBytes else { return .failure(.imageTooLarge) }
        return .success(ShareParsed(payload: .image(data, mimeType: type), truncated: false))
    }
}
