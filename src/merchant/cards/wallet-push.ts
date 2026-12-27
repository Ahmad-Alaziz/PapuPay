import "server-only";
import { after } from "next/server";
import { createWalletSigner } from "@/guest-api/wallet";
import { drainWalletNotifications } from "@/guest-api/wallet-apns";
import { db } from "@/merchant/db";
import { openCardStore, type CardStore } from "./store";

// Apple Wallet passes update when Apple is told to fetch them again. A stamp
// queues that push (a database trigger); this sends the venue's queued pushes
// right after the response, so passes update within seconds without a
// separate worker process. A push that fails is retried with the next one.

let signer: ReturnType<typeof createWalletSigner> | undefined;

export const pushWalletUpdates = (store: CardStore) => {
  signer ??= createWalletSigner(process.env);
  const wallet = signer;
  if (!wallet.updateOrigin || !wallet.passTypeId) return;
  after(async () => {
    try {
      if (!(await wallet.available())) return;
      await drainWalletNotifications({
        store: store.wallet,
        passType: wallet.passTypeId!,
        send: (token: string, topic: string) => wallet.deliver(token, topic),
      });
    } catch (error) {
      console.error("Wallet update push failed", error instanceof Error ? error.name : error);
    }
  });
};

// A daily backstop also drains failures for venues with no later purchases.
// The same database leases protect requests racing a Counter update.
export const retryWalletUpdates = async () => {
  signer ??= createWalletSigner(process.env);
  const wallet = signer;
  const passType = wallet.passTypeId;
  if (!wallet.updateOrigin || !passType || !(await wallet.available()))
    return { disabled: true, venues: 0 };
  const now = Date.now();
  const due = await db.walletNotification.groupBy({
    by: ["venueId"],
    where: { passType, dueAt: { lte: BigInt(now) }, leasedUntil: { lte: BigInt(now) } },
    _min: { dueAt: true },
    orderBy: { _min: { dueAt: "asc" } },
    take: 64,
  });
  const stopped = () => Date.now() - now >= 42_000;
  let venues = 0;
  const work = async () => {
    while (!stopped()) {
      const item = due.shift();
      if (!item) return;
      await drainWalletNotifications({
        store: openCardStore(item.venueId).wallet,
        passType,
        send: (token, topic) => wallet.deliver(token, topic),
        stopped,
      });
      venues++;
    }
  };
  await Promise.all(Array.from({ length: Math.min(due.length, 4) }, work));
  return { disabled: false, venues };
};
