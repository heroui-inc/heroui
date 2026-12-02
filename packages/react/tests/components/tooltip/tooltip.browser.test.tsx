import {render} from "@heroui/testing/browser";
import {page, userEvent} from "vitest/browser";

import {Button} from "@/components/button";
import {Tooltip} from "@/components/tooltip";

import {animatedProperties, stretchAnimation} from "../../helpers/overlay-motion";

import "@/styles.css";

describe("Tooltip (browser)", () => {
  it("keeps words together when wrapping a sentence", async () => {
    const sentence =
      "Choose which settings to include before starting synchronization on your other devices.";

    await render(
      <Tooltip isOpen>
        <Button>Sync settings</Button>
        <Tooltip.Content showArrow>
          <Tooltip.Arrow />
          <p>{sentence}</p>
        </Tooltip.Content>
      </Tooltip>,
    );

    const tooltip = page.getByRole("tooltip").element();
    const text = tooltip.querySelector("p")!.firstChild!;
    const range = document.createRange();

    await expect.poll(() => tooltip.getAnimations().length).toBe(0);
    range.selectNodeContents(text);
    expect(range.getClientRects().length).toBeGreaterThan(1);

    for (const word of sentence.matchAll(/\S+/g)) {
      range.setStart(text, word.index);
      range.setEnd(text, word.index + word[0].length);
      expect(range.getClientRects()).toHaveLength(1);
    }
  });

  it("wraps an unbroken string within the tooltip", async () => {
    await render(
      <Tooltip isOpen>
        <Button>Identifier</Button>
        <Tooltip.Content>{"x".repeat(128)}</Tooltip.Content>
      </Tooltip>,
    );

    const tooltip = page.getByRole("tooltip").element();
    const range = document.createRange();

    range.selectNodeContents(tooltip);
    expect(range.getClientRects().length).toBeGreaterThan(1);
    expect(tooltip.scrollWidth).toBeLessThanOrEqual(tooltip.clientWidth);
  });

  it("shows content when open and dismisses with Escape", async () => {
    await render(
      <Tooltip defaultOpen delay={0}>
        <Button>Hover me</Button>
        <Tooltip.Content>Hover tip</Tooltip.Content>
      </Tooltip>,
    );

    const tooltip = page.getByRole("tooltip");

    await expect.element(tooltip).toBeInTheDocument();
    await expect.element(tooltip).toHaveTextContent("Hover tip");

    await userEvent.keyboard("{Escape}");

    await expect.element(tooltip).not.toBeInTheDocument();
  });

  it("opens with an opacity and transform only animation", async () => {
    stretchAnimation('.tooltip[data-entering="true"]');

    await render(
      <Tooltip delay={0}>
        <Button>Hover me</Button>
        <Tooltip.Content>Hover tip</Tooltip.Content>
      </Tooltip>,
    );

    page.getByRole("button", {name: "Hover me"}).element().focus();
    await expect.element(page.getByRole("tooltip")).toBeInTheDocument();

    const tooltip = document.querySelector<HTMLElement>(".tooltip")!;
    const {animation, properties} = animatedProperties(tooltip);

    expect(animation?.animationName).toMatch(/^heroui-overlay-enter-90/);
    expect(properties).toEqual(["opacity", "transform"]);
  });

  it("closes with an opacity and transform animation", async () => {
    stretchAnimation('.tooltip[data-exiting="true"]');

    await render(
      <Tooltip delay={0}>
        <Button>Hover me</Button>
        <Tooltip.Content>Hover tip</Tooltip.Content>
      </Tooltip>,
    );

    page.getByRole("button", {name: "Hover me"}).element().focus();
    await expect.element(page.getByRole("tooltip")).toBeInTheDocument();

    const openTooltip = document.querySelector<HTMLElement>(".tooltip")!;

    await expect.poll(() => openTooltip.getAnimations().length).toBe(0);
    await userEvent.keyboard("{Escape}");

    const tooltip = document.querySelector<HTMLElement>(".tooltip")!;

    expect(tooltip).toHaveAttribute("data-exiting", "true");

    const {animation, properties} = animatedProperties(tooltip);

    expect(animation?.animationName).toBe("heroui-overlay-exit");
    expect(getComputedStyle(tooltip).animationFillMode).toBe("none");
    expect(properties).toEqual(["opacity", "transform"]);
  });
});
