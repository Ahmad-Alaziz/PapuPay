// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import {
  BillingButton,
  RefreshBilling,
} from "@/app/dashboard/(app)/[org]/[venue]/billing/controls";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

it("submits a single interval and locks both choices until Checkout opens", async () => {
  const request = Promise.withResolvers<void>();
  const onSubmit = vi.fn<(form: FormData) => Promise<void>>(() => request.promise);
  render(
    <form action={onSubmit}>
      <BillingButton action="month" label="Choose" interval="Monthly" disabled={false} />
      <BillingButton action="year" label="Choose" interval="Annual" disabled={false} />
    </form>,
  );
  const annual = screen.getByRole("button", { name: "Choose · Annual" });
  const monthly = screen.getByRole("button", { name: "Choose · Monthly" });
  fireEvent.click(annual);
  expect(onSubmit.mock.calls[0][0].get("action")).toBe("year");
  expect(annual.getAttribute("aria-busy")).toBe("true");
  expect(monthly.hasAttribute("disabled")).toBe(true);
  fireEvent.click(monthly);
  expect(onSubmit).toHaveBeenCalledOnce();
  await act(async () => request.resolve());
  expect(monthly.hasAttribute("disabled")).toBe(false);
});

it("refreshes the saved status only briefly and stops when the webhook arrives", () => {
  vi.useFakeTimers();
  const pending = render(<RefreshBilling />);
  vi.advanceTimersByTime(5100);
  expect(router.refresh).toHaveBeenCalledTimes(2);
  pending.unmount();
  vi.runAllTimers();
  expect(router.refresh).toHaveBeenCalledTimes(2);
  render(<RefreshBilling />);
  vi.advanceTimersByTime(60000);
  expect(router.refresh).toHaveBeenCalledTimes(6);
});
