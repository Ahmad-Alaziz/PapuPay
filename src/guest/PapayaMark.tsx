import { papupayMarkSrc } from "@/components/brand/papupay-logo";
export const PapayaMark = ({ className }: { className?: string }) => (
  <img
    className={className}
    src={papupayMarkSrc}
    alt=""
    width={120}
    height={120}
    draggable={false}
  />
);
