import { lazy, Suspense, useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useVenue } from "./guest/VenueContext";

const GuestAnimation = lazy(() =>
  import("./GuestAnimation").then(
    ({ GuestAnimation }) => ({ default: GuestAnimation }),
    () => ({ default: () => <></> }),
  ),
);
const reducedMotionQuery = "(prefers-reduced-motion: reduce)";
const guestStamp = {
  src: "/assets/guest-feedback.riv",
  poster: "/assets/guest-loyalty-seal.webp",
  artboard: "LoyaltySeal",
  stateMachine: "Feedback",
  durationMs: 630,
};

const subscribeToMotionPreference = (update: () => void) => {
  const media = window.matchMedia(reducedMotionQuery);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
};

const prefersReducedMotion = () => {
  return window.matchMedia(reducedMotionQuery).matches;
};

interface MotionStillProps {
  src: string;
}

const MotionStill = ({ src }: MotionStillProps) => {
  return <img src={src} alt="" style={{ width: "100%", height: "100%", display: "block" }} />;
};

interface MotionPlaybackProps {
  animation: typeof guestStamp;
}

const MotionPlayback = ({ animation }: MotionPlaybackProps) => {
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
      // Settles on the still when Reduce Motion switches on mid-animation.
      // eslint-disable-next-line react-hooks/set-state-in-effect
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
};

export interface GuestMotionProps {
  playKey?: string;
}

export const GuestMotion = ({ playKey }: GuestMotionProps) => {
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
};
