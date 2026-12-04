import Foundation

public enum Lang: String, Codable, CaseIterable {
    case kk, ru, en

    /// Maps a device language to a supported one; anything else falls back to Russian.
    public init(locale: Locale = .current) {
        switch locale.language.languageCode?.identifier {
        case "kk": self = .kk
        case "en": self = .en
        default: self = .ru
        }
    }
}

/// Must match backend app/detection/pipeline.py VERDICTS.
public enum Verdict: String, Codable, CaseIterable {
    case dangerous = "DANGEROUS"
    case suspicious = "SUSPICIOUS"
    case insufficientInformation = "INSUFFICIENT_INFORMATION"
    case noObviousThreatIndicators = "NO_OBVIOUS_THREAT_INDICATORS"
}

public struct L10n: Codable, Equatable {
    public var en = "", ru = "", kk = ""
    public init(_ en: String, _ ru: String, _ kk: String) { self.en = en; self.ru = ru; self.kk = kk }
    public func pick(_ lang: Lang) -> String {
        let s: String
        switch lang { case .kk: s = kk; case .ru: s = ru; case .en: s = en }
        return s.isEmpty ? en : s
    }
}

public struct Reason: Codable, Equatable {
    public let signal: String
    public let title: String
    public let why: String?
}

public struct Uncertainty: Codable, Equatable {
    public let level: String
    public let text: String
}

public struct Contact: Codable, Equatable {
    public let kind: String
    public let value: String
    public let organization: L10n
    public let purpose: L10n?
    public let sourceURL: String?

    enum CodingKeys: String, CodingKey { case kind, value, organization, purpose, sourceURL = "source_url" }
}

public struct Analysis: Codable, Equatable {
    public let analysisID: String
    public let verdict: Verdict
    public let verdictLabel: String
    public let riskIndex: Int
    public let categoryLabel: String?
    public let reasons: [Reason]
    public let actions: [String]
    public let contacts: [Contact]
    public let uncertainty: Uncertainty

    enum CodingKeys: String, CodingKey {
        case analysisID = "analysis_id", verdict, verdictLabel = "verdict_label", riskIndex = "risk_index"
        case categoryLabel = "category_label", reasons, actions, contacts, uncertainty
    }
}
