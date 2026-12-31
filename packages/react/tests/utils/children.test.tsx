import type {ReactElement, ReactNode} from "react";

import {render, ssrSmoke} from "@heroui/testing/helpers";

import {Accordion} from "@/components/accordion";
import {Autocomplete} from "@/components/autocomplete";
import {Breadcrumbs} from "@/components/breadcrumbs";
import {Disclosure} from "@/components/disclosure";
import {NumberField} from "@/components/number-field";
import {Popover} from "@/components/popover";
import {Select} from "@/components/select";
import {Table} from "@/components/table";
import {Tooltip} from "@/components/tooltip";
import {getElementChild} from "@/utils/children";

import {serverElement} from "../helpers/server-element";

const icon = <svg data-testid="custom-icon" />;

describe("getElementChild", () => {
  it("returns a plain element", () => {
    expect(getElementChild(icon)).toBe(icon);
  });

  it("resolves an element passed from a server component", () => {
    expect(getElementChild(serverElement(icon))).toBe(icon);
  });

  it.each([
    ["undefined", undefined],
    ["null", null],
    ["false", false],
    ["text", "text"],
    ["several elements", [<svg key="a" />, <svg key="b" />]],
  ])("returns null for %s", (_, children) => {
    expect(getElementChild(children)).toBeNull();
  });
});

describe("Custom icons passed from a server component", () => {
  const inline: [string, (children: ReactNode) => ReactElement][] = [
    [
      "Accordion.Indicator",
      (children) => (
        <Accordion>
          <Accordion.Item id="item">
            <Accordion.Heading>
              <Accordion.Trigger>
                Item
                <Accordion.Indicator>{children}</Accordion.Indicator>
              </Accordion.Trigger>
            </Accordion.Heading>
          </Accordion.Item>
        </Accordion>
      ),
    ],
    [
      "Autocomplete.Indicator",
      (children) => (
        <Autocomplete aria-label="Autocomplete">
          <Autocomplete.Trigger>
            <Autocomplete.Indicator>{children}</Autocomplete.Indicator>
          </Autocomplete.Trigger>
        </Autocomplete>
      ),
    ],
    [
      "Disclosure.Indicator",
      (children) => (
        <Disclosure>
          <Disclosure.Heading>
            <Disclosure.Indicator>{children}</Disclosure.Indicator>
          </Disclosure.Heading>
        </Disclosure>
      ),
    ],
    [
      "NumberField.IncrementButton",
      (children) => (
        <NumberField aria-label="Number" defaultValue={1}>
          <NumberField.Group>
            <NumberField.Input />
            <NumberField.IncrementButton>{children}</NumberField.IncrementButton>
          </NumberField.Group>
        </NumberField>
      ),
    ],
    [
      "NumberField.DecrementButton",
      (children) => (
        <NumberField aria-label="Number" defaultValue={1}>
          <NumberField.Group>
            <NumberField.DecrementButton>{children}</NumberField.DecrementButton>
            <NumberField.Input />
          </NumberField.Group>
        </NumberField>
      ),
    ],
    [
      "Select.Indicator",
      (children) => (
        <Select aria-label="Select">
          <Select.Trigger>
            <Select.Value />
            <Select.Indicator>{children}</Select.Indicator>
          </Select.Trigger>
        </Select>
      ),
    ],
  ];

  it.each(inline)("renders in %s without hydration mismatch", async (_, renderPart) => {
    const {html} = await ssrSmoke(renderPart(icon), {serverUi: renderPart(serverElement(icon))});

    expect(html).toContain('data-testid="custom-icon"');
  });

  it("renders in Popover.Arrow", () => {
    const {getByTestId} = render(
      <Popover defaultOpen>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Content>
          <Popover.Arrow>{serverElement(icon)}</Popover.Arrow>
          <Popover.Dialog aria-label="Dialog">Content</Popover.Dialog>
        </Popover.Content>
      </Popover>,
    );

    expect(getByTestId("custom-icon")).toHaveAttribute("data-slot", "popover-overlay-arrow");
  });

  it("renders in Tooltip.Arrow", () => {
    const {getByTestId} = render(
      <Tooltip defaultOpen>
        <Tooltip.Trigger>Target</Tooltip.Trigger>
        <Tooltip.Content>
          <Tooltip.Arrow>{serverElement(icon)}</Tooltip.Arrow>
          Content
        </Tooltip.Content>
      </Tooltip>,
    );

    expect(getByTestId("custom-icon")).toHaveAttribute("data-slot", "overlay-arrow");
  });

  it("styles the separator in Breadcrumbs", () => {
    const {getByTestId} = render(
      <Breadcrumbs separator={serverElement(icon)}>
        <Breadcrumbs.Item href="/">Home</Breadcrumbs.Item>
        <Breadcrumbs.Item>Current</Breadcrumbs.Item>
      </Breadcrumbs>,
    );

    expect(getByTestId("custom-icon")).toHaveAttribute("data-slot", "breadcrumbs-separator");
    expect(getByTestId("custom-icon")).toHaveClass("breadcrumbs__separator");
  });

  it("styles the indicator in Table.SortableColumnHeader", () => {
    const {getByTestId} = render(
      <Table>
        <Table.SortableColumnHeader indicator={serverElement(icon)} sortDirection="descending">
          Name
        </Table.SortableColumnHeader>
      </Table>,
    );

    expect(getByTestId("custom-icon")).toHaveAttribute(
      "data-slot",
      "table-sortable-column-indicator",
    );
    expect(getByTestId("custom-icon")).toHaveAttribute("data-direction", "descending");
    expect(getByTestId("custom-icon")).toHaveClass("table__sortable-column-indicator");
  });
});
