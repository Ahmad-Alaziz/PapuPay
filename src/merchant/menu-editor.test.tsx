// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MenuEditor } from "@/components/dashboard/experience-forms";
import { PreviewProvider, useGuestDraft } from "@/components/dashboard/preview-swap";
import { saveMenuItems } from "./actions/venue-settings";
import { en } from "./i18n/en";

vi.mock("./actions/venue-settings", () => ({
  saveMenuItems: vi.fn().mockResolvedValue({ ok: true }),
}));
vi.mock("@/components/dashboard/asset-upload", () => ({
  AssetUpload: () => null,
}));

const Preview = () => {
  const { draft } = useGuestDraft();
  return <output data-testid="preview">{JSON.stringify(draft)}</output>;
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("previews prices as typed and saves sold-out status plus translated categories without the photo object", async () => {
  render(
    <PreviewProvider>
      <MenuEditor locale="en" venueId="example" initial={[]} upload={en.venue.upload} />
      <Preview />
    </PreviewProvider>,
  );
  const field = (label: string, value: string) =>
    fireEvent.change(screen.getAllByLabelText(label).at(-1)!, { target: { value } });
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  click("Add dish");
  field("Name", "Herbata");
  field("Category", "Napoje");
  field("Price", "12,345");
  click("Save changes");
  expect(saveMenuItems).not.toHaveBeenCalled();
  field("Price", "12,35");
  field("Currency", "EUR");
  field("Estimated kcal per serving", "225");
  fireEvent.click(screen.getByRole("switch"));
  const preview = () => JSON.parse(screen.getByTestId("preview").textContent!);
  expect(preview().menuItems[0]).toMatchObject({
    priceMinor: 1235,
    currency: "EUR",
    category: "Napoje",
    soldOut: true,
    kcal: 225,
  });
  click("Add dish");
  field("Name", "Kawa");
  field("Category", "Napoje");
  field("Estimated kcal per serving", "0");
  expect(preview().menuItems[1].kcal).toBe(0);
  field("Estimated kcal per serving", "");
  expect(preview().menuItems[1].kcal).toBeNull();
  click("en");
  field("Category", "Drinks");
  expect(preview().menuItems[0].translations.en.category).toBe("Drinks");
  expect(preview().menuItems[1].translations.en.category).toBe("Drinks");
  click("Save changes");
  await waitFor(() => expect(saveMenuItems).toHaveBeenCalledTimes(1));
  const [venueId, dishes] = vi.mocked(saveMenuItems).mock.calls[0];
  expect(venueId).toBe("example");
  expect(dishes[0]).not.toHaveProperty("photo");
  expect(dishes[0]).toMatchObject({ priceMinor: 1235, currency: "EUR", soldOut: true, kcal: 225 });
  expect(dishes[1]).toMatchObject({ priceMinor: null, soldOut: false, kcal: null });
});
