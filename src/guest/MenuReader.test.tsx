// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DessertCatalog } from "./DessertCatalog";
import { MenuList } from "./MenuList";
import { MenuReader } from "./MenuReader";
import { showcaseVenue } from "./showcase-data";
import { VenueContext } from "./VenueContext";

const dish = showcaseVenue.menuItems![0];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  history.replaceState(null, "", "/");
});

it("keeps menu details usable while either photo is pending or unavailable", () => {
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: {
      configurable: true,
      value() {
        this.open = true;
      },
    },
    close: {
      configurable: true,
      value() {
        this.open = false;
      },
    },
  });
  render(<DessertCatalog items={[dish]} language="en" />);
  const button = screen.getByRole("button", { name: /Chocolate cake/ });
  const thumbnail = button.querySelector(".papu-menu-thumbnail")!;
  expect(thumbnail.getAttribute("data-status")).toBe("loading");
  fireEvent.click(button);
  const detail = screen.getByRole("dialog", { name: "Chocolate cake" });
  const photo = detail.querySelector(".papu-menu-detail-frame")!;
  expect(photo.getAttribute("data-status")).toBe("loading");
  fireEvent.error(photo.querySelector("img")!);
  fireEvent.error(thumbnail.querySelector("img")!);
  for (const frame of [photo, thumbnail]) {
    expect(frame.getAttribute("data-status")).toBe("error");
    expect(frame.querySelector("img")).toBeNull();
    expect(frame.getAttribute("aria-hidden")).toBe("true");
  }
  expect(within(detail).getByText(/21.50/)).toBeTruthy();
  expect(document.activeElement).toBe(within(detail).getByRole("button", { name: "Close" }));
});

it("resets the preview placeholder when the merchant replaces an image", () => {
  const { container, rerender } = render(<MenuList items={[dish]} language="en" />);
  const status = () => container.querySelector(".papu-menu-thumbnail")!.getAttribute("data-status");
  fireEvent.error(container.querySelector("img")!);
  expect(status()).toBe("error");
  rerender(<MenuList items={[{ ...dish, photoUrl: "/new.webp" }]} language="en" />);
  expect(status()).toBe("loading");
  fireEvent.load(container.querySelector("img")!);
  expect(status()).toBe("ready");
});

it("keeps the PDF link available throughout preview loading, failure and retry", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValue(new Response()),
  );
  const venue = {
    ...showcaseVenue,
    menuItems: [],
    menuPdf: { en: "/menu.pdf" },
  };
  render(
    <VenueContext.Provider value={{ venue, apiBase: "/api/v/demo" }}>
      <MenuReader language="en" />
    </VenueContext.Provider>,
  );
  const preview = () => screen.getByTitle(/Café Papaya/);
  const link = screen.getByRole("link", { name: /Open the menu PDF/ });
  expect(link.getAttribute("href")).toBe(venue.menuPdf.en);
  expect(screen.getByRole("status").textContent).toContain("Loading the PDF");
  expect(preview().hasAttribute("inert")).toBe(true);
  expect(await screen.findByRole("alert")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  fireEvent.load(preview());
  expect(preview().hasAttribute("inert")).toBe(false);
  expect(screen.queryByRole("status")).toBeNull();
  expect(link.isConnected).toBe(true);
});
