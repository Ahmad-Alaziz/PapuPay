"use client";

import { useOptimistic, useTransition } from "react";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { setVenueLive } from "@/merchant/actions/venue-settings";
import { cn } from "@/lib/utils";
import { useDictionary } from "./dictionary-context";

export interface VenueLiveSwitchProps {
  venueId: string;
  venueName: string;
  live: boolean;
}

/** Shows a venue to guests or hides it. Everything saved is live once it's on. */
export const VenueLiveSwitch = ({ venueId, venueName, live }: VenueLiveSwitchProps) => {
  const { t } = useDictionary();
  const copy = t.home;
  const [pending, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(live);

  const change = (next: boolean) => {
    startTransition(async () => {
      setShown(next);
      const result = await setVenueLive(venueId, next).catch(() => ({ ok: false }) as const);
      if (result.ok)
        toast.success(next ? copy.notices.live(venueName) : copy.notices.offline(venueName));
      else toast.error(t.team.errors.invalid);
    });
  };

  return (
    <label
      className={cn(
        "inline-flex cursor-pointer items-center gap-2.5 rounded-full py-1 pr-3 pl-1.5 text-xs font-bold",
        shown ? "bg-secondary text-leaf" : "bg-leaf/[0.07] text-leaf/70",
      )}
    >
      <Switch
        checked={shown}
        onCheckedChange={change}
        disabled={pending}
        aria-describedby={`live-hint-${venueId}`}
      />
      {shown ? copy.status.LIVE : copy.status.DRAFT}
      {pending ? <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" /> : null}
      <span id={`live-hint-${venueId}`} className="sr-only">
        {copy.liveHint}
      </span>
    </label>
  );
};
