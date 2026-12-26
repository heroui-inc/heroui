import {render} from "@heroui/testing/browser";
import {page, userEvent} from "vitest/browser";

import {Checkbox} from "@/components/checkbox";
import {Table} from "@/components/table";

import "@/styles.css";

const rows = [
  {id: "1", name: "Kate"},
  {id: "2", name: "John"},
];

const selection = (label: string) => (
  <Checkbox aria-label={label} slot="selection">
    <Checkbox.Content>
      <Checkbox.Control>
        <Checkbox.Indicator />
      </Checkbox.Control>
    </Checkbox.Content>
  </Checkbox>
);

const fixture = () => (
  <Table>
    <Table.ScrollContainer>
      <Table.Content aria-label="Team" selectionMode="multiple">
        <Table.Header>
          <Table.Column>{selection("Select all")}</Table.Column>
          <Table.Column isRowHeader>Member</Table.Column>
        </Table.Header>
        <Table.Body>
          {rows.map((row) => (
            <Table.Row key={row.id} id={row.id}>
              <Table.Cell>{selection(`Select ${row.name}`)}</Table.Cell>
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

/** Record every CSS transition that starts on a field, its descendants, or their pseudo-elements. */
const recordTransitions = (field: Element) => {
  const started: {property: string; target: string}[] = [];

  field.addEventListener("transitionrun", (event) => {
    const {propertyName, pseudoElement, target} = event as TransitionEvent;

    started.push({
      property: propertyName,
      target: `${(target as Element).getAttribute("data-slot")}${pseudoElement}`,
    });
  });

  return started;
};

/** Wait until nothing is animating on a field, its descendants, or their pseudo-elements. */
const settled = (field: Element) =>
  expect.poll(() => field.getAnimations({subtree: true}).length).toBe(0);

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

      // The pointer may have started on the header, whose hover color is still fading back.
      await settled(header);
      const transitions = recordTransitions(header);

      await userEvent.click(controlOf("Select Kate"));
      expect(header).not.toHaveAttribute("data-indeterminate");

      await expect
        .poll(() => transitions)
        .toContainEqual({property: "opacity", target: "checkbox-control::before"});
      await settled(header);
      expect(transitions.filter(({property}) => property === "background-color")).toEqual([]);
    });
  });
});
