import IdentityLookup
import QorganCore

/// SMS/MMS filter (IdentityLookup). iOS only calls this for messages from senders
/// who are not in the user's contacts, and only after the user turns QORGAN on in
/// Settings › Apps › Messages › Unknown & Spam. It never sees iMessage, WhatsApp
/// or Telegram content.
///
/// Classification is fully on-device with the bundled rules. There is deliberately
/// no ILMessageFilterExtensionNetworkURL in Info.plist, so message text is never
/// deferred to a server. A message is moved to Junk only on a strong match; anything
/// else is left for the system to deliver normally.
///
/// NOT BUILT in the development environment.
final class MessageFilterExtension: ILMessageFilterExtension {}

extension MessageFilterExtension: ILMessageFilterQueryHandling {
    private static let filter = try? DeviceFilter.bundled()

    func handle(_ queryRequest: ILMessageFilterQueryRequest,
                context: ILMessageFilterExtensionContext,
                completion: @escaping (ILMessageFilterQueryResponse) -> Void) {
        let response = ILMessageFilterQueryResponse()
        if let body = queryRequest.messageBody, let filter = Self.filter, filter.decide(body).junk {
            response.action = .junk
        } else {
            response.action = .none
        }
        completion(response)
    }
}
