import type {CSSProperties} from "react";

import {render} from "@heroui/testing/browser";
import {page, userEvent} from "vitest/browser";

import {Description} from "@/components/description";
import {FieldError} from "@/components/field-error";
import {Label} from "@/components/label";
import {Switch} from "@/components/switch";

import "@/styles.css";

const directions = [
  {name: "LTR", dir: "ltr", direction: "ltr"},
  {name: "HTML RTL", dir: "rtl", direction: "rtl"},
  {name: "CSS RTL overriding HTML LTR", dir: "ltr", direction: "rtl"},
] as const;

const SwitchFixture = ({
  defaultSelected,
  dir,
  direction,
  isReadOnly,
  size,
  width,
}: {
  defaultSelected?: boolean;
  dir: "ltr" | "rtl";
  direction: CSSProperties["direction"];
  isReadOnly?: boolean;
  size: "sm" | "md" | "lg";
  width?: string;
}) => (
  <div dir={dir} style={dir === direction ? undefined : {direction}}>
    <Switch defaultSelected={defaultSelected} isReadOnly={isReadOnly} size={size}>
      <Switch.Content>
        <Switch.Control data-testid="track" style={{width}}>
          <Switch.Thumb data-testid="thumb" />
        </Switch.Control>
        Enable notifications
      </Switch.Content>
    </Switch>
  </div>
);

const thumbGap = (side: "left" | "right") => {
  const track = page.getByTestId("track").element().getBoundingClientRect();
  const thumb = page.getByTestId("thumb").element().getBoundingClientRect();

  return side === "left" ? thumb.left - track.left : track.right - thumb.right;
};

const expectedGap = () =>
  Number.parseFloat(getComputedStyle(page.getByTestId("thumb").element()).marginInlineStart);

describe("Switch (browser)", () => {
  it("exposes the interactive cursor only over clickable content", async () => {
    await render(
      <div style={{width: 320}}>
        <Switch>
          <Switch.Content>
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
            <Label>Enable notifications</Label>
          </Switch.Content>
        </Switch>
      </div>,
    );

    const control = page.getByRole("switch", {name: "Enable notifications"});
    const field = control.element().closest<HTMLElement>('[data-slot="switch"]')!;
    const label = page.getByText("Enable notifications");
    const {height, width} = field.getBoundingClientRect();

    await userEvent.click(field, {position: {x: width - 4, y: height / 2}});
    await expect.element(control).not.toBeChecked();
    expect(getComputedStyle(field).cursor).not.toBe("pointer");

    expect(getComputedStyle(label.element()).cursor).toBe("pointer");
    await label.click();
    await expect.element(control).toBeChecked();
  });

  for (const {dir, direction, name} of directions) {
    describe(name, () => {
      for (const size of ["sm", "md", "lg"] as const) {
        for (const width of [undefined, "4rem"]) {
          it(`supports both thumb endpoints at size ${size} with ${width ?? "default"} track width`, async () => {
            await render(
              <SwitchFixture dir={dir} direction={direction} size={size} width={width} />,
            );

            const control = page.getByRole("switch", {name: "Enable notifications"});
            const start = direction === "rtl" ? "right" : "left";
            const end = direction === "rtl" ? "left" : "right";
            const gap = expectedGap();

            expect(thumbGap(start)).toBeCloseTo(gap, 1);

            await page.getByText("Enable notifications").click();

            await expect.element(control).toBeChecked();
            await expect.poll(() => thumbGap(end)).toBeCloseTo(gap, 1);

            await page.getByText("Enable notifications").click();

            await expect.element(control).not.toBeChecked();
            await expect.poll(() => thumbGap(start)).toBeCloseTo(gap, 1);
          });
        }
      }
    });
  }

  it.each([
    {isReadOnly: false, reduceMotion: false},
    {isReadOnly: false, reduceMotion: true},
    {isReadOnly: true, reduceMotion: false},
  ])(
    "renders Space press feedback (read-only $isReadOnly, reduced motion $reduceMotion)",
    async ({isReadOnly, reduceMotion}) => {
      await render(
        <div data-reduce-motion={reduceMotion}>
          <SwitchFixture dir="ltr" direction="ltr" isReadOnly={isReadOnly} size="md" />
        </div>,
      );

      const control = page.getByRole("switch", {name: "Enable notifications"});
      const content = page.getByText("Enable notifications");
      const thumb = page.getByTestId("thumb").element();
      const width = () => thumb.getBoundingClientRect().width;
      const initialWidth = width();

      await userEvent.tab();
      await expect.element(control).toHaveFocus();
      await userEvent.keyboard("[Space>]");

      try {
        await expect.element(content).toHaveAttribute("data-pressed", "true");
        expect(control.element()).not.toBeChecked();

        await Promise.all(thumb.getAnimations().map((animation) => animation.finished));
        if (isReadOnly || reduceMotion) {
          expect(width()).toBe(initialWidth);
        } else {
          expect(width()).toBeCloseTo(initialWidth * 0.9, 1);
        }
      } finally {
        await userEvent.keyboard("[/Space]");
      }

      await expect.element(content).not.toHaveAttribute("data-pressed");
      if (isReadOnly) {
        expect(control.element()).not.toBeChecked();
      } else {
        await expect.element(control).toBeChecked();
      }
      await expect.poll(width).toBe(initialWidth);
    },
  );

  it("supports native press feedback until the pointer leaves the switch", async () => {
    // Keep the native press but prevent React Aria from setting data-pressed.
    await render(
      <div data-reduce-motion="false" onPointerDownCapture={(event) => event.stopPropagation()}>
        <SwitchFixture dir="ltr" direction="ltr" size="md" />
        <span>Outside</span>
      </div>,
    );

    const content = page.getByText("Enable notifications");
    const thumb = page.getByTestId("thumb").element();
    const width = () => thumb.getBoundingClientRect().width;
    const initialWidth = width();

    await userEvent.pointer({keys: "[MouseLeft>]", target: content});

    try {
      expect(content.element()).not.toHaveAttribute("data-pressed");
      await expect.poll(width).toBeLessThan(initialWidth);

      await userEvent.pointer({target: page.getByText("Outside")});
      await expect.poll(width).toBe(initialWidth);
    } finally {
      await userEvent.pointer("[/MouseLeft]");
    }
  });

  it("supports resizing a selected track with inherited CSS RTL", async () => {
    await render(<SwitchFixture defaultSelected dir="ltr" direction="rtl" size="md" />);

    const track = page.getByTestId("track").element() as HTMLElement;
    const gap = expectedGap();

    expect(thumbGap("left")).toBeCloseTo(gap, 1);

    track.style.width = "4rem";

    await expect.poll(() => thumbGap("left")).toBeCloseTo(gap, 1);
  });

  it("supports intermediate thumb positions without changing its dimensions or margin", async () => {
    await render(<SwitchFixture dir="ltr" direction="ltr" size="md" width="4rem" />);

    const thumb = page.getByTestId("thumb").element();
    const initial = thumb.getBoundingClientRect();
    const margin = getComputedStyle(thumb).marginInlineStart;

    await page.getByText("Enable notifications").click();

    const animations = thumb.getAnimations();

    expect(animations.length).toBeGreaterThan(0);

    for (const animation of animations) {
      animation.pause();
      animation.currentTime = 150;
    }

    const intermediate = thumb.getBoundingClientRect();

    expect(intermediate.left).toBeGreaterThan(initial.left);
    expect(thumbGap("right")).toBeGreaterThan(expectedGap());
    expect(intermediate.width).toBe(initial.width);
    expect(intermediate.height).toBe(initial.height);
    expect(getComputedStyle(thumb).marginInlineStart).toBe(margin);

    for (const animation of animations) animation.finish();

    expect(thumbGap("right")).toBeCloseTo(expectedGap(), 1);
  });

  it("supports a single disabled opacity for description, field error, and nested label", async () => {
    await render(
      <Switch isDisabled isInvalid>
        <Switch.Content>
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
          <Label>Enable notifications</Label>
        </Switch.Content>
        <Description>Used for account alerts.</Description>
        <FieldError>Enable notifications to continue.</FieldError>
      </Switch>,
    );

    const field = document.querySelector('[data-slot="switch"]')!;
    const label = document.querySelector('[data-slot="label"]')!;
    const description = document.querySelector('[data-slot="description"]')!;
    const fieldError = document.querySelector('[data-slot="field-error"]')!;

    expect(getComputedStyle(field).opacity).toBe("0.5");
    expect(getComputedStyle(label).opacity).toBe("1");
    expect(getComputedStyle(description).opacity).toBe("1");
    expect(getComputedStyle(fieldError).opacity).toBe("1");
  });
});
