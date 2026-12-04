import Foundation

/// On-device rules for the SMS filter extension.
///
/// Port of `mobile/ios/reference/device_filter.py`, which is the tested specification.
/// Keep the semantics identical:
/// 1. text = NFKC(text).lowercased() with "ё" folded to "е"
/// 2. a rule matches if any pattern has a match that is not negated (negatable rules
///    only: a negation pattern in the `negationWindow` code points before the match,
///    or inside it, cancels that match)
/// 3. score = sum of matched rule weights
/// 4. junk = score >= threshold and a matched rule is critical or `suspicious_link`
///
/// Message text never leaves the device.
public struct DeviceFilter {
    public struct Decision: Equatable {
        public let junk: Bool
        public let score: Double
        public let matched: [String]
    }

    struct Rule {
        let id: String
        let weight: Double
        let critical: Bool
        let negatable: Bool
        let patterns: [NSRegularExpression]
    }

    private struct Config: Decodable {
        struct RuleConfig: Decodable {
            let id: String, weight: Double, critical: Bool, negatable: Bool, patterns: [String]
        }
        let version: String
        let junk_threshold: Double
        let junk_requires_any_of: [String]
        let negation_window_chars: Int
        let negations: [String]
        let rules: [RuleConfig]
    }

    public let version: String
    let threshold: Double
    let requires: Set<String>
    let negationWindow: Int
    let negations: [NSRegularExpression]
    let rules: [Rule]

    public init(data: Data) throws {
        let c = try JSONDecoder().decode(Config.self, from: data)
        version = c.version
        threshold = c.junk_threshold
        requires = Set(c.junk_requires_any_of)
        negationWindow = c.negation_window_chars
        negations = try c.negations.map { try NSRegularExpression(pattern: $0) }
        rules = try c.rules.map { r in
            Rule(id: r.id, weight: r.weight, critical: r.critical, negatable: r.negatable,
                 patterns: try r.patterns.map { try NSRegularExpression(pattern: $0) })
        }
    }

    /// Loads the rules bundled with QorganCore.
    public static func bundled() throws -> DeviceFilter {
        guard let url = Bundle.module.url(forResource: "filter_rules", withExtension: "json") else {
            throw CocoaError(.fileNoSuchFile)
        }
        return try DeviceFilter(data: Data(contentsOf: url))
    }

    public static func normalize(_ text: String) -> String {
        text.precomposedStringWithCompatibilityMapping.lowercased().replacingOccurrences(of: "ё", with: "е")
    }

    private func negated(_ text: String, _ match: Range<String.Index>) -> Bool {
        let scalars = text.unicodeScalars
        let before = scalars.distance(from: scalars.startIndex, to: match.lowerBound)
        let start = scalars.index(match.lowerBound, offsetBy: -min(negationWindow, before))
        let ctx = String(scalars[start..<match.upperBound])
        let range = NSRange(ctx.startIndex..<ctx.endIndex, in: ctx)
        return negations.contains { $0.firstMatch(in: ctx, range: range) != nil }
    }

    public func decide(_ raw: String) -> Decision {
        let text = Self.normalize(raw)
        let full = NSRange(text.startIndex..<text.endIndex, in: text)
        var matched: [String] = []
        var score = 0.0
        var gate = false
        for rule in rules {
            let hit = rule.patterns.contains { re in
                re.matches(in: text, range: full).contains { m in
                    guard let r = Range(m.range, in: text) else { return false }
                    return !(rule.negatable && negated(text, r))
                }
            }
            if hit {
                matched.append(rule.id)
                score += rule.weight
                gate = gate || (rule.critical && requires.contains("critical")) || requires.contains(rule.id)
            }
        }
        score = (score * 10_000).rounded() / 10_000
        return Decision(junk: score >= threshold && gate, score: score, matched: matched)
    }
}
