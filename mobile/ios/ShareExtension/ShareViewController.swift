import QorganCore
import SwiftUI
import UIKit
import UniformTypeIdentifiers

/// Share Extension: appears in the iOS share sheet for text, links and screenshots.
/// Sends the shared item to the QORGAN API anonymously (history off) and shows the
/// verdict. Nothing is stored. NOT BUILT in the development environment.
final class ShareViewController: UIViewController {
    private let model = ShareModel()

    override func viewDidLoad() {
        super.viewDidLoad()
        let host = UIHostingController(rootView: ShareView(model: model, close: { [weak self] in
            self?.extensionContext?.completeRequest(returningItems: nil)
        }))
        addChild(host)
        host.view.frame = view.bounds
        host.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(host.view)
        host.didMove(toParent: self)
        Task { await model.run(items: extensionContext?.inputItems as? [NSExtensionItem] ?? []) }
    }
}

@MainActor
final class ShareModel: ObservableObject {
    enum State { case working, done(Analysis, truncated: Bool), failed(String) }
    @Published var state: State = .working
    let lang = Lang()

    func run(items: [NSExtensionItem]) async {
        let parsed = await Self.extract(items)
        switch parsed {
        case .failure(let r): state = .failed(Copy.error(r.rawValue, lang))
        case .success(let p):
            guard let base = Bundle.main.object(forInfoDictionaryKey: "QorganAPIBaseURL") as? String,
                  let url = URL(string: base), let client = try? QorganClient(baseURL: url) else {
                state = .failed(Copy.error("config", lang)); return
            }
            switch await client.check(p.payload, lang: lang) {
            case .done(let a): state = .done(a, truncated: p.truncated)
            case .failed(let code, _): state = .failed(Copy.error(code, lang))
            }
        }
    }

    /// Prefers an image, then a URL, then plain text.
    static func extract(_ items: [NSExtensionItem]) async -> Result<ShareParsed, ShareRejection> {
        let providers = items.flatMap { $0.attachments ?? [] }
        for type in [UTType.png, .jpeg, .webP] {
            if let p = providers.first(where: { $0.hasItemConformingToTypeIdentifier(type.identifier) }) {
                let data = try? await p.loadDataRepresentation(for: type)
                return ShareParser.fromImage(data, mimeType: type.preferredMIMEType)
            }
        }
        if let p = providers.first(where: { $0.hasItemConformingToTypeIdentifier(UTType.url.identifier) }),
           let url = try? await p.loadItem(forTypeIdentifier: UTType.url.identifier) as? URL {
            return ShareParser.fromText(url.absoluteString)
        }
        if let p = providers.first(where: { $0.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) }),
           let text = try? await p.loadItem(forTypeIdentifier: UTType.plainText.identifier) as? String {
            return ShareParser.fromText(text, subject: items.first?.attributedContentText?.string)
        }
        return .failure(.unsupportedType)
    }
}

extension NSItemProvider {
    func loadDataRepresentation(for type: UTType) async throws -> Data {
        try await withCheckedThrowingContinuation { cont in
            _ = loadDataRepresentation(forTypeIdentifier: type.identifier) { data, error in
                if let data { cont.resume(returning: data) } else { cont.resume(throwing: error ?? CocoaError(.fileReadUnknown)) }
            }
        }
    }
}

struct ShareView: View {
    @ObservedObject var model: ShareModel
    let close: () -> Void

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    switch model.state {
                    case .working: ProgressView().frame(maxWidth: .infinity)
                    case .failed(let msg): Text(msg).font(.body)
                    case .done(let a, let truncated): result(a, truncated)
                    }
                }.padding(20)
            }
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("OK", action: close) } }
        }
    }

    @ViewBuilder private func result(_ a: Analysis, _ truncated: Bool) -> some View {
        let lang = model.lang
        VStack(alignment: .leading, spacing: 6) {
            Text(Copy.headline(a.verdict, lang)).font(.largeTitle.bold()).foregroundStyle(color(a.verdict))
                .accessibilityAddTraits(.isHeader)
            if let c = a.categoryLabel { Text(c).font(.headline) }
            Text(a.uncertainty.text).font(.subheadline)
            Text("\(a.riskIndex)/100 — \(Copy.riskNote(lang))").font(.footnote).foregroundStyle(.secondary)
            if a.verdict == .noObviousThreatIndicators { Text(Copy.noKnownSignsCaveat(lang)).font(.callout) }
        }
        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
        .background(color(a.verdict).opacity(0.12), in: RoundedRectangle(cornerRadius: 10))
        ForEach(Array(a.reasons.enumerated()), id: \.offset) { i, r in
            VStack(alignment: .leading) {
                Text("\(i + 1). \(r.title)").font(.headline)
                if let why = r.why { Text(why).font(.subheadline).foregroundStyle(.secondary) }
            }
        }
        ForEach(Array(a.actions.enumerated()), id: \.offset) { i, s in Text("\(i + 1). \(s)") }
        ForEach(Array(a.contacts.enumerated()), id: \.offset) { _, c in
            VStack(alignment: .leading) {
                Text(c.organization.pick(lang) + (c.kind == "instruction" ? "" : " \(c.value)")).font(.headline)
                if let p = c.purpose { Text(p.pick(lang)).font(.subheadline) }
            }
        }
    }

    private func color(_ v: Verdict) -> Color {
        switch v {
        case .dangerous: return Color(red: 0.647, green: 0.165, blue: 0.129)          // #a52a21
        case .suspicious: return Color(red: 0.541, green: 0.365, blue: 0.047)         // #8a5d0c
        case .noObviousThreatIndicators: return Color(red: 0.184, green: 0.420, blue: 0.369) // #2f6b5e
        case .insufficientInformation: return Color(red: 0.353, green: 0.400, blue: 0.439)   // #5a6670
        }
    }
}
