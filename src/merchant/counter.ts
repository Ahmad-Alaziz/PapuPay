/** The till only accepts membership codes. Venue stickers are public URLs. */
export const cardQrPattern = /^pp_[\w-]{24}$/;
export const shortCodePattern = /^[2-9A-HJ-NP-Z]{8}$/;
export const normalizeCardCode = (value: string) => value.replace(/[\s-]/g, "").toUpperCase();

/** Require the previous phone to leave the frame before reading it again. */
export const createScanGate = () => {
  let previous = "";
  let clearSince: number | null = null;
  return (value: string | undefined, now: number) => {
    if (!value) {
      clearSince ??= now;
      if (now - clearSince >= 750) previous = "";
      return "empty";
    }
    clearSince = null;
    if (!cardQrPattern.test(value)) return "wrong";
    if (previous === value) return "held";
    previous = value;
    return "read";
  };
};

/** Only a local Counter URL may survive sign-in, never a user-supplied external URL. */
export const counterPath = (path: unknown) =>
  typeof path === "string" && /^\/dashboard\/[a-z0-9-]{1,32}\/[a-z0-9-]{1,32}\/counter$/.test(path)
    ? path
    : null;
