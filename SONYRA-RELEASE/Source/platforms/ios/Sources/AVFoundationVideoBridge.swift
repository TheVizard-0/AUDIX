import AVFoundation
import AVKit
import MediaPlayer

/// Native iOS AVFoundation / AVPlayer & background AVAudioSession bridge for SONYRA.
@objc public final class SonyraAVFoundationBridge: NSObject {
    private var player: AVPlayer?
    private var pipController: AVPictureInPictureController?

    @objc public func configureOfflineAudioSession() throws {
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playback, mode: .default, options: [])
        try session.setActive(true)
    }

    @objc public func openLocalVideo(filePath: String, resumeSec: Double) {
        let url = URL(fileURLWithPath: filePath)
        let item = AVPlayerItem(url: url)
        let avPlayer = AVPlayer(playerItem: item)
        if resumeSec > 0 {
            avPlayer.seek(to: CMTime(seconds: resumeSec, preferredTimescale: 600))
        }
        self.player = avPlayer
        avPlayer.play()
    }

    @objc public func setPlaybackSpeed(_ rate: Float) {
        player?.rate = max(0.25, min(2.5, rate))
    }

    @objc public func attachPictureInPicture(layer: AVPlayerLayer) {
        if AVPictureInPictureController.isPictureInPictureSupported() {
            pipController = AVPictureInPictureController(playerLayer: layer)
        }
    }

    @objc public func startPictureInPicture() {
        pipController?.startPictureInPicture()
    }
}
