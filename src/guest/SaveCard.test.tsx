// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import jsQR from "jsqr";
import { SaveCard } from "./SaveCard";

const checkout = "pp_0A-b01234Kq_ABCDefyx8258";
const mount = () =>
  render(<SaveCard language="en" code="7KQ2MX9P" name="Coffee" checkout={checkout} />);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("saves a checkout-only QR that can actually be decoded offline", async () => {
  let width = 0,
    height = 0;
  let pixels: Uint8ClampedArray;
  const context = {
    fillText: vi.fn(),
    fillStyle: "",
    fillRect: (x: number, y: number, w: number, h: number) => {
      if (!width) {
        width = w;
        height = h;
        pixels = new Uint8ClampedArray(width * height * 4).fill(255);
        return;
      }
      for (let i = y; i < y + h; i++)
        for (let j = x; j < x + w; j++) {
          const at = (i * width + j) * 4;
          pixels.set([16, 46, 36, 255], at);
        }
    },
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    context as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
    "data:image/png;base64,fixture",
  );
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  mount();
  fireEvent.click(screen.getByRole("button"));
  await waitFor(() => expect(click).toHaveBeenCalledOnce());
  expect(jsQR(pixels!, width, height)?.data).toEqual(checkout);
  expect(context.fillText.mock.calls.map((args) => args[0])).toEqual([
    "Coffee",
    "7KQ2 MX9P",
    "PapuPay",
  ]);
});

it("suggests a screenshot when downloads fail", async () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  mount();
  fireEvent.click(screen.getByRole("button"));
  expect((await screen.findByRole("alert")).textContent).toContain("screenshot");
});
