export interface WifiSettings {
  ssid: string;
  password: string;
  security: "WPA" | "WEP" | "nopass";
  hidden: boolean;
}

const escapeField = (value: string) => {
  return value.replace(/[\\;,:"]/g, "\\$&");
};

export const wifiQrPayload = ({ ssid, password, security, hidden }: WifiSettings) => {
  const key = security === "nopass" ? "" : `P:${escapeField(password)};`;
  return `WIFI:T:${security};S:${escapeField(ssid)};${key}H:${hidden};;`;
};
