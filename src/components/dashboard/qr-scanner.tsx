"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Flashlight, FlashlightOff, SwitchCamera } from "lucide-react";
import { createScanGate, cardQrPattern } from "@/merchant/counter";
import { cn } from "@/lib/utils";

interface Detector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}

/**
 * The browser's own QR detector where there is one (Chrome on Android), and
 * otherwise the WebAssembly reader from barcode-detector (Safari, Firefox),
 * whose .wasm is served from our domain (src/app/dashboard/scanner).
 */
const createDetector = async (fallback = false): Promise<Detector> => {
  const Native = (
    globalThis as {
      BarcodeDetector?: {
        new (options: { formats: string[] }): Detector;
        getSupportedFormats(): Promise<string[]>;
      };
    }
  ).BarcodeDetector;
  if (!fallback && Native) {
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
  wrongQr: string;
  heldQr: string;
  startCamera: string;
  cameraDenied: string;
  cameraUnavailable: string;
  torchOn: string;
  torchOff: string;
  switchCamera: string;
}

export interface QrScannerProps {
  active: boolean;
  enabled: boolean;
  onCode: (value: string) => void;
  labels: ScannerLabels;
}

/**
 * The rear camera with a QR reader. Calls `onCode` with each value that
 * `accept` lets through, while `active`; the camera stays on in between, so
 * the next guest scans straight away.
 */
export const QrScanner = ({ active, enabled, onCode, labels }: QrScannerProps) => {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [state, setState] = useState<CameraState>("starting");
  const [cameras, setCameras] = useState<string[]>([]);
  const [cameraId, setCameraId] = useState<string>();
  const [selected, setSelected] = useState<string>();
  const [hint, setHint] = useState<"scanHint" | "wrongQr" | "heldQr">("scanHint");
  const [foreground, setForeground] = useState(true);
  const [torch, setTorch] = useState({ supported: false, on: false });
  const [attempt, setAttempt] = useState(0);
  const [gate] = useState(() => createScanGate());
  const handlers = useRef({ onCode, active });
  useEffect(() => {
    handlers.current = { onCode, active };
  });

  useEffect(() => {
    const visibility = () => setForeground(document.visibilityState === "visible");
    visibility();
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, []);

  useEffect(() => {
    if (!enabled || !foreground) return;
    let cancelled = false;
    const element = video.current!;
    const release = () => {
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
      element.srcObject = null;
    };
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setState("unavailable");
      setState("starting");
      try {
        const media = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: cameraId
            ? { deviceId: { exact: cameraId } }
            : {
                facingMode: { ideal: "environment" },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
        });
        if (cancelled) return media.getTracks().forEach((track) => track.stop());
        stream.current = media;
        element.srcObject = media;
        await element.play();
        if (cancelled) return;
        const track = media.getVideoTracks()[0];
        track.onended = () => {
          if (!cancelled) setState("unavailable");
        };
        setSelected(track.getSettings?.().deviceId);
        const capabilities = (track.getCapabilities?.() ?? {}) as { torch?: boolean };
        setTorch({ supported: Boolean(capabilities.torch), on: false });
        setState("on");
        const devices = await navigator.mediaDevices.enumerateDevices?.().catch(() => []);
        if (!cancelled)
          setCameras(
            (devices ?? [])
              .filter((device) => device.kind === "videoinput")
              .map((device) => device.deviceId),
          );
      } catch (error) {
        if (cancelled) return;
        release();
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
      release();
    };
  }, [cameraId, attempt, enabled, foreground]);

  // Keep the stream warm between guests, without decoding while a card is open.
  useEffect(() => {
    if (!active || !enabled || !foreground || state !== "on") return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let detector: Detector | undefined;
    let fallback = false;
    let failures = 0;
    const element = video.current!;
    if (element.paused) void element.play().catch(() => {});
    const scan = async () => {
      if (stopped) return;
      try {
        if (element.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && !element.paused) {
          detector ??= await createDetector(fallback);
          if (stopped) return;
          const values = (await detector.detect(element)).map((code) => code.rawValue.trim());
          if (stopped || !handlers.current.active) return;
          failures = 0;
          const value = values.find((raw) => cardQrPattern.test(raw)) ?? values[0];
          const result = gate(value, Date.now());
          setHint(result === "wrong" ? "wrongQr" : result === "held" ? "heldQr" : "scanHint");
          if (result === "read" && value) {
            handlers.current.onCode(value);
            navigator.vibrate?.(50);
            return;
          }
        }
      } catch {
        if (stopped) return;
        if (++failures >= 3) {
          if (fallback) {
            stream.current?.getTracks().forEach((track) => track.stop());
            setState("unavailable");
            return;
          }
          fallback = true;
          detector = undefined;
          failures = 0;
        }
      }
      timer = setTimeout(scan, 150);
    };
    void scan();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [state, active, enabled, foreground, gate]);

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
    <div className="relative h-[clamp(14rem,40dvh,23rem)] w-full overflow-hidden rounded-[1.75rem] bg-leaf">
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
            <div className="aspect-square w-[min(60%,25dvh,15rem)] rounded-3xl shadow-[0_0_0_100vmax_rgb(10_31_22/0.52)] ring-2 ring-white/90" />
          </div>
          <p
            role="status"
            className="absolute inset-x-4 bottom-3 text-center text-sm font-semibold text-pretty text-white drop-shadow"
          >
            {labels[hint]}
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
                onClick={() =>
                  setCameraId(
                    cameras[(cameras.indexOf(selected ?? cameraId ?? "") + 1) % cameras.length],
                  )
                }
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
                  onClick={() => {
                    setCameraId(undefined);
                    setAttempt((count) => count + 1);
                  }}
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
