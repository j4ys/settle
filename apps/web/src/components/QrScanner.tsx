import { useEffect, useEffectEvent, useRef, useState } from "react"

/** The longer side of the image we search for a code. Larger only makes it slower. */
const SCAN_SIZE = 640

/** Shows the camera and reports the text of each QR code it sees. */
export function QrScanner({ onScan }: { onScan: (text: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [problem, setProblem] = useState<string>()
  const report = useEffectEvent(onScan)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    let stopped = false
    let stream: MediaStream | undefined
    let timer: number | undefined

    const start = async () => {
      // Browsers hide the camera from pages that are not served over HTTPS.
      if (!navigator.mediaDevices) {
        setProblem("This browser does not allow camera access here.")
        return
      }
      const [{ default: jsQR }, camera] = await Promise.all([
        import("jsqr"),
        navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }),
      ])
      stream = camera
      if (stopped) return stop()
      video.srcObject = camera
      await video.play()

      const canvas = document.createElement("canvas")
      const context = canvas.getContext("2d", { willReadFrequently: true })
      if (!context) throw new Error("This browser has no canvas support")

      const scan = () => {
        if (stopped) return
        const scale = Math.min(1, SCAN_SIZE / Math.max(video.videoWidth, video.videoHeight, 1))
        canvas.width = Math.round(video.videoWidth * scale)
        canvas.height = Math.round(video.videoHeight * scale)
        if (canvas.width > 0 && canvas.height > 0) {
          context.drawImage(video, 0, 0, canvas.width, canvas.height)
          const image = context.getImageData(0, 0, canvas.width, canvas.height)
          const code = jsQR(image.data, image.width, image.height)
          if (code) report(code.data)
        }
        timer = window.setTimeout(scan, 150)
      }
      scan()
    }

    const stop = () => {
      stopped = true
      window.clearTimeout(timer)
      for (const track of stream?.getTracks() ?? []) track.stop()
    }

    start().catch((error: unknown) => {
      if (stopped) return
      const denied = error instanceof DOMException && error.name === "NotAllowedError"
      setProblem(
        denied
          ? "Camera access is blocked. Allow it in your browser settings, then try again."
          : "Could not start the camera.",
      )
    })
    return stop
  }, [])

  if (problem !== undefined) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {problem}
      </p>
    )
  }
  return (
    <video
      ref={videoRef}
      muted
      playsInline
      className="aspect-square w-full rounded-lg bg-muted object-cover"
    />
  )
}
