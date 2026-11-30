import "server-only";
import { after } from "next/server";
import { drainWalletNotifications } from "../../../server/wallet-apns.mjs";
import { createWalletSigner } from "../../../server/wallet.mjs";
import type { CardStore } from "./store";

// Apple Wallet passes update when Apple is told to fetch them again. A stamp
// queues that push (a database trigger); this sends the venue's queued pushes
// right after the response, so passes update within seconds without a
// separate worker process. A push that fails is retried with the next one.

let signer: ReturnType<typeof createWalletSigner> | undefined;

export function pushWalletUpdates(store: CardStore) {
  signer ??= createWalletSigner(process.env);
  const wallet = signer;
  if (!wallet.updateOrigin || !wallet.passTypeId) return;
  after(async () => {
    try {
      if (!(await wallet.available())) return;
      await drainWalletNotifications({
        store: store.wallet,
        passType: wallet.passTypeId,
        send: (token: string, topic: string) => wallet.deliver(token, topic),
      });
    } catch (error) {
      console.error("Wallet update push failed", error instanceof Error ? error.name : error);
    }
  });
}
