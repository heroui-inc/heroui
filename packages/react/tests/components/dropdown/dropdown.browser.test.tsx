import type {ReactElement} from "react";

import {render} from "@heroui/testing/browser";
import {page, userEvent} from "vitest/browser";

import {
  ButtonTriggerDropdownFixture,
  DropdownFixture,
  DropdownToModalFixture,
  ModalWithDropdownFixture,
  NarrowViewportDropdownFixture,
  SubmenuDropdownFixture,
} from "./fixtures";

import "@/styles.css";

const renderDropdown = () => render(<DropdownFixture />);

const getDropdownPopover = () => {
  const popover = document.querySelector<HTMLElement>('[data-slot="dropdown-popover"]');

  if (!popover) throw new Error("Expected the dropdown popover to be mounted");

  return popover;
};

const getModalBackdrop = () => {
  const backdrop = document.querySelector<HTMLElement>('[data-slot="modal-backdrop"]');

  if (!backdrop) throw new Error("Expected the modal backdrop to be mounted");

  return backdrop;
};

/** Whatever a click at the center of `element` would actually land on. */
const topmostElementOver = (element: HTMLElement) => {
  const {height, left, top, width} = element.getBoundingClientRect();

  return document.elementFromPoint(left + width / 2, top + height / 2);
};

/** Both overlays sit at the same z-index, so the one later in the document paints on top. */
const paintsOnTopOf = (element: HTMLElement, other: HTMLElement) =>
  Boolean(other.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING);

/**
 * Holds the popover in its exit animation so the window where both overlays are on screen stays
 * observable. Only the duration is stretched — never the z-index or pointer-events under test.
 */
const holdPopoverExitAnimation = () => {
  const style = document.createElement("style");

  style.textContent =
    '.dropdown__popover[data-exiting="true"] { animation-duration: 10s !important; }';
  document.head.append(style);

  onTestFinished(() => style.remove());
};

describe("Dropdown (browser)", () => {
  it("opens the menu, shows items, and restores focus to the trigger after Escape", async () => {
    await renderDropdown();

    const trigger = page.getByRole("button", {name: "Menu"});

    await trigger.click();

    const menu = page.getByRole("menu");

    await expect.element(menu).toBeInTheDocument();
    await expect.element(page.getByRole("menuitem", {name: "New file"})).toBeInTheDocument();
    await expect.element(page.getByRole("menuitem", {name: "Copy link"})).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");

    await expect.element(menu).not.toBeInTheDocument();
    await expect.element(trigger).toHaveFocus();
  });

  describe("submenu indicator direction", () => {
    const setDocumentDir = (dir: "ltr" | "rtl") => {
      const originalDir = document.documentElement.dir;

      document.documentElement.dir = dir;
      onTestFinished(() => {
        document.documentElement.dir = originalDir;
      });
    };

    /** Opens the root menu and resolves the svg rendered inside the submenu indicator. */
    const openAndGetIndicatorIcon = async (fixture: ReactElement) => {
      await render(fixture);
      await page.getByRole("button", {name: "Menu"}).click();
      await expect.element(page.getByRole("menuitem", {name: "Share"})).toBeVisible();

      const icon = document.querySelector<SVGElement>('[data-slot="submenu-indicator"] svg');

      if (!icon) throw new Error("Expected the submenu indicator icon to be mounted");

      return icon;
    };

    it("renders the default chevron unrotated in LTR", async () => {
      setDocumentDir("ltr");

      const icon = await openAndGetIndicatorIcon(<SubmenuDropdownFixture />);

      expect(icon).toHaveAttribute("data-slot", "submenu-indicator-default-icon");
      expect(getComputedStyle(icon).rotate).toBe("none");
    });

    it("renders the default chevron mirrored in RTL", async () => {
      setDocumentDir("rtl");

      const icon = await openAndGetIndicatorIcon(<SubmenuDropdownFixture />);

      expect(getComputedStyle(icon).rotate).toBe("180deg");
    });

    // A consumer may already pass a direction-specific icon; flipping it would undo that.
    it("renders a custom indicator icon unrotated in RTL", async () => {
      setDocumentDir("rtl");

      const icon = await openAndGetIndicatorIcon(
        <SubmenuDropdownFixture
          indicator={
            <svg aria-hidden="true" viewBox="0 0 16 16">
              <path d="M10 3 5 8l5 5" />
            </svg>
          }
        />,
      );

      expect(icon).not.toHaveAttribute("data-slot");
      expect(getComputedStyle(icon).rotate).toBe("none");
    });
  });

  /**
   * #7053: React Aria keeps `data-pressed="true"` on the trigger for as long as the menu is open,
   * so a scale keyed on that attribute alone left the trigger shrunk until the menu closed.
   */
  describe("trigger press scale", () => {
    const scaleOf = (element: HTMLElement) => new DOMMatrix(getComputedStyle(element).transform).a;

    it.each([
      ["Dropdown.Trigger", () => <DropdownFixture />],
      ["Button", () => <ButtonTriggerDropdownFixture />],
    ])("renders a %s trigger at full size once released with the menu open", async (_, fixture) => {
      await render(fixture());

      const trigger = page.getByRole("button", {name: "Menu"});

      await trigger.click();
      await expect.element(page.getByRole("menu")).toBeInTheDocument();

      const element = trigger.element() as HTMLElement;

      // The state that used to keep the scale applied.
      expect(element).toHaveAttribute("aria-expanded", "true");
      expect(element).toHaveAttribute("data-pressed", "true");

      // The transform transitions, so read the value it settles on rather than the first frame.
      await Promise.all(element.getAnimations().map((animation) => animation.finished));

      expect(scaleOf(element)).toBe(1);

      await userEvent.keyboard("{Escape}");
    });
  });

  /**
   * Mobile open jank: tw-animate-css keyframes always animate `filter`, a GPU pass that outlasts
   * the animation on mid-range phones. Overlay motion must stay on opacity and transform.
   */
  it("opens with an opacity and transform only animation", async () => {
    const style = document.createElement("style");

    // Stretch the enter so the running animation can be inspected; only the duration changes.
    style.textContent =
      '.dropdown__popover[data-entering="true"] { animation-duration: 10s !important; }';
    document.head.append(style);
    onTestFinished(() => style.remove());

    await renderDropdown();
    await page.getByRole("button", {name: "Menu"}).click();
    await expect.element(page.getByRole("menu")).toBeInTheDocument();

    const popover = getDropdownPopover();
    const animation = popover
      .getAnimations()
      .find((item): item is CSSAnimation => item instanceof CSSAnimation);

    expect(animation?.animationName).toMatch(/^heroui-overlay-enter-90/);

    const animatedProperties = new Set(
      (animation?.effect as KeyframeEffect)
        .getKeyframes()
        .flatMap((keyframe) =>
          Object.keys(keyframe).filter(
            (property) => !["composite", "computedOffset", "easing", "offset"].includes(property),
          ),
        ),
    );

    expect([...animatedProperties].sort()).toEqual(["opacity", "transform"]);
  });

  /**
   * WebKit reports this animation as pending in the same frame React Aria checks
   * `getAnimations()`, then unmounts. The menu has to stay through the exit.
   */
  it("closes with an opacity and transform animation", async () => {
    const style = document.createElement("style");

    style.textContent =
      '.dropdown__popover[data-exiting="true"] { animation-duration: 10s !important; }';
    document.head.append(style);
    onTestFinished(() => style.remove());

    await renderDropdown();
    await page.getByRole("button", {name: "Menu"}).click();
    await expect.element(page.getByRole("menu")).toBeInTheDocument();

    const openPopover = getDropdownPopover();

    await expect.poll(() => openPopover.getAnimations().length).toBe(0);
    await userEvent.keyboard("{Escape}");

    const popover = getDropdownPopover();

    expect(popover).toHaveAttribute("data-exiting", "true");

    const animation = popover
      .getAnimations()
      .find((item): item is CSSAnimation => item instanceof CSSAnimation);

    expect(animation?.animationName).toBe("heroui-overlay-exit");
    // `forwards` / `both` make WebKit skip the close animation.
    expect(getComputedStyle(popover).animationFillMode).toBe("none");

    const animatedProperties = new Set(
      (animation?.effect as KeyframeEffect)
        .getKeyframes()
        .flatMap((keyframe) =>
          Object.keys(keyframe).filter(
            (property) => !["composite", "computedOffset", "easing", "offset"].includes(property),
          ),
        ),
    );

    expect([...animatedProperties].sort()).toEqual(["opacity", "transform"]);
  });

  /**
   * Stacking half of the leftover overlay reported in #6344 and #6361. These assertions need the
   * compiled design-system CSS, which is why they live here rather than in the jsdom suite.
   * `.modal__backdrop`, `.alert-dialog__backdrop` and `.drawer__backdrop` share one z-index token,
   * so the Modal stands in for all three.
   */
  describe("handing off to a modal-level overlay", () => {
    it("paints a Modal above the popover that is still closing behind it", async () => {
      await render(<DropdownToModalFixture />);
      holdPopoverExitAnimation();

      await page.getByRole("button", {name: "Menu"}).click();
      await page.getByRole("menuitem", {name: "Open modal"}).click();

      await expect
        .element(page.getByRole("dialog", {name: "Modal from dropdown"}))
        .toBeInTheDocument();

      const popover = getDropdownPopover();
      const backdrop = getModalBackdrop();

      // Still mid-exit, so this is the window where the leftover overlay used to show up.
      expect(popover).toHaveAttribute("data-exiting", "true");

      // React Aria hard-codes the popover's z-index inline, so the backdrop can only win by
      // matching that value and mounting later.
      expect(getComputedStyle(backdrop).zIndex).toBe(getComputedStyle(popover).zIndex);
      expect(paintsOnTopOf(backdrop, popover)).toBe(true);

      // A click where the popover still shows reaches the modal instead.
      expect(popover.contains(topmostElementOver(popover))).toBe(false);
      expect(getComputedStyle(popover).pointerEvents).toBe("none");
    });

    // Guard against over-correcting the above by lifting modal-level overlays past popovers.
    it("keeps a popover opened inside a Modal clickable above that Modal", async () => {
      await render(<ModalWithDropdownFixture />);

      await page.getByRole("button", {name: "Open modal"}).click();
      await expect
        .element(page.getByRole("dialog", {name: "Modal with dropdown"}))
        .toBeInTheDocument();

      await page.getByRole("button", {name: "Menu"}).click();
      await expect.element(page.getByRole("menu")).toBeInTheDocument();

      const popover = getDropdownPopover();

      expect(popover.contains(topmostElementOver(popover))).toBe(true);
    });
  });

  /**
   * A 48svw cap is 187px on a 390px screen, under the 220px floor used from md up,
   * so a row that wants ~256px collapses its icon.
   */
  it("renders the menu wide enough for row icons on a narrow viewport", async () => {
    await page.viewport(390, 844);
    onTestFinished(async () => {
      await page.viewport(1280, 720);
    });

    try {
      await render(<NarrowViewportDropdownFixture />);

      await page.getByRole("button", {name: "Menu"}).click();
      await expect.element(page.getByRole("menuitem", {name: "System theme"})).toBeVisible();

      const popover = getDropdownPopover();
      const icon = popover.querySelector("svg");

      await Promise.all(popover.getAnimations().map((animation) => animation.finished));

      expect(popover.offsetWidth).toBeGreaterThanOrEqual(256);
      expect(popover.offsetWidth).toBeLessThanOrEqual(390 - 32);
      expect(icon).not.toBeNull();
      expect(icon!.getBoundingClientRect().width).toBeCloseTo(16, 0);
    } finally {
      await userEvent.keyboard("{Escape}");
      await page.viewport(1280, 720);
    }
  });
});
