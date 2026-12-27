import { afterEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/cron/wallet/route";

const { due, claim, deliver, settle } = vi.hoisted(() => ({
  due: vi.fn(),
  claim: vi.fn(),
  deliver: vi.fn(),
  settle: vi.fn(),
}));
vi.mock("@/merchant/db", () => ({ db: { walletNotification: { groupBy: due } } }));
vi.mock("@/guest-api/wallet", () => ({
  createWalletSigner: () => ({
    passTypeId: "pass.fixture",
    updateOrigin: "https://papupay.test",
    available: async () => true,
    deliver,
  }),
}));
vi.mock("./store", () => ({ openCardStore: () => ({ wallet: { claim, settle } }) }));
const request = (key: string) =>
  GET(
    new Request("https://papupay.test/api/cron/wallet", {
      headers: { authorization: "Bearer " + key },
    }),
  );
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("refuses a missing or incorrect scheduled job secret without touching the queue", async () => {
  vi.stubEnv("CRON_SECRET", "");
  expect((await request("undefined")).status).toBe(401);
  vi.stubEnv("CRON_SECRET", "right");
  expect((await request("wrong")).status).toBe(401);
  expect(due).not.toHaveBeenCalled();
});

it("retries a due Apple Wallet update even when the till is idle", async () => {
  vi.stubEnv("CRON_SECRET", "fixture");
  due.mockResolvedValueOnce([{ venueId: "cafe" }]);
  const job = { push_token: "device", attempts: 1 };
  claim.mockResolvedValueOnce(job).mockResolvedValue(null);
  deliver.mockResolvedValueOnce({ outcome: "sent" });
  const response = await request("fixture");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ disabled: false, venues: 1 });
  expect(due.mock.calls[0][0].where.passType).toEqual("pass.fixture");
  expect(deliver).toHaveBeenCalledWith("device", "pass.fixture");
  expect(settle).toHaveBeenCalledWith(job, "sent", expect.any(Number));
});
