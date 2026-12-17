import { CameraIcon, CameraOffIcon, LoaderCircleIcon, RotateCwIcon, XIcon } from "lucide-react"
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { Message } from "@/components/Page"
import { Button } from "@/components/ui/button"
import { FullScreen, FullScreenClose } from "@/components/ui/sheet"

/** The longer side of the image we search for a code. Larger only makes it slower. */
const SCAN_SIZE = 640

type Status = "waiting" | "scanning" | "blocked" | "unavailable"

/** Shows the camera and reports the text of each QR code it sees. */
export function QrScanner({
  open,
  onOpenChange,
  onScan,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onScan: (text: string) => void
}) {
  // A new key starts the camera again from the beginning.
  const [attempt, setAttempt] = useState(0)
  return (
    <FullScreen open={open} onOpenChange={onOpenChange} title="Scan QR code">
      <Camera key={attempt} onScan={onScan} onRetry={() => setAttempt(attempt + 1)} />
    </FullScreen>
  )
}

function Camera({ onScan, onRetry }: { onScan: (text: string) => void; onRetry: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [status, setStatus] = useState<Status>("waiting")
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
        setStatus("unavailable")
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
      setStatus("scanning")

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
      const blocked = error instanceof DOMException && error.name === "NotAllowedError"
      setStatus(blocked ? "blocked" : "unavailable")
    })
    return stop
  }, [])

  const scanning = status === "scanning"
  return (
    <>
      {/* Always there, because the camera needs somewhere to play. */}
      <video
        ref={videoRef}
        muted
        playsInline
        className={`absolute inset-0 size-full bg-black object-cover ${scanning ? "" : "invisible"}`}
      />
      <div className="relative flex flex-1 flex-col px-5 pb-9">
        <header className="-mx-3 grid grid-cols-[44px_1fr_44px] items-center py-3">
          <FullScreenClose asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Close"
              className={
                scanning
                  ? "bg-black/55 text-white hover:bg-black/75 hover:text-white"
                  : "text-foreground"
              }
            >
              <XIcon className="size-[22px]" />
            </Button>
          </FullScreenClose>
          {!scanning && <span className="text-center text-[17px] font-semibold">Scan QR code</span>}
        </header>

        {scanning ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-6">
            <div className="aspect-square w-full max-w-64 rounded-sheet border-3 border-white/90 shadow-[0_0_0_100vmax_rgb(0_0_0/0.35)]" />
            <p className="relative rounded-full bg-black/65 px-4 py-2 text-sm font-medium text-white">
              Point at your friend’s QR code
            </p>
          </div>
        ) : (
          <CameraMessage status={status} />
        )}

        <div className="relative flex flex-col gap-2">
          {(status === "blocked" || status === "unavailable") && (
            <Button size="lg" onClick={onRetry}>
              <RotateCwIcon />
              Try again
            </Button>
          )}
          <FullScreenClose asChild>
            <Button
              variant="outline"
              size="lg"
              className={
                scanning
                  ? "border-white/30 bg-black/50 text-white hover:bg-black/70 hover:text-white"
                  : ""
              }
            >
              Type the code instead
            </Button>
          </FullScreenClose>
        </div>
      </div>
    </>
  )
}

function CameraMessage({ status }: { status: Exclude<Status, "scanning"> }) {
  const picture = (
    <div className="flex size-20 items-center justify-center rounded-full bg-muted [&_svg]:size-8">
      {status === "waiting" ? <CameraIcon /> : <CameraOffIcon />}
    </div>
  )
  if (status === "waiting") {
    return (
      <Message picture={picture} title="Allow camera access">
        Your browser will ask to use the camera. Settle only uses it to read the code.
        <span className="mt-4 flex items-center justify-center gap-2 text-sm">
          <LoaderCircleIcon className="size-4 animate-spin" />
          Waiting for your answer…
        </span>
      </Message>
    )
  }
  return status === "blocked" ? (
    <Message picture={picture} title="Camera access is blocked">
      Allow it in your browser settings, then try again.
    </Message>
  ) : (
    <Message picture={picture} title="Could not start the camera">
      Type your friend’s code instead.
    </Message>
  )
}
