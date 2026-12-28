// @vitest-environment jsdom
import { StrictMode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { VenueBootstrap } from "@/components/venue/venue-bootstrap";
import { VenueEntry } from "@/components/venue/venue-entry";
import { showcaseVenue } from "./showcase-data";
import { GuestHome } from "./GuestHome";
import { defaultRules } from "@/merchant/loyalty-rules";

vi.mock("./GuestApp", () => ({
  GuestApp: ({ initialRecovery }: { initialRecovery: unknown }) => (
    <main>{initialRecovery ? "Recovery" : "Loaded"}</main>
  ),
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  history.replaceState(null, "", "/");
  document.documentElement.lang = "pl";
  document.documentElement.dir = "ltr";
});

const entry = (
  <StrictMode>
    <VenueEntry slug="showcase">
      <VenueBootstrap screen="menu" />
    </VenueEntry>
  </StrictMode>
);

it("uses one noninteractive skeleton until the QR destination is ready", async () => {
  history.replaceState(null, "", "/go/showcase/menu?lang=ar");
  const pending = Promise.withResolvers<Response>();
  const request = vi.fn().mockReturnValue(pending.promise);
  vi.stubGlobal("fetch", request);
  const { container } = render(entry);
  await waitFor(() => expect(request).toHaveBeenCalledOnce());
  expect(request).toHaveBeenCalledWith(
    "/api/v/showcase/venue",
    expect.objectContaining({ cache: "no-store", credentials: "same-origin" }),
  );
  expect(document.documentElement.dir).toBe("rtl");
  expect(screen.getByRole("status").lang).toBe("ar");
  expect(container.querySelectorAll(".venue-skeleton-grid")).toHaveLength(1);
  expect(container.querySelector("button, a, .papu-launch-film")).toBeNull();
  pending.resolve(Response.json(showcaseVenue));
  expect(await screen.findByText("Loaded")).toBeTruthy();
  expect(container.querySelector(".venue-bootstrap")).toBeNull();
  expect(request).toHaveBeenCalledOnce();
});

it("keeps a recovery fragment private across a temporary venue failure and retry", async () => {
  const token = "q".repeat(32) + ".1234567890." + "r".repeat(43);
  history.replaceState(null, "", "/v/showcase/restore?lang=en#token=" + token);
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json({}, { status: 503 }))
    .mockResolvedValueOnce(Response.json(showcaseVenue));
  vi.stubGlobal("fetch", request);
  render(entry);
  expect(location.hash).toBe("");
  expect((await screen.findByRole("alert")).textContent).toMatch(/connect/i);
  fireEvent.click(screen.getByRole("button"));
  expect(await screen.findByText("Recovery")).toBeTruthy();
  expect(JSON.stringify(request.mock.calls)).not.toContain(token);
  expect(location.hash).toBe("");
});

it("offers retry when the venue request stalls and ignores the late reply", async () => {
  history.replaceState(null, "", "/go/showcase/table?lang=en");
  vi.useFakeTimers();
  const stalled = Promise.withResolvers<Response>();
  vi.stubGlobal("fetch", vi.fn().mockReturnValue(stalled.promise));
  render(entry);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(15001);
  });
  expect(screen.getByRole("alert").textContent).toMatch(/connect/i);
  await act(async () => {
    stalled.resolve(Response.json(showcaseVenue));
  });
  expect(screen.getByRole("button")).toBeTruthy();
  expect(screen.queryByText("Loaded")).toBeNull();
});

it("loads one cover and never presents an unknown balance as zero", () => {
  const venue = {
    ...showcaseVenue,
    loyalty: { ...defaultRules, version: 1, text: null, reward: { pl: "deser" } },
  };
  const home = (balance: "pending" | "failed" | null) => (
    <GuestHome language="en" venue={venue} balance={balance} />
  );
  const { container, rerender } = render(home("pending"));
  expect(container.querySelectorAll(".venue-photo img")).toHaveLength(1);
  expect(container.querySelector(".venue-balance-pending")).toBeTruthy();
  expect(container.querySelector(".venue-progress")).toBeNull();
  fireEvent.error(container.querySelector(".venue-image")!);
  expect(container.querySelector(".venue-image")).toBeNull();
  expect(container.querySelector('[data-destination="menu"]')).toBeTruthy();
  rerender(home("failed"));
  expect(container.querySelector(".venue-progress,.venue-balance-pending")).toBeNull();
  rerender(home(null));
  expect(container.querySelector(".venue-progress")).toBeTruthy();
});
