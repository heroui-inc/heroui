import type {ReactNode} from "react";
import type {Key} from "react-aria-components";

import {FieldError} from "@/components/field-error";
import {Label} from "@/components/label";
import {ListBox} from "@/components/list-box";
import {Select} from "@/components/select";

export type SelectFixtureProps = {
  defaultOpen?: boolean;
  isOpen?: boolean;
  isDisabled?: boolean;
  isTriggerDisabled?: boolean;
  isInvalid?: boolean;
  value?: string;
  defaultValue?: string;
  onChange?: (key: Key | null) => void;
  onClear?: () => void;
  withClearButton?: boolean;
  clearButtonChildren?: ReactNode;
  indicatorChildren?: ReactNode;
  indicatorClassName?: string;
};

export const SelectFixture = (props: SelectFixtureProps = {}) => (
  <Select
    data-testid="select"
    defaultOpen={props.defaultOpen}
    defaultValue={props.defaultValue}
    isDisabled={props.isDisabled}
    isInvalid={props.isInvalid}
    isOpen={props.isOpen}
    placeholder="Select one"
    value={props.value}
    onChange={props.onChange}
    onClear={props.onClear}
  >
    <Label>State</Label>
    <Select.Trigger isDisabled={props.isTriggerDisabled}>
      <Select.Value />
      {props.withClearButton ? (
        <Select.ClearButton data-testid="select-clear-button">
          {props.clearButtonChildren}
        </Select.ClearButton>
      ) : null}
      <Select.Indicator className={props.indicatorClassName}>
        {props.indicatorChildren}
      </Select.Indicator>
    </Select.Trigger>
    <Select.Popover>
      <ListBox>
        <ListBox.Item id="florida" textValue="Florida">
          Florida
          <ListBox.ItemIndicator />
        </ListBox.Item>
        <ListBox.Item id="california" textValue="California">
          California
          <ListBox.ItemIndicator />
        </ListBox.Item>
        <ListBox.Item id="texas" textValue="Texas">
          Texas
          <ListBox.ItemIndicator />
        </ListBox.Item>
      </ListBox>
    </Select.Popover>
    {props.isInvalid ? <FieldError>Please choose a state</FieldError> : null}
  </Select>
);
