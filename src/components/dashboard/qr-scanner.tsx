"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Flashlight, FlashlightOff, SwitchCamera } from "lucide-react";
import { cn } from "@/lib/utils";

interface Detector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}

/**
 * The browser's own QR detector where there is one (Chrome on Android), and
 * otherwise the WebAssembly reader from barcode-detector (Safari, Firefox),
 * whose .wasm is served from our domain (src/app/dashboard/scanner).
 */
const createDetector = async (): Promise<Detector> => {
  const Native = (
    globalThis as {
      BarcodeDetector?: {
        new (options: { formats: string[] }): Detector;
        getSupportedFormats(): Promise<string[]>;
      };
    }
  ).BarcodeDetector;
  if (Native) {
    try {
      if ((await Native.getSupportedFormats()).includes("qr_code"))
        return new Native({ formats: ["qr_code"] });
    } catch {
      // Some browsers expose the API without QR support; use the reader below.
    }
  }
  const { BarcodeDetector, ZXING_WASM_VERSION, prepareZXingModule } =
    await import("barcode-detector/ponyfill");
  prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) =>
        path.endsWith(".wasm")
          ? `/dashboard/scanner/zxing_reader.wasm?v=${ZXING_WASM_VERSION}`
          : prefix + path,
    },
  });
  return new BarcodeDetector({ formats: ["qr_code"] });
};

type CameraState = "starting" | "on" | "denied" | "unavailable";

export interface ScannerLabels {
  scanHint: string;
  startCamera: string;
  cameraDenied: string;
  cameraUnavailable: string;
  torchOn: string;
  torchOff: string;
  switchCamera: string;
}

export interface QrScannerProps {
  active: boolean;
  accept: (value: string) => boolean;
  onCode: (value: string) => void;
  labels: ScannerLabels;
}

/**
 * The rear camera with a QR reader. Calls `onCode` with each value that
 * `accept` lets through, while `active`; the camera stays on in between, so
 * the next guest scans straight away.
 */
export const QrScanner = ({ active, accept, onCode, labels }: QrScannerProps) => {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [state, setState] = useState<CameraState>("starting");
  const [cameras, setCameras] = useState<string[]>([]);
  const [cameraIndex, setCameraIndex] = useState<number | null>(null);
  const [torch, setTorch] = useState<{ supported: boolean; on: boolean }>({
    supported: false,
    on: false,
  });
  const [attempt, setAttempt] = useState(0);
  // The last card read: when scanning resumes, the same guest's phone is often
  // still in view, so it's ignored for a few seconds.
  const lastRead = useRef({ value: "", at: 0 });

  // Latest callbacks without restarting the camera when they change.
  const handlers = useRef({ accept, onCode, active });
  useEffect(() => {
    handlers.current = { accept, onCode, active };
  });

  useEffect(() => {
    let cancelled = false;
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setState("unavailable");
      setState("starting");
      try {
        const deviceId = cameraIndex === null ? undefined : cameras[cameraIndex];
        const media = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: deviceId
            ? { deviceId: { exact: deviceId } }
            : {
                facingMode: { ideal: "environment" },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
        });
        if (cancelled) return media.getTracks().forEach((track) => track.stop());
        stream.current = media;
        const element = video.current!;
        element.srcObject = media;
        await element.play().catch(() => {});
        const track = media.getVideoTracks()[0];
        const capabilities = (track.getCapabilities?.() ?? {}) as { torch?: boolean };
        setTorch({ supported: Boolean(capabilities.torch), on: false });
        setState("on");
        // Labels and IDs are only listed once permission is granted.
        const devices = await navigator.mediaDevices.enumerateDevices();
        if (!cancelled)
          setCameras(
            devices
              .filter((device) => device.kind === "videoinput")
              .map((device) => device.deviceId),
          );
      } catch (error) {
        if (!cancelled)
          setState(
            error instanceof DOMException && error.name === "NotAllowedError"
              ? "denied"
              : "unavailable",
          );
      }
    };
    void start();
    return () => {
      cancelled = true;
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
    };
    // `cameras` is read only to pick the chosen one; switching sets cameraIndex.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraIndex, attempt]);

  // Read frames while active, a few times a second, one at a time.
  useEffect(() => {
    if (state !== "on" || !active) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    // The window starts when scanning resumes, not when the card was first read.
    if (lastRead.current.value) lastRead.current.at = Date.now();
    const detector = createDetector();
    const scan = async () => {
      if (stopped) return;
      const element = video.current;
      try {
        if (element && element.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          const found = await (await detector).detect(element);
          const value = found
            .map((code) => code.rawValue.trim())
            .find((raw) => handlers.current.accept(raw));
          const repeat =
            value === lastRead.current.value && Date.now() - lastRead.current.at < 4000;
          if (value && !repeat && handlers.current.active && !stopped) {
            lastRead.current = { value, at: Date.now() };
            navigator.vibrate?.(50);
            handlers.current.onCode(value);
            return;
          }
        }
      } catch {
        // A frame that can't be read; try the next one.
      }
      timer = setTimeout(scan, 150);
    };
    void scan();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [state, active]);

  const toggleTorch = async () => {
    const track = stream.current?.getVideoTracks()[0];
    if (!track) return;
    const on = !torch.on;
    try {
      await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
      setTorch({ supported: true, on });
    } catch {
      setTorch({ supported: false, on: false });
    }
  };

  return (
    <div className="relative aspect-[4/5] max-h-[62dvh] w-full overflow-hidden rounded-[1.75rem] bg-leaf sm:aspect-[4/3]">
      <video
        ref={video}
        playsInline
        muted
        autoPlay
        className={cn("size-full object-cover", state !== "on" && "invisible")}
      />
      {state === "on" ? (
        <>
          {/* Aiming frame. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 grid place-items-center"
          >
            <div className="aspect-square w-[62%] max-w-72 rounded-[1.75rem] shadow-[0_0_0_100vmax_rgb(23_61_43/0.45)] ring-4 ring-white/90" />
          </div>
          <p className="absolute inset-x-4 bottom-4 text-center text-sm font-semibold text-white drop-shadow">
            {labels.scanHint}
          </p>
          <div className="absolute top-3 right-3 flex gap-2">
            {torch.supported ? (
              <button
                type="button"
                onClick={toggleTorch}
                aria-pressed={torch.on}
                aria-label={torch.on ? labels.torchOff : labels.torchOn}
                className="grid size-11 place-items-center rounded-full bg-black/45 text-white outline-none backdrop-blur focus-visible:outline-3 focus-visible:outline-white"
              >
                {torch.on ? (
                  <FlashlightOff aria-hidden="true" className="size-5" />
                ) : (
                  <Flashlight aria-hidden="true" className="size-5" />
                )}
              </button>
            ) : null}
            {cameras.length > 1 ? (
              <button
                type="button"
                onClick={() => setCameraIndex((index) => ((index ?? 0) + 1) % cameras.length)}
                aria-label={labels.switchCamera}
                className="grid size-11 place-items-center rounded-full bg-black/45 text-white outline-none backdrop-blur focus-visible:outline-3 focus-visible:outline-white"
              >
                <SwitchCamera aria-hidden="true" className="size-5" />
              </button>
            ) : null}
          </div>
        </>
      ) : (
        <div className="absolute inset-0 grid place-items-center p-6 text-center text-cream">
          <div className="grid max-w-xs justify-items-center gap-4">
            <Camera
              aria-hidden="true"
              className={cn("size-10", state === "starting" && "animate-pulse")}
            />
            {state === "denied" || state === "unavailable" ? (
              <>
                <p role="alert" className="text-sm leading-relaxed">
                  {state === "denied" ? labels.cameraDenied : labels.cameraUnavailable}
                </p>
                <button
                  type="button"
                  onClick={() => setAttempt((count) => count + 1)}
                  className="rounded-full bg-cream px-4 py-2 text-sm font-semibold text-leaf outline-none focus-visible:outline-3 focus-visible:outline-papaya"
                >
                  {labels.startCamera}
                </button>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
