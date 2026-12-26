import type {ComponentProps} from "react";

import {render} from "@heroui/testing/browser";
import {page, userEvent} from "vitest/browser";

import {Label} from "@/components/label";
import {Radio} from "@/components/radio";
import {RadioGroup} from "@/components/radio-group";

import {BACKDROPS, NON_TEXT_CONTRAST, borderContrast, hasShadow} from "../../helpers/contrast";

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

  describe("control border", () => {
    const control = () => document.querySelector('[data-slot="radio-control"]')!;

    for (const theme of ["light", "dark"] as const) {
      for (const variant of ["primary", "secondary"] as const) {
        it(`exposes an empty circle at 3:1 on every backdrop (${theme}, ${variant})`, async () => {
          for (const backdrop of BACKDROPS) {
            const view = await render(
              <div
                data-testid="backdrop"
                data-theme={theme}
                style={{background: `var(${backdrop})`}}
              >
                {fixture({variant})}
              </div>,
            );

            expect(getComputedStyle(control()).borderTopWidth).toBe("1px");
            expect(
              borderContrast(control(), page.getByTestId("backdrop").element()),
              backdrop,
            ).toBeGreaterThanOrEqual(NON_TEXT_CONTRAST);

            await view.unmount();
          }
        });
      }
    }

    it("renders the field shadow only once the control is filled or invalid", async () => {
      const view = await render(fixture());

      expect(hasShadow(control())).toBe(false);

      await view.rerender(fixture({value: "basic"}));
      expect(hasShadow(control())).toBe(true);

      await view.rerender(fixture({isInvalid: true}));
      expect(hasShadow(control())).toBe(true);
    });

    it("supports a stronger border on hover", async () => {
      await render(
        <div data-testid="backdrop" style={{background: "var(--surface)", padding: 40}}>
          {fixture({variant: "secondary"})}
        </div>,
      );

      const backdrop = page.getByTestId("backdrop").element();
      const resting = borderContrast(control(), backdrop);

      await userEvent.hover(page.getByText("Basic"));
      await expect.poll(() => borderContrast(control(), backdrop)).toBeGreaterThan(resting);
    });

    for (const [name, props] of [
      ["selected", {value: "basic"}],
      ["invalid", {isInvalid: true}],
    ] as const) {
      it(`supports dropping the border when ${name}`, async () => {
        await render(fixture({...props, variant: "secondary"}));

        expect(getComputedStyle(control()).borderTopWidth).toBe("0px");
      });
    }
  });
});
