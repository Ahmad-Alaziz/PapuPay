"use client";

import { useEffect } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { ArrowUpRight, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { BillingAction } from "@/merchant/billing/rules";

interface BillingButtonProps {
  action: BillingAction;
  label: string;
  interval?: string;
  disabled: boolean;
}

// Lock both plan choices while the server creates a single Checkout session.
export const BillingButton = ({ action, label, interval, disabled }: BillingButtonProps) => {
  const { pending, data } = useFormStatus();
  const opening = pending && data.get("action") === action;
  return (
    <Button
      name="action"
      value={action}
      type="submit"
      variant={action === "portal" ? "leaf" : action === "year" ? "primary" : "outline"}
      size="lg"
      aria-label={interval ? label + " · " + interval : label}
      aria-busy={opening}
      disabled={disabled || pending}
      className="h-auto min-h-11 whitespace-normal"
    >
      {label}
      {opening ? (
        <LoaderCircle aria-hidden="true" className="animate-spin" />
      ) : (
        <ArrowUpRight aria-hidden="true" />
      )}
    </Button>
  );
};

// The return from Stripe can arrive before the signed webhook. Re-read the
// server state a few times. Never grant a subscription from the return URL.
export const RefreshBilling = () => {
  const router = useRouter();
  useEffect(() => {
    const timers = [2000, 5000, 10000, 20000].map((delay) =>
      setTimeout(() => router.refresh(), delay),
    );
    return () => timers.forEach(clearTimeout);
  }, [router]);
  return null;
};
