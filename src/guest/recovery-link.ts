export interface RecoveryLink {
  kind: "live";
  token: string;
}

// Only links produced by the Wallet issuer are valid: /v/<venue>/restore with a
// signed token in the fragment.
export const parseRecoveryLink = (pathname: string, hash: string): RecoveryLink | null => {
  if (!/^\/v\/[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?\/restore\/?$/.test(pathname)) return null;
  const live = /^#token=([\w-]{32}\.[1-9]\d{0,14}\.[\w-]{43})$/.exec(hash);
  return live && live[0] === hash ? { kind: "live", token: live[1] } : null;
};
