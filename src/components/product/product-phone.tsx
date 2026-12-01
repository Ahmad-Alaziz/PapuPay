"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { BatteryFull, Signal, Wifi } from "lucide-react";
import { cn } from "@/lib/utils";

// A phone showing a real PapuPay screen. The screen is rendered at an actual
// phone's size and scaled to fit the frame, so what's shown is the product
// itself, not a drawing of it. Used by the dashboard preview and the website.

export const phoneScreen = { width: 375, height: 812 };

/** For VenueHome: the phone's height and the space its status bar takes. */
export const phoneScreenVariables = {
  "--vh-screen-height": `${phoneScreen.height}px`,
  "--vh-top-inset": "44px",
  "--vh-bottom-inset": "20px",
} as CSSProperties;

/** The hardware buttons, so the frame reads as a phone at a glance. */
const sideButtons = [
  { side: "left", top: "21%", height: "6%" },
  { side: "left", top: "31%", height: "10%" },
  { side: "left", top: "43%", height: "10%" },
  { side: "right", top: "34%", height: "16%" },
] as const;

export interface ProductPhoneProps {
  /** Rendered at 375 × 812 and scaled into the frame. */
  children: ReactNode;
  /** The screen's background, shown before the content paints. */
  background: string;
  /** Status bar text: white over a photo, the theme's ink otherwise. */
  statusInk?: string;
  className?: string;
}

export const ProductPhone = ({
  children,
  background,
  statusInk = "#ffffff",
  className,
}: ProductPhoneProps) => {
  const screen = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);

  useLayoutEffect(() => {
    const element = screen.current;
    if (!element) return;
    const measure = () => setScale(element.clientWidth / phoneScreen.width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div className={cn("relative w-full", className)}>
      {sideButtons.map(({ side, top, height }) => (
        <span
          key={`${side}-${top}`}
          aria-hidden="true"
          className={cn(
            "absolute w-[3px] bg-[#2a312d]",
            side === "left" ? "-left-[3px] rounded-l-[2px]" : "-right-[3px] rounded-r-[2px]",
          )}
          style={{ top, height }}
        />
      ))}
      <div className="rounded-[13%/6%] bg-[#151a17] p-[3%] shadow-[0_30px_60px_-30px_rgb(23_61_43/0.65),inset_0_0_0_1.5px_#3a433e]">
        <div
          ref={screen}
          className="relative overflow-hidden rounded-[11%/5%]"
          style={{ aspectRatio: `${phoneScreen.width} / ${phoneScreen.height}`, background }}
        >
          <div
            className="absolute top-0 left-0 origin-top-left"
            style={{
              width: phoneScreen.width,
              height: phoneScreen.height,
              transform: `scale(${scale})`,
            }}
          >
            {children}
          </div>

          {/* Status bar and Dynamic Island, over whatever the screen shows. */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-[9%] font-semibold tracking-tight"
            style={{ color: statusInk, height: "5.4%", fontSize: `${Math.max(8, 15 * scale)}px` }}
          >
            <span>9:41</span>
            <span className="flex items-center gap-[3px]">
              <Signal className="size-[1.05em]" strokeWidth={2.5} />
              <Wifi className="size-[1.05em]" strokeWidth={2.5} />
              <BatteryFull className="size-[1.25em]" strokeWidth={2} />
            </span>
          </div>
          <div
            aria-hidden="true"
            className="absolute top-[1.3%] left-1/2 z-10 h-[3.5%] w-[30%] -translate-x-1/2 rounded-full bg-black"
          />
          {/* Home indicator. */}
          <div
            aria-hidden="true"
            className="absolute bottom-[1.2%] left-1/2 z-10 h-[0.6%] w-[36%] -translate-x-1/2 rounded-full bg-black/35"
          />
        </div>
      </div>
    </div>
  );
};
