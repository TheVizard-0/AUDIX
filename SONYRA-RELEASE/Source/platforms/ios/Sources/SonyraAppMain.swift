import UIKit

@main
final class SonyraAppDelegate: UIResponder, UIApplicationDelegate {
    private let audioBridge = SonyraAVFoundationBridge()

    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        try? audioBridge.configureOfflineAudioSession()
        sonyra_ios_start()
        return true
    }
}
