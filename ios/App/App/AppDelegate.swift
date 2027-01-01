import BackgroundTasks
import SohbaKit
import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    private static let refill = "com.mohamedatefdesign.sohba.refill"

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        AdhanCenter.shared.start()
        // iOS holds a few days of adhans: when it gives the app a moment in the
        // background, the stored plan fills the window again
        BGTaskScheduler.shared.register(forTaskWithIdentifier: Self.refill, using: nil) { task in
            Self.askForRefill()
            let work = Task {
                await AdhanScheduler.shared.arm()
                task.setTaskCompleted(success: !Task.isCancelled)
            }
            task.expirationHandler = { work.cancel() }
        }
        return true
    }

    static func askForRefill() {
        let ask = BGAppRefreshTaskRequest(identifier: refill)
        ask.earliestBeginDate = Date(timeIntervalSinceNow: 12 * 3600)
        try? BGTaskScheduler.shared.submit(ask)
    }

    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: nil, sessionRole: session.role)
        configuration.delegateClass = SceneDelegate.self
        return configuration
    }
}
