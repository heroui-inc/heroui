import type {ComponentProps} from "react";

import {render} from "@heroui/testing/browser";
import {page, userEvent} from "vitest/browser";

import {Checkbox} from "@/components/checkbox";
import {Label} from "@/components/label";

import {BACKDROPS, NON_TEXT_CONTRAST, borderContrast, hasShadow} from "../../helpers/contrast";

import "@/styles.css";

const DASH = '[data-slot="checkbox-default-indicator--indeterminate"]';

const fixture = (props: ComponentProps<typeof Checkbox> = {}) => (
  <Checkbox {...props}>
    <Checkbox.Content>
      <Checkbox.Control>
        <Checkbox.Indicator />
      </Checkbox.Control>
      <Label>Select all</Label>
    </Checkbox.Content>
  </Checkbox>
);

/** CSS transitions running on an element, or on one of its pseudo-elements. */
const transitionsOf = (target: Element, pseudoElement: string | null = null) =>
  document.getAnimations().filter((animation): animation is CSSTransition => {
    const effect = animation.effect as KeyframeEffect | null;

    return (
      animation instanceof CSSTransition &&
      effect?.target === target &&
      effect.pseudoElement === pseudoElement
    );
  });

const opacityTransitionOf = (target: Element, pseudoElement: string | null = null) =>
  transitionsOf(target, pseudoElement).find(
    (transition) => transition.transitionProperty === "opacity",
  );

const opacityOf = (target: Element, pseudoElement?: string) =>
  Number(getComputedStyle(target, pseudoElement).opacity);

const variants = [
  {name: "primary", props: {}},
  {name: "secondary", props: {variant: "secondary"}},
  {name: "invalid", props: {isInvalid: true}},
] as const;

describe("Checkbox (browser)", () => {
  it("exposes the interactive cursor only over clickable content", async () => {
    await render(<div style={{width: 320}}>{fixture()}</div>);

    const checkbox = page.getByRole("checkbox", {name: "Select all"});
    const field = checkbox.element().closest<HTMLElement>('[data-slot="checkbox"]')!;
    const label = page.getByText("Select all");
    const {height, width} = field.getBoundingClientRect();

    await userEvent.click(field, {position: {x: width - 4, y: height / 2}});
    await expect.element(checkbox).not.toBeChecked();
    expect(getComputedStyle(field).cursor).not.toBe("pointer");

    expect(getComputedStyle(label.element()).cursor).toBe("pointer");
    await label.click();
    await expect.element(checkbox).toBeChecked();
  });

  describe("control border", () => {
    const control = () => document.querySelector('[data-slot="checkbox-control"]')!;

    for (const theme of ["light", "dark"] as const) {
      for (const variant of ["primary", "secondary"] as const) {
        it(`exposes an empty box at 3:1 on every backdrop (${theme}, ${variant})`, async () => {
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

      await view.rerender(fixture({isSelected: true}));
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

      await userEvent.hover(page.getByText("Select all"));
      await expect.poll(() => borderContrast(control(), backdrop)).toBeGreaterThan(resting);
    });

    for (const [name, props] of [
      ["selected", {isSelected: true}],
      ["indeterminate", {isIndeterminate: true}],
      ["invalid", {isInvalid: true}],
    ] as const) {
      it(`supports dropping the border when ${name}`, async () => {
        await render(fixture({...props, variant: "secondary"}));

        expect(getComputedStyle(control()).borderTopWidth).toBe("0px");
      });
    }
  });

  describe("indeterminate exit", () => {
    for (const {name, props} of variants) {
      it(`supports fading the fill and dash out together (${name})`, async () => {
        const view = await render(fixture({...props, isIndeterminate: true}));
        const control = document.querySelector('[data-slot="checkbox-control"]')!;

        expect(opacityOf(control, "::before")).toBe(1);
        expect(opacityOf(document.querySelector(DASH)!)).toBe(1);

        await view.rerender(fixture(props));

        const dash = document.querySelector(DASH);

        expect(dash).not.toBeNull();
        expect(
          transitionsOf(control).map((transition) => transition.transitionProperty),
        ).not.toContain("background-color");

        const fill = opacityTransitionOf(control, "::before");
        const fade = opacityTransitionOf(dash!);

        expect(fill).toBeDefined();
        expect(fade).toBeDefined();

        const midpoint = Number(fill!.effect!.getComputedTiming().duration) / 2;

        for (const transition of [fill!, fade!]) {
          transition.pause();
          transition.currentTime = midpoint;
        }

        const fillOpacity = opacityOf(control, "::before");

        expect(fillOpacity).toBeGreaterThan(0);
        expect(fillOpacity).toBeLessThan(1);
        expect(opacityOf(dash!)).toBeCloseTo(fillOpacity, 2);

        for (const transition of [fill!, fade!]) transition.finish();

        expect(opacityOf(control, "::before")).toBe(0);
        expect(opacityOf(dash!)).toBe(0);
      });
    }
  });
});
