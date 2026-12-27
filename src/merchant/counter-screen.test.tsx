// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { CounterScreen } from "@/components/dashboard/counter-screen";
import { DictionaryProvider } from "@/components/dashboard/dictionary-context";
import { cardAction, lookupCard } from "./actions/counter";
import { defaultRules } from "./loyalty-rules";
import { cardBalance } from "./cards/balance";
import type { CounterCard } from "./cards/store";

vi.mock("./actions/counter", () => ({ lookupCard: vi.fn(), cardAction: vi.fn() }));

const card = (): CounterCard => ({
  code: "7KQ2MX9P",
  checkout: "pp_0A-b01234Kq_ABCDefyx8258",
  joinedAt: "2026-03-01T10:00:00Z",
  balance: { ...cardBalance([], 8, new Date()), nextExpiry: null },
  stampsToday: 0,
  rules: { ...defaultRules, reward: { pl: "kawa", en: "coffee" }, version: 1 },
  history: [],
});
const mount = () =>
  render(
    <DictionaryProvider locale="en">
      <CounterScreen venueId="main" canUndo={false} />
    </DictionaryProvider>,
  );
const button = (name: string) => screen.getByRole("button", { name });
const manual = async (current: CounterCard) => {
  vi.mocked(lookupCard).mockResolvedValueOnce({ ok: true, card: current });
  mount();
  fireEvent.click(button("Manual entry"));
  const field = screen.getByRole("textbox");
  expect(document.activeElement).toBe(field);
  fireEvent.change(field, { target: { value: "7kq2-mx9p" } });
  await act(async () => {
    fireEvent.click(button("Find card"));
  });
  await screen.findByText("7KQ2 MX9P");
  expect(lookupCard).toHaveBeenCalledWith("main", "7KQ2MX9P");
};
beforeEach(() => {
  vi.resetAllMocks();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
it("handles an uncertain save without allowing a second purchase and reuses the same ID", async () => {
  const current = card();
  await manual(current);
  vi.mocked(cardAction)
    .mockRejectedValueOnce(new Error("network"))
    .mockResolvedValueOnce({ ok: true, card: current, stampsAdded: 1, limitedByDay: false });
  await act(async () => {
    fireEvent.click(button("Add a stamp"));
  });
  const retry = await screen.findByRole("button", { name: "Retry the same action" });
  expect(retry.hasAttribute("disabled")).toBe(false);
  expect(screen.queryByText("Add a stamp")).toBeNull();
  await act(async () => {
    fireEvent.click(retry);
  });
  await screen.findByText("1 stamp added");
  const calls = vi.mocked(cardAction).mock.calls;
  expect(calls).toHaveLength(2);
  expect(calls[0]).toEqual(calls[1]);
  expect(calls[0][2]).toMatch(/^[a-f0-9-]{36}$/);
  expect(screen.queryByText("Add a stamp")).toBeNull();
  fireEvent.click(button("Scan the next card"));
  expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("");
});
it("checks a recent stamp and asks to redeem only once", async () => {
  const current = card();
  current.history.push({
    kind: "STAMP",
    stamps: 1,
    id: "first",
    reversed: false,
    createdAt: new Date().toISOString(),
    items: null,
    amountMinor: null,
    receipt: null,
    reason: null,
    actorName: null,
  });
  current.balance.rewardsAvailable = 1;
  await manual(current);
  fireEvent.click(button("Add a stamp"));
  expect(screen.getByRole("alertdialog").textContent).toContain("separate purchase");
  fireEvent.click(button("Cancel"));
  expect(cardAction).not.toHaveBeenCalled();
  fireEvent.click(button("Give the reward"));
  const dialog = within(screen.getByRole("alertdialog"));
  expect(dialog.getByText("Give this reward now?")).toBeTruthy();
  vi.mocked(cardAction).mockResolvedValueOnce({
    ok: true,
    card: card(),
    stampsAdded: 0,
    limitedByDay: false,
  });
  fireEvent.click(dialog.getByText("Give the reward"));
  await screen.findByText("Reward given");
  expect(cardAction).toHaveBeenCalledTimes(1);
  expect(vi.mocked(cardAction).mock.calls[0][3]).toEqual({ kind: "redeem" });
});
it("keeps the stream warm across two guests and stops when manually switched off", async () => {
  const one = card(),
    two = { ...card(), checkout: "pp_" + "b".repeat(24), code: "76543298" };
  let qr = "https://papupay.com/go/test/table";
  const stop = vi.fn();
  const getUserMedia = vi.fn(async () => ({
    getTracks: () => [{ stop }],
    getVideoTracks: () => [{}],
  }));
  vi.stubGlobal(
    "BarcodeDetector",
    class {
      static getSupportedFormats = async () => ["qr_code"];
      detect = async () => [{ rawValue: qr }];
    },
  );
  Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia }, configurable: true });
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockReturnValue(false);
  vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(4);
  vi.mocked(lookupCard)
    .mockResolvedValueOnce({ ok: true, card: one })
    .mockResolvedValueOnce({ ok: true, card: two });
  mount();
  await screen.findByText("Use the QR on the guest’s loyalty card.");
  expect(lookupCard).not.toHaveBeenCalled();
  qr = one.checkout;
  await screen.findByText("7KQ2 MX9P");
  fireEvent.click(button("Scan the next card"));
  await screen.findByText("Move the last card out of view.");
  expect(lookupCard).toHaveBeenCalledTimes(1);
  qr = two.checkout;
  await screen.findByText("7654 3298");
  expect(getUserMedia).toHaveBeenCalledTimes(1);
  expect(stop).not.toHaveBeenCalled();
  fireEvent.click(button("Scan the next card"));
  fireEvent.click(button("Manual entry"));
  await waitFor(() => expect(stop).toHaveBeenCalledOnce());
  Reflect.deleteProperty(navigator, "mediaDevices");
});

it("prevents actions offline and makes a stale second till scan again", async () => {
  await manual(card());
  vi.mocked(cardAction).mockResolvedValueOnce({ ok: false, error: "card_changed" });
  Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
  try {
    fireEvent(window, new Event("offline"));
    fireEvent.click(button("Add a stamp"));
    expect(cardAction).not.toHaveBeenCalled();
    expect(screen.getByText(/Offline/)).toBeTruthy();
  } finally {
    Reflect.deleteProperty(navigator, "onLine");
  }
  fireEvent(window, new Event("online"));
  fireEvent.click(button("Add a stamp"));
  await screen.findByText(/changed since you scanned/);
  expect(screen.queryByText("Add a stamp")).toBeNull();
  expect(vi.mocked(cardAction).mock.calls[0][4]).toBeNull();
  fireEvent.click(button("Scan the next card"));
  expect(screen.getByRole("textbox")).toBeTruthy();
});
