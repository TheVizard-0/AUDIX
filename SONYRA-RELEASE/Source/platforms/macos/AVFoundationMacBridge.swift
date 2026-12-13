import AVFoundation
import AVKit

/// Native macOS AVFoundation (VideoToolbox hardware-accelerated) video playback bridge for SONYRA.
@objc public final class SonyraMacVideoBridge: NSObject {
    private var player: AVPlayer?

    @objc public func openLocalVideo(path: String, resumeSeconds: Double) {
        let url = URL(fileURLWithPath: path)
        let playerItem = AVPlayerItem(url: url)
        let avPlayer = AVPlayer(playerItem: playerItem)
        if resumeSeconds > 0 {
            avPlayer.seek(to: CMTime(seconds: resumeSeconds, preferredTimescale: 600))
        }
        self.player = avPlayer
        avPlayer.play()
    }

    @objc public func setRate(_ rate: Float) {
        player?.rate = max(0.25, min(2.5, rate))
    }

    @objc public func stop() {
        player?.pause()
        player = nil
    }
}
