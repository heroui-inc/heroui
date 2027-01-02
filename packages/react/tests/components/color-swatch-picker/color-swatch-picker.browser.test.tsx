import {render} from "@heroui/testing/browser";
import {page, userEvent} from "vitest/browser";

import {ColorSwatchPicker} from "@/components/color-swatch-picker";

import "@/styles.css";

describe("ColorSwatchPicker (browser)", () => {
  describe("focus-visible guard", () => {
    it("shows the keyboard focus ring on items and suppresses it when data-focused lacks data-focus-visible", async () => {
      await render(
        <ColorSwatchPicker aria-label="Color presets">
          <ColorSwatchPicker.Item color="#ef4444">
            <ColorSwatchPicker.Swatch />
            <ColorSwatchPicker.Indicator />
          </ColorSwatchPicker.Item>
          <ColorSwatchPicker.Item color="#3b82f6">
            <ColorSwatchPicker.Swatch />
            <ColorSwatchPicker.Indicator />
          </ColorSwatchPicker.Item>
        </ColorSwatchPicker>,
      );

      const firstItem = page.getByRole("option").first().element() as HTMLElement;

      await userEvent.tab();

      expect(firstItem).toHaveFocus();
      expect(firstItem).toHaveAttribute("data-focus-visible", "true");
      await expect.poll(() => getComputedStyle(firstItem).boxShadow).not.toBe("none");

      firstItem.setAttribute("data-focused", "true");
      firstItem.removeAttribute("data-focus-visible");

      await expect.poll(() => getComputedStyle(firstItem).boxShadow).toBe("none");
    });
  });
});
