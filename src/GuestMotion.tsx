import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { useVenue } from "./guest/VenueContext";

const GuestAnimation = lazy(() =>
  import("./GuestAnimation").catch(() => ({ default: () => <></> })),
);
const reducedMotionQuery = "(prefers-reduced-motion: reduce)";
const guestStamp = {
  src: "/assets/guest-feedback.riv",
  poster: "/assets/guest-loyalty-seal.webp",
  artboard: "LoyaltySeal",
  stateMachine: "Feedback",
  durationMs: 630,
};

function subscribeToMotionPreference(update: () => void) {
  const media = window.matchMedia(reducedMotionQuery);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

function prefersReducedMotion() {
  return window.matchMedia(reducedMotionQuery).matches;
}

function MotionStill({ src }: { src: string }) {
  return (
    <img
      src={src}
      alt=""
      style={{ width: "100%", height: "100%", display: "block" }}
    />
  );
}

function MotionPlayback({ animation }: { animation: typeof guestStamp }) {
  const reducedMotion = useSyncExternalStore(
    subscribeToMotionPreference,
    prefersReducedMotion,
    () => true,
  );
  const [phase, setPhase] = useState<"loading" | "playing" | "done">("loading");
  const start = useCallback(() => setPhase("playing"), []);
  const finish = useCallback(() => setPhase("done"), []);
  const { poster, ...runtime } = animation;
  const still = <MotionStill src={poster} />;

  useEffect(() => {
    if (reducedMotion) {
      finish();
      return;
    }
    if (phase !== "loading") return;
    const timeout = window.setTimeout(finish, 5000);
    return () => window.clearTimeout(timeout);
  }, [finish, phase, reducedMotion]);

  if (reducedMotion || phase === "done") return still;

  return (
    <>
      {phase === "loading" && still}
      <Suspense fallback={null}>
        <GuestAnimation {...runtime} onStart={start} onFinish={finish} />
      </Suspense>
    </>
  );
}

export default function GuestMotion({ playKey }: { playKey?: string }) {
  const { venue } = useVenue();
  const animation = guestStamp;
  return (
    <span className="papu-stamp-motion" aria-hidden="true">
      {playKey ? (
        <MotionPlayback key={`${venue.id}-${playKey}`} animation={animation} />
      ) : (
        <MotionStill src={animation.poster} />
      )}
    </span>
  );
}
