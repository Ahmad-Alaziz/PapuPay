import { connect, type ClientHttp2Session, type IncomingHttpHeaders } from "node:http2";
import type { X509Certificate } from "node:crypto";
import type { NotificationJob, PushResult, WalletStore } from "./types.ts";

// Apple Wallet update pushes through production APNs, authenticated with the
// Pass Type ID certificate.

export interface SigningMaterial {
  certificate: X509Certificate;
  key: Buffer | string;
  wwdr: X509Certificate;
}

const retryable: PushResult = { outcome: "retry" };
const invalidTokens = new Set(["BadDeviceToken", "DeviceTokenNotForTopic", "Unregistered"]);

const retryAfter = (header: unknown) => {
  if (typeof header !== "string") return 0;
  const milliseconds = /^\d+$/.test(header)
    ? Number(header) * 1000
    : Date.parse(header) - Date.now();
  return Number.isFinite(milliseconds)
    ? Math.min(24 * 60 * 60 * 1000, Math.max(0, milliseconds))
    : 0;
};

export const classifyAPNsResponse = (
  status: number | undefined,
  headers: Record<string, unknown>,
  body: string,
): PushResult => {
  if (status === 200) return { outcome: "sent" };
  let reason: string | undefined;
  try {
    reason = JSON.parse(body)?.reason;
  } catch {
    // Invalid bodies are retried without logging content.
  }
  if (status === 410 || (status === 400 && invalidTokens.has(reason ?? "")))
    return { outcome: "unregistered" };
  return { outcome: "retry", status, afterMs: retryAfter(headers["retry-after"]) };
};

interface TlsOptions {
  cert: string;
  key: Buffer | string;
}

type Connect = (authority: string, options: TlsOptions) => ClientHttp2Session;

export const createApnsSender = (
  credentials: () => Promise<SigningMaterial | null>,
  connectSession: Connect = connect,
) => {
  let active: ClientHttp2Session | undefined;
  let closed = false;
  const sockets = new Set<ClientHttp2Session>();

  const session = async () => {
    if (closed) return null;
    if (active && !active.destroyed && !active.closed) return active;
    const material = await credentials();
    if (!material || closed) return null;
    if (active && !active.destroyed && !active.closed) return active;

    const socket = connectSession("https://api.push.apple.com", {
      cert: `${material.certificate.toString()}\n${material.wwdr.toString()}`,
      key: material.key,
    });
    active = socket;
    sockets.add(socket);
    const clear = () => {
      if (active === socket) active = undefined;
    };
    socket.on("error", () => {
      clear();
      socket.destroy();
    });
    socket.once("close", () => {
      clear();
      sockets.delete(socket);
    });
    socket.on("goaway", () => {
      clear();
      socket.close();
    });
    socket.setTimeout(60 * 60 * 1000, () => socket.close());
    socket.unref?.();
    return socket;
  };

  return {
    async send(token: string, topic: string): Promise<PushResult> {
      const socket = await session();
      if (!socket) return retryable;
      return new Promise((resolve) => {
        try {
          // Wallet uses its Pass Type ID topic and an empty JSON object, per the Wallet update protocol.
          const stream = socket.request({
            ":method": "POST",
            ":path": `/3/device/${token}`,
            "apns-topic": topic,
            "apns-priority": "5",
            "content-type": "application/json",
          });
          let headers: IncomingHttpHeaders = {};
          let body = "";
          const timeout = setTimeout(() => {
            stream.close();
            resolve(retryable);
          }, 8000).unref();
          const settle = (result: PushResult) => {
            clearTimeout(timeout);
            resolve(result);
          };
          stream.on("response", (value) => {
            headers = value;
          });
          stream.setEncoding("utf8");
          stream.on("data", (part: string) => {
            body += part.slice(0, Math.max(0, 1024 - body.length));
          });
          stream.once("end", () =>
            settle(classifyAPNsResponse(headers[":status"] as number | undefined, headers, body)),
          );
          stream.once("error", () => settle(retryable));
          stream.once("close", () => settle(retryable));
          stream.end("{}");
        } catch {
          resolve(retryable);
        }
      });
    },
    close() {
      closed = true;
      for (const socket of sockets) socket.destroy();
    },
  };
};

const leaseMs = 90_000;

export interface DrainWalletNotificationsOptions {
  store: Pick<WalletStore, "claim" | "settle">;
  passType: string;
  send: (token: string, topic: string) => Promise<PushResult> | PushResult;
  clock?: () => number;
  random?: () => number;
  stopped?: () => boolean;
}

/** Sends a venue's queued Wallet pushes (up to 16), with backoff for the ones that fail. */
export const drainWalletNotifications = async ({
  store,
  passType,
  send,
  clock = Date.now,
  random = Math.random,
  stopped = () => false,
}: DrainWalletNotificationsOptions) => {
  for (let count = 0; count < 16 && !stopped(); count += 1) {
    const job: NotificationJob | null = await store.claim(passType, clock(), leaseMs);
    if (!job) break;
    const result = await Promise.resolve()
      .then(() => send(job.push_token, passType))
      .catch(() => retryable);
    if (stopped()) break;
    const backoff = Math.min(6 * 60 * 60 * 1000, 5000 * 2 ** Math.min(job.attempts, 16));
    const delay = Math.max(backoff + Math.floor(backoff * 0.2 * random()), result.afterMs || 0);
    await store.settle(job, result.outcome, clock() + delay);
  }
};
