#if os(iOS)
import AVFoundation
import MediaPlayer

/// The whole adhan, from the app's own recordings. It sounds in silent mode, and
/// goes on with the screen locked. A call ends it: it does not come back later.
@MainActor
public final class AdhanPlayer: NSObject {
    public struct Playing: Equatable, Sendable {
        public let prayer: String
        public let voiceName: String
    }

    public static let shared = AdhanPlayer()

    public private(set) var playing: Playing?
    public var onChange: ((Playing?) -> Void)?
    private var player: AVAudioPlayer?
    private var stopCommand: Any?

    override private init() {
        super.init()
        NotificationCenter.default.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { note in
            let began = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt == AVAudioSession.InterruptionType.began.rawValue
            if began { MainActor.assumeIsolated { AdhanPlayer.shared.stop() } }
        }
    }

    public func play(voice: String, voiceName: String, prayer: String) {
        stop()
        // the name only: never a path out of the folder
        let file = (voice as NSString).lastPathComponent
        guard let url = Bundle.main.url(forResource: file, withExtension: "mp3", subdirectory: "public/audio/adhan") else { return }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .default)
            try session.setActive(true)
            let p = try AVAudioPlayer(contentsOf: url)
            p.delegate = self
            guard p.play() else { return release() }
            player = p
        } catch {
            return release()
        }
        playing = Playing(prayer: prayer, voiceName: voiceName)
        let commands = MPRemoteCommandCenter.shared()
        let stopNow: (MPRemoteCommandEvent) -> MPRemoteCommandHandlerStatus = { _ in
            MainActor.assumeIsolated { AdhanPlayer.shared.stop() }
            return .success
        }
        stopCommand = commands.pauseCommand.addTarget(handler: stopNow)
        MPNowPlayingInfoCenter.default().nowPlayingInfo = [
            MPMediaItemPropertyTitle: "أذان \(AdhanText.prayer(prayer))",
            MPMediaItemPropertyArtist: voiceName,
            MPMediaItemPropertyPlaybackDuration: player?.duration ?? 0,
            MPNowPlayingInfoPropertyElapsedPlaybackTime: 0,
            MPNowPlayingInfoPropertyPlaybackRate: 1,
        ]
        onChange?(playing)
    }

    public func stop() {
        guard player != nil else { return }
        player?.stop()
        release()
    }

    private func release() {
        player = nil
        if let stopCommand { MPRemoteCommandCenter.shared().pauseCommand.removeTarget(stopCommand) }
        stopCommand = nil
        MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        guard playing != nil else { return }
        playing = nil
        onChange?(nil)
    }
}

extension AdhanPlayer: AVAudioPlayerDelegate {
    nonisolated public func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        Task { @MainActor in self.stop() }
    }
}
#endif
