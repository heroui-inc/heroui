import type {ComponentProps} from "react";

import {render} from "@heroui/testing/browser";
import {page, userEvent} from "vitest/browser";

import {Checkbox} from "@/components/checkbox";
import {Table} from "@/components/table";

import {fillContrast} from "../../helpers/contrast";

import "@/styles.css";

const rows = [
  {id: "1", name: "Kate"},
  {id: "2", name: "John"},
];

type Variant = ComponentProps<typeof Checkbox>["variant"];

const selection = (label: string, variant?: Variant) => (
  <Checkbox aria-label={label} slot="selection" variant={variant}>
    <Checkbox.Content>
      <Checkbox.Control>
        <Checkbox.Indicator />
      </Checkbox.Control>
    </Checkbox.Content>
  </Checkbox>
);

const fixture = ({variant}: {variant?: Variant} = {}) => (
  <Table>
    <Table.ScrollContainer>
      <Table.Content aria-label="Team" selectionMode="multiple">
        <Table.Header>
          <Table.Column>{selection("Select all", variant)}</Table.Column>
          <Table.Column isRowHeader>Member</Table.Column>
        </Table.Header>
        <Table.Body>
          {rows.map((row) => (
            <Table.Row key={row.id} id={row.id}>
              <Table.Cell>{selection(`Select ${row.name}`, variant)}</Table.Cell>
              <Table.Cell>{row.name}</Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table.Content>
    </Table.ScrollContainer>
  </Table>
);

const fieldOf = (name: string) =>
  page.getByRole("checkbox", {name}).element().closest('[data-slot="checkbox"]')!;

const controlOf = (name: string) =>
  fieldOf(name).querySelector<HTMLElement>('[data-slot="checkbox-control"]')!;

/** Running CSS transitions on a checkbox field, its descendants, and their pseudo-elements. */
const transitionsIn = (field: Element) =>
  field
    .getAnimations({subtree: true})
    .filter((animation): animation is CSSTransition => animation instanceof CSSTransition)
    .map((transition) => {
      const effect = transition.effect as KeyframeEffect;

      return {
        property: transition.transitionProperty,
        target: `${(effect.target as Element).getAttribute("data-slot")}${effect.pseudoElement ?? ""}`,
      };
    });

describe("Table (browser)", () => {
  describe("select-all checkbox", () => {
    // Chrome composites `background-color` transitions through a paint worklet. When the
    // compositor finishes such a transition one frame before Blink does (a 200ms transition
    // ends exactly on a 60Hz vsync), that frame is painted with the transition's start color,
    // so the header flashed back to the indeterminate fill right after fading out (HHTA-1056).
    it("supports fading the indeterminate fill out without a background-color transition", async () => {
      await render(fixture());
      const header = fieldOf("Select all");

      await userEvent.click(controlOf("Select Kate"));
      expect(header).toHaveAttribute("data-indeterminate", "true");

      await userEvent.click(controlOf("Select Kate"));
      expect(header).not.toHaveAttribute("data-indeterminate");

      const transitions = transitionsIn(header);

      expect(transitions.filter(({property}) => property === "background-color")).toEqual([]);
      expect(transitions).toContainEqual({property: "opacity", target: "checkbox-control::before"});
    });

    for (const theme of ["light", "dark"] as const) {
      it(`renders the secondary fill at the same strength as the rows (${theme})`, async () => {
        await render(<div data-theme={theme}>{fixture({variant: "secondary"})}</div>);

        /** Contrast with the nearest ancestor that paints a background. */
        const contrastOf = (name: string) => {
          let backdrop = fieldOf(name).parentElement!;

          while (getComputedStyle(backdrop).backgroundColor === "rgba(0, 0, 0, 0)") {
            backdrop = backdrop.parentElement!;
          }

          return fillContrast(controlOf(name), backdrop);
        };

        // A hovered row has a translucent background, so keep the pointer on the header.
        await userEvent.hover(page.getByText("Member"));
        await expect
          .poll(() => Math.abs(contrastOf("Select all") - contrastOf("Select Kate")))
          .toBeLessThan(0.06);
      });
    }
  });
});
