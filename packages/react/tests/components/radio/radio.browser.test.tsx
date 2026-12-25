import type {ComponentProps} from "react";

import {render} from "@heroui/testing/browser";
import {page, userEvent} from "vitest/browser";

import {Description} from "@/components/description";
import {Label} from "@/components/label";
import {Radio} from "@/components/radio";
import {RadioGroup} from "@/components/radio-group";

import {BACKDROPS, SECONDARY_FILL_CONTRAST, fillContrast} from "../../helpers/contrast";

import "@/styles.css";

const fixture = (props: Partial<ComponentProps<typeof RadioGroup>> = {}) => (
  <RadioGroup aria-label="Plan" {...props}>
    <Radio value="basic">
      <Radio.Content>
        <Radio.Control>
          <Radio.Indicator />
        </Radio.Control>
        <Label>Basic</Label>
      </Radio.Content>
    </Radio>
  </RadioGroup>
);

describe("Radio (browser)", () => {
  it("exposes the interactive cursor only over clickable content", async () => {
    await render(<div style={{width: 320}}>{fixture()}</div>);

    const radio = page.getByRole("radio", {name: "Basic"});
    const field = radio.element().closest<HTMLElement>('[data-slot="radio"]')!;
    const label = page.getByText("Basic");
    const {height, width} = field.getBoundingClientRect();

    await userEvent.click(field, {position: {x: width - 4, y: height / 2}});
    await expect.element(radio).not.toBeChecked();
    expect(getComputedStyle(field).cursor).not.toBe("pointer");

    expect(getComputedStyle(label.element()).cursor).toBe("pointer");
    await label.click();
    await expect.element(radio).toBeChecked();
  });

  describe("secondary fill", () => {
    const control = () => document.querySelector('[data-slot="radio-control"]')!;

    for (const theme of ["light", "dark"] as const) {
      it(`exposes an empty circle on every backdrop (${theme})`, async () => {
        for (const backdrop of BACKDROPS) {
          const view = await render(
            <div data-testid="backdrop" data-theme={theme} style={{background: `var(${backdrop})`}}>
              {fixture({variant: "secondary"})}
            </div>,
          );

          expect(
            fillContrast(control(), page.getByTestId("backdrop").element()),
            backdrop,
          ).toBeGreaterThanOrEqual(SECONDARY_FILL_CONTRAST[theme]);

          await view.unmount();
        }
      });
    }

    it("supports a stronger fill on hover, painted once", async () => {
      await render(
        <div data-testid="backdrop" style={{background: "var(--surface)", padding: 40}}>
          {fixture({variant: "secondary"})}
        </div>,
      );

      const backdrop = page.getByTestId("backdrop").element();
      const indicator = document.querySelector('[data-slot="radio-indicator"]')!;
      const indicatorFill = () => getComputedStyle(indicator, "::before").backgroundColor;
      const resting = fillContrast(control(), backdrop);

      // The indicator covers the control, so a translucent fill on both would stack.
      expect(indicatorFill()).toBe("rgba(0, 0, 0, 0)");

      await userEvent.hover(page.getByText("Basic"));
      await expect.poll(() => fillContrast(control(), backdrop)).toBeGreaterThan(resting);
      await expect.poll(indicatorFill).toBe("rgba(0, 0, 0, 0)");
    });
  });

  it("supports a single disabled opacity for description and nested label", async () => {
    await render(
      <RadioGroup defaultValue="a">
        <Radio isDisabled value="a">
          <Radio.Content>
            <Radio.Control>
              <Radio.Indicator />
            </Radio.Control>
            <Label>Basic</Label>
          </Radio.Content>
          <Description>Includes the essentials.</Description>
        </Radio>
      </RadioGroup>,
    );

    const field = document.querySelector('[data-slot="radio"]')!;
    const label = document.querySelector('[data-slot="label"]')!;
    const description = document.querySelector('[data-slot="description"]')!;

    expect(getComputedStyle(field).opacity).toBe("0.5");
    expect(getComputedStyle(label).opacity).toBe("1");
    expect(getComputedStyle(description).opacity).toBe("1");
  });
});
