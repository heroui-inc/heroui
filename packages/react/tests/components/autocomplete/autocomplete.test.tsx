import type {ReactNode} from "react";
import type {Key} from "react-aria-components";

import {User, act, cleanup, render, runAllTimers, screen, setupUser} from "@heroui/testing/helpers";
import {useFilter} from "react-aria-components/Autocomplete";

import {Autocomplete} from "@/components/autocomplete";
import {FieldError} from "@/components/field-error";
import {Label} from "@/components/label";
import {ListBox} from "@/components/list-box";
import {SearchField} from "@/components/search-field";

import {AutocompleteMultipleFixture} from "./fixtures";

const animals = [
  {id: "cat", name: "Cat"},
  {id: "dog", name: "Dog"},
  {id: "panda", name: "Panda"},
];

const AutocompleteExample = (props: {
  defaultOpen?: boolean;
  isOpen?: boolean;
  isDisabled?: boolean;
  isInvalid?: boolean;
  value?: Key | null;
  defaultValue?: Key;
  onChange?: (key: Key | null) => void;
  onClear?: () => void;
  popoverStyle?: React.ComponentProps<typeof Autocomplete.Popover>["style"];
  withClearButton?: boolean;
  indicatorChildren?: ReactNode;
  indicatorClassName?: string;
}) => {
  const {contains} = useFilter({sensitivity: "base"});

  return (
    <Autocomplete
      data-testid="autocomplete"
      defaultOpen={props.defaultOpen}
      defaultValue={props.defaultValue}
      isDisabled={props.isDisabled}
      isInvalid={props.isInvalid}
      isOpen={props.isOpen}
      placeholder="Select an animal"
      selectionMode="single"
      value={props.value}
      onChange={props.onChange}
      onClear={props.onClear}
    >
      <Label>Favorite Animal</Label>
      <Autocomplete.Trigger>
        <Autocomplete.Value />
        {props.withClearButton ? <Autocomplete.ClearButton /> : null}
        <Autocomplete.Indicator className={props.indicatorClassName}>
          {props.indicatorChildren}
        </Autocomplete.Indicator>
      </Autocomplete.Trigger>
      <Autocomplete.Popover style={props.popoverStyle}>
        <Autocomplete.Filter filter={contains}>
          <SearchField autoFocus aria-label="Search animals" name="search" variant="secondary">
            <SearchField.Group>
              <SearchField.SearchIcon />
              <SearchField.Input placeholder="Search animals..." />
              <SearchField.ClearButton />
            </SearchField.Group>
          </SearchField>
          <ListBox>
            {animals.map((item) => (
              <ListBox.Item key={item.id} id={item.id} textValue={item.name}>
                {item.name}
                <ListBox.ItemIndicator />
              </ListBox.Item>
            ))}
          </ListBox>
        </Autocomplete.Filter>
      </Autocomplete.Popover>
      {props.isInvalid ? <FieldError>Please choose an animal</FieldError> : null}
    </Autocomplete>
  );
};

describe("Autocomplete", () => {
  let user: ReturnType<typeof setupUser>;
  let testUtilUser: User;

  beforeEach(() => {
    vi.useFakeTimers({shouldAdvanceTime: true});
    user = setupUser({advanceTimers: vi.advanceTimersByTime});
    testUtilUser = new User({
      interactionType: "mouse",
      advanceTimer: vi.advanceTimersByTime,
    });
  });

  afterEach(() => {
    cleanup();
    runAllTimers();
    vi.useRealTimers();
  });

  it("exposes data-slots and BEM block", () => {
    render(<AutocompleteExample />);

    const root = screen.getByTestId("autocomplete");

    expect(root).toHaveAttribute("data-slot", "autocomplete");
    expect(root.className).toEqual(expect.stringContaining("autocomplete"));
    expect(document.querySelector('[data-slot="autocomplete-trigger"]')).not.toBeNull();
    expect(document.querySelector('[data-slot="autocomplete-value"]')).not.toBeNull();
  });

  it("exposes the indicator as the named, focusable trigger button", () => {
    render(<AutocompleteExample />);

    const button = screen.getByRole("button", {name: "Select an animal Favorite Animal"});

    expect(button).toHaveAttribute("data-slot", "autocomplete-indicator-button");
    expect(button).toHaveClass("autocomplete__indicator-button");
    expect(button).toHaveAttribute("aria-haspopup", "listbox");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button.querySelector('[data-slot="autocomplete-default-indicator"]')).not.toBeNull();
  });

  it("supports open, select, and value update via Select tester", async () => {
    const onChange = vi.fn();

    render(<AutocompleteExample onChange={onChange} />);

    const tester = testUtilUser.createTester("Select", {
      root: screen.getByTestId("autocomplete"),
    });

    expect(tester.getListbox()).toBeNull();

    await tester.open();
    runAllTimers();

    expect(tester.getListbox()).not.toBeNull();
    expect(document.querySelector('[data-slot="autocomplete-popover"]')).not.toBeNull();
    expect(screen.getByRole("searchbox", {name: "Search animals"})).toBeInTheDocument();
    expect(tester.getOptions()).toHaveLength(3);

    await tester.toggleOptionSelection({option: "Dog"});
    runAllTimers();

    expect(onChange).toHaveBeenCalledWith("dog");
    expect(tester.getListbox()).toBeNull();
    expect(screen.getByTestId("autocomplete")).toHaveTextContent("Dog");
  });

  it("exposes ClearButton and calls onClear", async () => {
    const onClear = vi.fn();
    const onChange = vi.fn();

    render(
      <AutocompleteExample
        withClearButton
        defaultValue="cat"
        onChange={onChange}
        onClear={onClear}
      />,
    );

    expect(document.querySelector('[data-slot="autocomplete-clear-button"]')).not.toBeNull();

    await user.click(document.querySelector('[data-slot="autocomplete-clear-button"]')!);
    runAllTimers();

    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it("supports disabled state", async () => {
    const onChange = vi.fn();

    render(<AutocompleteExample isDisabled onChange={onChange} />);

    const tester = testUtilUser.createTester("Select", {
      root: screen.getByTestId("autocomplete"),
    });

    expect(tester.getTrigger()).toBeDisabled();

    await tester.open();
    runAllTimers();

    expect(tester.getListbox()).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("renders FieldError when invalid", () => {
    render(<AutocompleteExample isInvalid />);

    expect(screen.getByText("Please choose an animal")).toBeInTheDocument();
    expect(document.querySelector('[data-slot="field-error"]')).not.toBeNull();
    expect(screen.getByTestId("autocomplete")).toHaveAttribute("data-invalid", "true");
  });

  describe("indicator", () => {
    const getIndicator = () =>
      document.querySelector('[data-slot="autocomplete-default-indicator"]');

    it("supports a deferred data-open while the root updates at once", () => {
      const {rerender} = render(<AutocompleteExample isOpen={false} />);
      const root = screen.getByTestId("autocomplete");

      rerender(<AutocompleteExample isOpen />);
      expect(root).toHaveAttribute("data-open", "true");
      expect(getIndicator()).not.toHaveAttribute("data-open");
      act(() => vi.advanceTimersByTime(50));
      expect(getIndicator()).toHaveAttribute("data-open", "true");

      rerender(<AutocompleteExample isOpen={false} />);
      expect(root).not.toHaveAttribute("data-open");
      expect(getIndicator()).toHaveAttribute("data-open", "true");
      act(() => vi.advanceTimersByTime(50));
      expect(getIndicator()).not.toHaveAttribute("data-open");
    });

    it("renders data-open on the first render when defaultOpen", () => {
      render(<AutocompleteExample defaultOpen />);

      expect(getIndicator()).toHaveAttribute("data-open", "true");
    });

    it("supports a custom indicator and keeps its className", () => {
      render(
        <AutocompleteExample
          indicatorChildren={<svg className="child-class" data-testid="custom-indicator" />}
          indicatorClassName="part-class"
        />,
      );

      const indicator = screen.getByTestId("custom-indicator");

      expect(indicator).toHaveClass("autocomplete__indicator", "child-class", "part-class");
      expect(indicator).toHaveAttribute("data-slot", "autocomplete-indicator");
    });
  });

  describe("multiple selection with tags", () => {
    it("removes the tag on the first press without opening the popover", async () => {
      const onRemove = vi.fn();

      render(<AutocompleteMultipleFixture onRemove={onRemove} />);

      expect(screen.getAllByRole("row")).toHaveLength(3);

      await user.click(screen.getByRole("button", {name: "Remove tag Dog"}));
      runAllTimers();

      expect(onRemove).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("row", {name: "Dog"})).toBeNull();
      expect(screen.getByRole("row", {name: "Cat"})).toBeInTheDocument();
      expect(screen.getByRole("row", {name: "Panda"})).toBeInTheDocument();

      // A press on a control inside the trigger must not toggle the dropdown, otherwise the
      // next press is swallowed dismissing the popover instead of removing a tag.
      expect(screen.queryByRole("listbox")).toBeNull();
      expect(document.querySelector('[data-slot="autocomplete-popover"]')).toBeNull();
    });
  });

  describe("popover style prop merging", () => {
    it("merges an object style prop while preserving --trigger-width", () => {
      render(<AutocompleteExample defaultOpen popoverStyle={{borderColor: "rgb(37, 99, 235)"}} />);

      const popover = document.querySelector<HTMLElement>('[data-slot="autocomplete-popover"]')!;

      expect(popover).not.toBeNull();
      expect(popover.style.borderColor).toBe("rgb(37, 99, 235)");
      expect(popover.style.getPropertyValue("--trigger-width")).toBe("0px");
    });

    it("merges a function style prop receiving render props while preserving --trigger-width", () => {
      const styleFn = vi.fn((renderProps) => ({
        borderColor: renderProps.placement ? "rgb(16, 185, 129)" : "rgb(37, 99, 235)",
      }));

      render(<AutocompleteExample defaultOpen popoverStyle={styleFn} />);

      const popover = document.querySelector<HTMLElement>('[data-slot="autocomplete-popover"]')!;

      expect(popover).not.toBeNull();
      expect(styleFn).toHaveBeenCalledWith(
        expect.objectContaining({
          placement: "bottom",
        }),
      );
      expect(popover.style.borderColor).toBe("rgb(16, 185, 129)");
      expect(popover.style.getPropertyValue("--trigger-width")).toBe("0px");
    });
  });
});
