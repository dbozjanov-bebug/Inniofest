import Foundation

public enum CheckOutcome: Equatable {
    case done(Analysis)
    /// `code` is the API error code, or "network" / "bad_response".
    case failed(code: String, httpStatus: Int?)
}

/// Anonymous client for the QORGAN analysis API: no account, no cookies, history off.
public struct QorganClient {
    let base: URL
    let session: URLSession

    public init(baseURL: URL, session: URLSession? = nil) throws {
        let devHosts: Set<String> = ["127.0.0.1", "localhost"]
        guard baseURL.scheme == "https" || (baseURL.scheme == "http" && devHosts.contains(baseURL.host ?? "")) else {
            throw URLError(.secureConnectionFailed)
        }
        base = baseURL
        if let session { self.session = session } else {
            let cfg = URLSessionConfiguration.ephemeral // no cookies, cache or credentials persisted
            cfg.timeoutIntervalForRequest = 30
            cfg.httpCookieAcceptPolicy = .never
            self.session = URLSession(configuration: cfg)
        }
    }

    public func check(_ payload: SharePayload, lang: Lang, channel: String = "other") async -> CheckOutcome {
        switch payload {
        case .text(let text):
            return await postJSON("api/v1/analyze/text",
                                  ["text": text, "lang": lang.rawValue, "channel": channel, "save_to_history": false])
        case .link(let url):
            return await postJSON("api/v1/analyze/url", ["url": url, "lang": lang.rawValue, "save_to_history": false])
        case .image(let data, let mime):
            let boundary = "qorgan-\(UUID().uuidString)"
            var body = Data()
            func field(_ name: String, _ value: String) {
                body.append("--\(boundary)\r\nContent-Disposition: form-data; name=\"\(name)\"\r\n\r\n\(value)\r\n".data(using: .utf8)!)
            }
            field("lang", lang.rawValue); field("channel", channel); field("save_to_history", "false")
            let ext = mime.split(separator: "/").last.map(String.init) ?? "png"
            body.append("--\(boundary)\r\nContent-Disposition: form-data; name=\"file\"; filename=\"shared.\(ext)\"\r\nContent-Type: \(mime)\r\n\r\n".data(using: .utf8)!)
            body.append(data)
            body.append("\r\n--\(boundary)--\r\n".data(using: .utf8)!)
            return await send("api/v1/analyze/image", contentType: "multipart/form-data; boundary=\(boundary)", body: body)
        }
    }

    private func postJSON(_ path: String, _ obj: [String: Any]) async -> CheckOutcome {
        guard let body = try? JSONSerialization.data(withJSONObject: obj) else { return .failed(code: "bad_request", httpStatus: nil) }
        return await send(path, contentType: "application/json", body: body)
    }

    private func send(_ path: String, contentType: String, body: Data) async -> CheckOutcome {
        var req = URLRequest(url: base.appendingPathComponent(path))
        req.httpMethod = "POST"
        req.setValue(contentType, forHTTPHeaderField: "Content-Type")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        req.httpBody = body
        let data: Data, response: URLResponse
        do { (data, response) = try await session.data(for: req) } catch { return .failed(code: "network", httpStatus: nil) }
        guard let http = response as? HTTPURLResponse else { return .failed(code: "network", httpStatus: nil) }
        guard (200..<300).contains(http.statusCode) else {
            let detail = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["detail"] as? String
            return .failed(code: detail ?? "http_error", httpStatus: http.statusCode)
        }
        guard let a = try? JSONDecoder().decode(Analysis.self, from: data) else {
            return .failed(code: "bad_response", httpStatus: http.statusCode)
        }
        return .done(a)
    }
}
