// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Showcase } from "./Showcase";

beforeEach(() => {
  history.replaceState(null, "", "/showcase?lang=en");
  // jsdom has dialog elements but no modal top layer.
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.open = true;
      },
    },
    close: {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.open = false;
      },
    },
  });
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Showcase must stay local")));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const open = async (target: string) => {
  fireEvent.click(document.querySelector<HTMLAnchorElement>(`a[href="#${target}"]`)!);
  return within(await screen.findByRole("dialog", { name: /Café Papaya/ }));
};

const back = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Back to venue" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(location.pathname).toBe("/showcase");
};

it("opens a photo menu, inspects a dish, and returns via the browser history", async () => {
  render(<Showcase />);
  const menu = await open("menu");
  expect(menu.getByText("Cakes")).toBeTruthy();
  expect(menu.getByText("Sold out")).toBeTruthy();
  fireEvent.click(menu.getByRole("button", { name: /Chocolate cake/ }));
  const detail = within(screen.getByRole("dialog", { name: "Chocolate cake" }));
  expect(detail.getByText(/21.50/)).toBeTruthy();
  fireEvent.click(detail.getByRole("button", { name: "Close" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Chocolate cake" })).toBeNull());
  await back();
  expect(fetch).not.toHaveBeenCalled();
});

it("simulates staff stamping, redemption, rating and feedback without a request", async () => {
  render(<Showcase />);
  const card = await open("card");
  fireEvent.click(card.getByRole("button", { name: "Simulate staff scan" }));
  expect(card.getByText("Your reward is waiting")).toBeTruthy();
  fireEvent.click(card.getByRole("button", { name: "Redeem demo reward" }));
  expect(card.getByText("Reward redeemed")).toBeTruthy();
  await back();
  const review = await open("reviews");
  fireEvent.click(review.getByRole("button", { name: "2 / 5" }));
  expect(review.getByRole("status").textContent).toContain("publishes nothing");
  await back();
  const feedback = await open("feedback");
  fireEvent.change(feedback.getByRole("textbox"), { target: { value: "Sample feedback" } });
  fireEvent.click(feedback.getByRole("button", { name: "Send feedback" }));
  expect(feedback.getByRole("status").textContent).toContain("Thank you");
  await back();
  expect(screen.getByRole("link", { name: "Book a demo" }).getAttribute("href")).toBe(
    "/en#contact",
  );
  expect(fetch).not.toHaveBeenCalled();
});

it("changes the menu language and sales CTA together", async () => {
  render(<Showcase />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "pl" } });
  expect(screen.getByRole("link", { name: "Umów prezentację" }).getAttribute("href")).toBe(
    "/pl#contact",
  );
  const menu = await open("menu");
  expect(menu.getByText("Ciasta")).toBeTruthy();
  expect(menu.getByText("Wyprzedane")).toBeTruthy();
  expect(fetch).not.toHaveBeenCalled();
});
