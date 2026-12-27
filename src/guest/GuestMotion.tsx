import { lazy, Suspense, useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useVenue } from "./VenueContext";
import { EarnedStamp } from "./home/EarnedStamp";
import { customStampIcon } from "./home/stamp-icons";

const GuestAnimation = lazy(() =>
  import("./GuestAnimation").then(
    ({ GuestAnimation }) => ({ default: GuestAnimation }),
    () => ({ default: () => <></> }),
  ),
);
const reducedMotionQuery = "(prefers-reduced-motion: reduce)";
const sweetoStamp = {
  src: "/assets/sweeto/sweeto-imprint-web.riv",
  poster: "/assets/sweeto/sweeto-pass.webp",
  artboard: "SweetoPass",
  stateMachine: "State Machine 1",
  durationMs: 900,
};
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

const subscribeToVisibilityAndMotion = (update: () => void) => {
  const unsubscribe = subscribeToMotionPreference(update);
  document.addEventListener("visibilitychange", update);
  return () => {
    unsubscribe();
    document.removeEventListener("visibilitychange", update);
  };
};
const needsStillImprint = () => {
  return document.hidden || prefersReducedMotion();
};

const MotionStill = ({ src }: { src: string }) => {
  return <img src={src} alt="" style={{ width: "100%", height: "100%", display: "block" }} />;
};

const SweetoImprint = () => {
  const staticOnly = useSyncExternalStore(
    subscribeToVisibilityAndMotion,
    needsStillImprint,
    () => true,
  );
  const [phase, setPhase] = useState<"waiting" | "rive" | "press" | "done">("waiting");
  const [readyToStart, setReadyToStart] = useState(false);
  const start = useCallback(() => setPhase((p) => (p === "waiting" ? "rive" : p)), []);
  const press = useCallback(() => setPhase((p) => (p === "waiting" ? "press" : p)), []);
  const finish = useCallback(() => setPhase("done"), []);
  const { poster, ...runtime } = sweetoStamp;
  const still = <MotionStill src={poster} />;

  useEffect(() => {
    if (staticOnly) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      finish();
      return;
    }
    const finalImage = new Image();
    finalImage.src = sweetoStamp.poster;
    const guide = window.setTimeout(() => setReadyToStart(true), 220);
    const deadline = window.setTimeout(press, 540);
    return () => {
      clearTimeout(guide);
      clearTimeout(deadline);
    };
  }, [staticOnly, press, finish]);

  useEffect(() => {
    if (phase !== "press" || !readyToStart) return;
    const timeout = window.setTimeout(finish, 540);
    return () => window.clearTimeout(timeout);
  }, [phase, readyToStart, finish]);

  if (staticOnly || phase === "done") return still;
  return (
    <>
      {(phase === "waiting" || (phase === "press" && !readyToStart)) && (
        <span className="papu-imprint-guide" />
      )}
      {phase === "press" ? (
        readyToStart && <span className="papu-imprint-press">{still}</span>
      ) : (
        <Suspense fallback={null}>
          <GuestAnimation
            {...runtime}
            allowVerticalOverflow
            readyToStart={readyToStart}
            onStart={start}
            onFinish={finish}
            onError={press}
          />
        </Suspense>
      )}
    </>
  );
};

type Playback = Omit<typeof sweetoStamp, "durationMs"> & {
  durationMs: number | null;
  loadingPoster?: string;
};

const MotionPlayback = ({ animation }: { animation: Playback }) => {
  const reducedMotion = useSyncExternalStore(
    subscribeToMotionPreference,
    prefersReducedMotion,
    () => true,
  );
  const [phase, setPhase] = useState<"loading" | "playing" | "done">("loading");
  const start = useCallback(() => setPhase("playing"), []);
  const finish = useCallback(() => setPhase("done"), []);
  const { poster, loadingPoster, ...runtime } = animation;
  const still = <MotionStill src={poster} />;

  useEffect(() => {
    if (reducedMotion) {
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
      {phase === "loading" && <MotionStill src={loadingPoster ?? poster} />}
      <Suspense fallback={null}>
        <GuestAnimation {...runtime} onStart={start} onFinish={finish} />
      </Suspense>
    </>
  );
};

export const SuggestionBox = ({ sent }: { sent: boolean }) => (
  <div className="note-art" aria-hidden="true">
    <MotionPlayback
      key={sent ? "sent" : "ready"}
      animation={{
        src: "/assets/suggestion-box.riv",
        artboard: "SuggestionBox",
        stateMachine: sent ? "Deliver" : "Idle",
        durationMs: sent ? 1700 : null,
        loadingPoster: "/assets/suggestion-idle.png",
        poster: sent ? "/assets/suggestion-deliver.png" : "/assets/suggestion-idle.png",
      }}
    />
  </div>
);

export const GuestMotion = ({ playKey }: { playKey?: string }) => {
  const { venue } = useVenue();
  const icon = customStampIcon(venue.loyalty?.stampIcon);
  const animation = venue.id === "sweeto" ? sweetoStamp : guestStamp;
  return (
    <span className="papu-stamp-motion" aria-hidden="true">
      {icon ? (
        <span className="guest-imprint" key={playKey} data-fresh={playKey ? true : undefined}>
          <EarnedStamp icon={icon} logoUrl={venue.logoUrl} />
        </span>
      ) : playKey && venue.id === "sweeto" ? (
        <SweetoImprint key={playKey} />
      ) : playKey ? (
        <MotionPlayback key={`${venue.id}-${playKey}`} animation={animation} />
      ) : (
        <MotionStill src={animation.poster} />
      )}
    </span>
  );
};
