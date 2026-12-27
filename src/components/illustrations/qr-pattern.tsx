import { QRCode } from "@/guest/QRCode";
import { cn } from "@/lib/utils";

/** Use the same durable URL as the physical business card. */
export const QrPattern = ({ className }: { className?: string }) => (
  <span className={cn("block [&_.papu-qr]:size-full", className)} aria-hidden>
    <QRCode value="https://papupay.com/showcase" label="PapuPay demo" />
  </span>
);
