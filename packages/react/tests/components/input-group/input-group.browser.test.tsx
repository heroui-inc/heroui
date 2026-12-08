import type {ReactNode} from "react";

import {render} from "@heroui/testing/browser";

import {Checkbox} from "@/components/checkbox";
import {InputGroup} from "@/components/input-group";
import {Label} from "@/components/label";
import {TextField} from "@/components/textfield";

import "@/styles.css";

const fixture = (suffix: ReactNode) => (
  <TextField aria-label="Amount">
    <InputGroup>
      <InputGroup.Prefix>$</InputGroup.Prefix>
      <InputGroup.Input />
      <InputGroup.Suffix>{suffix}</InputGroup.Suffix>
    </InputGroup>
  </TextField>
);

/** The parts of the group's settled computed style that the focus state changes. */
const focusStyleOf = async (element: Element) => {
  await Promise.all(element.getAnimations().map((animation) => animation.finished));
  const style = getComputedStyle(element);

  return {
    backgroundColor: style.backgroundColor,
    borderColor: style.borderColor,
    boxShadow: style.boxShadow,
    outlineStyle: style.outlineStyle,
  };
};

describe("InputGroup (browser)", () => {
  describe("focus state", () => {
    it("renders the focus state when the group's own input is focused", async () => {
      await render(fixture("USD"));
      const group = document.querySelector('[data-slot="input-group"]')!;
      const idle = await focusStyleOf(group);

      (document.querySelector('[data-slot="input-group-input"]') as HTMLInputElement).focus();

      expect(await focusStyleOf(group)).not.toEqual(idle);
    });

    it("renders no focus state when an input inside the suffix is focused", async () => {
      await render(
        fixture(
          <Checkbox>
            <Checkbox.Control>
              <Checkbox.Indicator />
            </Checkbox.Control>
            <Checkbox.Content>
              <Label>Round</Label>
            </Checkbox.Content>
          </Checkbox>,
        ),
      );
      const group = document.querySelector('[data-slot="input-group"]')!;
      const idle = await focusStyleOf(group);
      const checkboxInput = document.querySelector<HTMLInputElement>(
        '[data-slot="input-group-suffix"] input',
      )!;

      checkboxInput.focus();

      expect(document.activeElement).toBe(checkboxInput);
      expect(await focusStyleOf(group)).toEqual(idle);
    });
  });
});
