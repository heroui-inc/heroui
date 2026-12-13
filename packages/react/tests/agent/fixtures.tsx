import type {AgentComponentOptions} from "@/agent";

import {parseDate} from "@internationalized/date";
import {useRef, useState} from "react";

import {useAgentComponent} from "@/agent";
import {Accordion} from "@/components/accordion";
import {Autocomplete} from "@/components/autocomplete";
import {Button} from "@/components/button";
import {Checkbox} from "@/components/checkbox";
import {ComboBox} from "@/components/combo-box";
import {DateField} from "@/components/date-field";
import {DatePicker} from "@/components/date-picker";
import {DateRangePicker} from "@/components/date-range-picker";
import {Description} from "@/components/description";
import {Dropdown} from "@/components/dropdown";
import {Input} from "@/components/input";
import {Label} from "@/components/label";
import {ListBox} from "@/components/list-box";
import {Modal} from "@/components/modal";
import {NumberField} from "@/components/number-field";
import {Radio} from "@/components/radio";
import {RadioGroup} from "@/components/radio-group";
import {SearchField} from "@/components/search-field";
import {Select} from "@/components/select";
import {Slider} from "@/components/slider";
import {Switch} from "@/components/switch";
import {Tabs} from "@/components/tabs";
import {TextArea} from "@/components/textarea";
import {TextField} from "@/components/textfield";
import {TimeField} from "@/components/time-field";
import {ToggleButton} from "@/components/toggle-button";
import {ToggleButtonGroup} from "@/components/toggle-button-group";

export type SettingsFixtureProps = {
  onDelete?: () => void;
  onMenuAction?: (key: unknown) => void;
  onNameChange?: (value: string) => void;
  onRegionChange?: (value: unknown) => void;
  onSave?: () => void;
};

const REGIONS = [
  {id: "europe", name: "Europe"},
  {id: "north-america", name: "North America"},
  {id: "asia-pacific", name: "Asia Pacific"},
];

/** A project settings page that uses the components an agent meets most often. */
export const SettingsFixture = (props: SettingsFixtureProps = {}) => (
  <main>
    <TextField defaultValue="Apollo" name="name" onChange={props.onNameChange}>
      <Label>Project name</Label>
      <Input placeholder="Name your project" />
      <Description>Shown to your team</Description>
    </TextField>

    <TextField name="password" type="password">
      <Label>Password</Label>
      <Input />
    </TextField>

    <Select defaultValue="europe" placeholder="Select a region" onChange={props.onRegionChange}>
      <Label>Region</Label>
      <Select.Trigger>
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          {REGIONS.map((region) => (
            <ListBox.Item key={region.id} id={region.id} textValue={region.name}>
              {region.name}
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>

    <ComboBox>
      <Label>Owner</Label>
      <ComboBox.InputGroup>
        <Input placeholder="Search people" />
        <ComboBox.Trigger />
      </ComboBox.InputGroup>
      <ComboBox.Popover>
        <ListBox>
          <ListBox.Item id="ada" textValue="Ada Lovelace">
            Ada Lovelace
          </ListBox.Item>
          <ListBox.Item id="grace" textValue="Grace Hopper">
            Grace Hopper
          </ListBox.Item>
        </ListBox>
      </ComboBox.Popover>
    </ComboBox>

    <Checkbox>
      <Checkbox.Content>
        <Checkbox.Control>
          <Checkbox.Indicator />
        </Checkbox.Control>
        Email notifications
      </Checkbox.Content>
    </Checkbox>

    <Switch>
      <Switch.Content>
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
        Public project
      </Switch.Content>
    </Switch>

    <RadioGroup defaultValue="free">
      <Label>Plan</Label>
      <Radio value="free">
        <Radio.Content>
          <Radio.Control>
            <Radio.Indicator />
          </Radio.Control>
          Free
        </Radio.Content>
      </Radio>
      <Radio value="pro">
        <Radio.Content>
          <Radio.Control>
            <Radio.Indicator />
          </Radio.Control>
          Pro
        </Radio.Content>
      </Radio>
    </RadioGroup>

    <Slider defaultValue={30}>
      <Label>Volume</Label>
      <Slider.Output />
      <Slider.Track>
        <Slider.Fill />
        <Slider.Thumb />
      </Slider.Track>
    </Slider>

    <NumberField defaultValue={3}>
      <Label>Seats</Label>
      <NumberField.Group>
        <NumberField.DecrementButton />
        <NumberField.Input />
        <NumberField.IncrementButton />
      </NumberField.Group>
    </NumberField>

    <DateField defaultValue={parseDate("2026-01-02")}>
      <Label>Due date</Label>
      <DateField.Group>
        <DateField.Input>{(segment) => <DateField.Segment segment={segment} />}</DateField.Input>
      </DateField.Group>
    </DateField>

    <Tabs>
      <Tabs.ListContainer>
        <Tabs.List aria-label="Sections">
          <Tabs.Tab id="general">General</Tabs.Tab>
          <Tabs.Tab id="billing">Billing</Tabs.Tab>
        </Tabs.List>
      </Tabs.ListContainer>
      <Tabs.Panel id="general">General settings</Tabs.Panel>
      <Tabs.Panel id="billing">Billing settings</Tabs.Panel>
    </Tabs>

    <Accordion>
      <Accordion.Item id="advanced">
        <Accordion.Heading>
          <Accordion.Trigger>Advanced</Accordion.Trigger>
        </Accordion.Heading>
        <Accordion.Panel>
          <Accordion.Body>
            <TextField name="webhook">
              <Label>Webhook URL</Label>
              <Input />
            </TextField>
          </Accordion.Body>
        </Accordion.Panel>
      </Accordion.Item>
    </Accordion>

    <Dropdown>
      <Button aria-label="More actions">More</Button>
      <Dropdown.Popover>
        <Dropdown.Menu onAction={props.onMenuAction}>
          <Dropdown.Item id="duplicate" textValue="Duplicate">
            Duplicate
          </Dropdown.Item>
          <Dropdown.Item id="archive" textValue="Archive">
            Archive
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>

    <Modal>
      <Button>Invite member</Button>
      <Modal.Backdrop>
        <Modal.Container>
          <Modal.Dialog>
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>Invite a member</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <TextField name="email">
                <Label>Email</Label>
                <Input />
              </TextField>
            </Modal.Body>
            <Modal.Footer>
              <Button slot="close">Send invite</Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>

    <section data-agent-hidden>
      <TextField name="recovery">
        <Label>Recovery code</Label>
        <Input defaultValue="1234-5678" />
      </TextField>
    </section>

    <div data-agent-secret>
      <TextField defaultValue="12-3456789" name="tax">
        <Label>Tax ID</Label>
        <Input />
      </TextField>
    </div>

    <Button data-agent-confirm="Deletes the project for everyone" onPress={props.onDelete}>
      Delete project
    </Button>
    <Button onPress={props.onSave}>Save</Button>
  </main>
);

export type RatingFixtureProps = Partial<AgentComponentOptions> & {
  onRate?: (value: number) => void;
};

/** A component the library doesn't ship, registered with the bridge by its author. */
export const RatingFixture = ({onRate, ...options}: RatingFixtureProps = {}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState(0);

  useAgentComponent(ref, {
    actions: {
      rate: (next: number) => {
        setValue(next);
        onRate?.(next);
      },
    },
    component: "rating",
    state: () => ({value}),
    ...options,
  });

  return (
    <div ref={ref} aria-label="Your rating" role="group">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          aria-pressed={star <= value}
          type="button"
          onClick={() => setValue(star)}
        >
          {star}
        </button>
      ))}
    </div>
  );
};

export type PickersFixtureProps = {
  onDateChange?: (value: unknown) => void;
  onRangeChange?: (value: unknown) => void;
  onStateChange?: (value: unknown) => void;
  onTimeChange?: (value: unknown) => void;
};

/** Date, time, and searchable pickers, which the bridge drives without opening their popups. */
export const PickersFixture = (props: PickersFixtureProps) => (
  <main>
    <DatePicker name="launch" onChange={props.onDateChange}>
      <Label>Launch date</Label>
      <DateField.Group>
        <DateField.Input>{(segment) => <DateField.Segment segment={segment} />}</DateField.Input>
        <DateField.Suffix>
          <DatePicker.Trigger>
            <DatePicker.TriggerIndicator />
          </DatePicker.Trigger>
        </DateField.Suffix>
      </DateField.Group>
    </DatePicker>
    <DateRangePicker endName="tripEnd" startName="tripStart" onChange={props.onRangeChange}>
      <Label>Trip dates</Label>
      <DateField.Group>
        <DateField.Input slot="start">
          {(segment) => <DateField.Segment segment={segment} />}
        </DateField.Input>
        <DateRangePicker.RangeSeparator />
        <DateField.Input slot="end">
          {(segment) => <DateField.Segment segment={segment} />}
        </DateField.Input>
        <DateField.Suffix>
          <DateRangePicker.Trigger>
            <DateRangePicker.TriggerIndicator />
          </DateRangePicker.Trigger>
        </DateField.Suffix>
      </DateField.Group>
    </DateRangePicker>
    <TimeField name="standup" onChange={props.onTimeChange}>
      <Label>Standup time</Label>
      <DateField.Group>
        <DateField.Input>{(segment) => <DateField.Segment segment={segment} />}</DateField.Input>
      </DateField.Group>
    </TimeField>
    <Autocomplete name="state" placeholder="Select a state" onChange={props.onStateChange}>
      <Label>State</Label>
      <Autocomplete.Trigger>
        <Autocomplete.Value />
        <Autocomplete.Indicator />
      </Autocomplete.Trigger>
      <Autocomplete.Popover>
        <Autocomplete.Filter>
          <SearchField aria-label="Search states">
            <SearchField.Group>
              <SearchField.Input placeholder="Search" />
            </SearchField.Group>
          </SearchField>
          <ListBox>
            <ListBox.Item id="florida" textValue="Florida">
              Florida
            </ListBox.Item>
            <ListBox.Item id="texas" textValue="Texas">
              Texas
            </ListBox.Item>
          </ListBox>
        </Autocomplete.Filter>
      </Autocomplete.Popover>
    </Autocomplete>
  </main>
);

export type MarksFixtureProps = {
  onMenuAction?: (key: unknown) => void;
  onPlanChange?: (value: unknown) => void;
};

/** Marks on items inside popups, a disabled choice, a mixed checkbox, and text an agent must not read. */
export const MarksFixture = (props: MarksFixtureProps) => {
  const [all, setAll] = useState<boolean | "mixed">("mixed");

  return (
    <main>
      <Dropdown>
        <Button aria-label="Project actions">Actions</Button>
        <Dropdown.Popover>
          <Dropdown.Menu onAction={props.onMenuAction}>
            <Dropdown.Item id="rename" textValue="Rename">
              Rename
            </Dropdown.Item>
            <Dropdown.Item
              data-agent-confirm="Deletes the project for everyone"
              id="delete"
              textValue="Delete"
            >
              Delete
            </Dropdown.Item>
            <Dropdown.Item data-agent-hidden id="transfer" textValue="Transfer">
              Transfer
            </Dropdown.Item>
          </Dropdown.Menu>
        </Dropdown.Popover>
      </Dropdown>

      <Select defaultValue="free" disabledKeys={["enterprise"]} onChange={props.onPlanChange}>
        <Label>Plan</Label>
        <Select.Trigger>
          <Select.Value />
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover>
          <ListBox>
            <ListBox.Item id="free" textValue="Free">
              Free
            </ListBox.Item>
            <ListBox.Item id="pro" textValue="Pro">
              Pro
            </ListBox.Item>
            <ListBox.Item id="enterprise" textValue="Enterprise">
              Enterprise
            </ListBox.Item>
          </ListBox>
        </Select.Popover>
      </Select>

      <Checkbox
        isIndeterminate={all === "mixed"}
        isSelected={all === true}
        onChange={(selected) => setAll(selected)}
      >
        <Checkbox.Content>
          <Checkbox.Control>
            <Checkbox.Indicator />
          </Checkbox.Control>
          Select all
        </Checkbox.Content>
      </Checkbox>

      <div aria-label="Account summary" role="dialog">
        Plan renews monthly.
        <span data-agent-hidden> Balance: $12,340.</span>
        <div data-agent-secret>
          Tier: <span data-slot="select-value">Gold</span>
        </div>
      </div>
    </main>
  );
};

/** A registered component whose root element changes with `editing`. */
export const SwappingRatingFixture = ({editing = false}: {editing?: boolean}) => {
  const ref = useRef<HTMLDivElement>(null);

  useAgentComponent(ref, {component: "rating", state: () => ({editing})});

  return editing ? (
    <div key="editing" ref={ref} aria-label="Edit rating" role="group" />
  ) : (
    <div key="viewing" ref={ref} aria-label="Your rating" role="group" />
  );
};

export type StateFixtureProps = {
  onCurrencyChange?: (value: string) => void;
};

/** Custom components whose values are a set and an object, and a plain native select. */
export const StateFixture = ({onCurrencyChange}: StateFixtureProps) => {
  const tagsRef = useRef<HTMLDivElement>(null);
  const filtersRef = useRef<HTMLDivElement>(null);
  const [tags, setTags] = useState(() => new Set(["design"]));
  const [filters, setFilters] = useState({owner: "me", status: "open"});

  useAgentComponent(tagsRef, {
    actions: {
      add: (tag: string) => setTags((current) => new Set([...current, tag])),
      rebuild: () => setTags((current) => new Set([...current].reverse())),
    },
    component: "tags",
    state: () => ({value: tags}),
  });

  useAgentComponent(filtersRef, {
    actions: {
      // Same content, keys in another order.
      reorder: () => setFilters((current) => ({status: current.status, owner: current.owner})),
    },
    component: "filters",
    state: () => ({value: filters}),
  });

  return (
    <main>
      <div ref={tagsRef} aria-label="Tags" role="group" />
      <div ref={filtersRef} aria-label="Filters" role="group" />
      <select
        aria-label="Currency"
        defaultValue="usd"
        onChange={(event) => onCurrencyChange?.(event.target.value)}
      >
        <option value="usd">US dollar</option>
        <option value="eur">Euro</option>
      </select>
    </main>
  );
};

export type SyncFixtureProps = {
  onBudgetCommit?: (value: unknown) => void;
  onRemove?: (name: string) => void;
  onStatusChange?: (value: unknown) => void;
};

const MEMBERS = ["Jane Doe", "John Roe"];

/**
 * Behaviors synced from upstream: a change the app refuses, buttons named by their row,
 * marks on chosen and released items, limits on text, and content kept from agents.
 */
export const SyncFixture = (props: SyncFixtureProps) => {
  const [align, setAlign] = useState(new Set<string | number>(["left"]));

  return (
    <main>
      {/* The app keeps its value, whatever is chosen. */}
      <Select value="europe" onChange={() => {}}>
        <Label>Locked region</Label>
        <Select.Trigger>
          <Select.Value />
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover>
          <ListBox>
            {REGIONS.map((region) => (
              <ListBox.Item key={region.id} id={region.id} textValue={region.name}>
                {region.name}
              </ListBox.Item>
            ))}
          </ListBox>
        </Select.Popover>
      </Select>

      <ul aria-label="Members">
        {MEMBERS.map((name) => (
          <li key={name}>
            <span>{name}</span>
            <Button>Edit</Button>
            <Button onPress={() => props.onRemove?.(name)}>Remove</Button>
          </li>
        ))}
      </ul>

      <Slider defaultValue={1000} maxValue={5000} onChangeEnd={props.onBudgetCommit}>
        <Label>Budget</Label>
        <Slider.Output />
        <Slider.Track>
          <Slider.Fill />
          <Slider.Thumb />
        </Slider.Track>
      </Slider>

      <RadioGroup defaultValue="published" onChange={props.onStatusChange}>
        <Label>Status</Label>
        <Radio data-agent-confirm="Unpublishes the post" value="published">
          <Radio.Content>
            <Radio.Control>
              <Radio.Indicator />
            </Radio.Control>
            Published
          </Radio.Content>
        </Radio>
        <Radio value="draft">
          <Radio.Content>
            <Radio.Control>
              <Radio.Indicator />
            </Radio.Control>
            Draft
          </Radio.Content>
        </Radio>
        <div data-agent-hidden>
          <Radio value="vault">
            <Radio.Content>
              <Radio.Control>
                <Radio.Indicator />
              </Radio.Control>
              Vault 9931
            </Radio.Content>
          </Radio>
        </div>
      </RadioGroup>

      <ToggleButtonGroup
        aria-label="Alignment"
        selectedKeys={align}
        selectionMode="single"
        onSelectionChange={(keys) => setAlign(new Set(keys))}
      >
        <ToggleButton id="left">Left</ToggleButton>
        <ToggleButton id="center">Center</ToggleButton>
        <ToggleButton id="right">Right</ToggleButton>
      </ToggleButtonGroup>

      <Select defaultValue={["viewer", "admin"]} selectionMode="multiple">
        <Label>Roles</Label>
        <Select.Trigger>
          <Select.Value />
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover>
          <ListBox selectionMode="multiple">
            <ListBox.Item id="viewer" textValue="Viewer">
              Viewer
            </ListBox.Item>
            <ListBox.Item data-agent-confirm="Removes admin access" id="admin" textValue="Admin">
              Admin
            </ListBox.Item>
          </ListBox>
        </Select.Popover>
      </Select>

      <TextField name="code">
        <Label>Code</Label>
        <Input maxLength={5} />
      </TextField>

      <ComboBox isReadOnly defaultInputValue="Ada Lovelace">
        <Label>Reviewer</Label>
        <ComboBox.InputGroup>
          <Input />
          <ComboBox.Trigger />
        </ComboBox.InputGroup>
        <ComboBox.Popover>
          <ListBox>
            <ListBox.Item id="ada" textValue="Ada Lovelace">
              Ada Lovelace
            </ListBox.Item>
          </ListBox>
        </ComboBox.Popover>
      </ComboBox>

      <span data-agent-hidden id="payroll-name">
        Payroll 2210
      </span>
      <Button aria-label="Team" aria-labelledby="payroll-name">
        Open
      </Button>

      <div aria-hidden="true">
        <Checkbox>
          <Checkbox.Content>
            <Checkbox.Control>
              <Checkbox.Indicator />
            </Checkbox.Control>
            Hidden from assistive technology
          </Checkbox.Content>
        </Checkbox>
      </div>

      <div aria-label="Delete workspace" role="dialog">
        <h2>Delete workspace</h2>
        <p>{"Everything in the workspace is removed. ".repeat(12)}</p>
        <div data-agent-secret>
          <TextField defaultValue="sk-123" name="key">
            <Label>API key</Label>
            <TextArea />
          </TextField>
        </div>
        <Button>Cancel</Button>
        <Button>Delete</Button>
      </div>
    </main>
  );
};

export const LabelledSwitch = ({
  label,
  onChange,
}: {
  label: string;
  onChange?: (isSelected: boolean) => void;
}) => (
  <Switch onChange={onChange}>
    <Switch.Content>
      <Switch.Control>
        <Switch.Thumb />
      </Switch.Control>
      {label}
    </Switch.Content>
  </Switch>
);

interface PlacesFixtureProps {
  /** `"hidden"` force mounts every panel but the one shown at first. */
  forceMount?: boolean | "hidden";
  onTab?: (key: unknown) => void;
  onSlackDeploys?: (isSelected: boolean) => void;
}

/** Fields behind tabs and accordion sections, some sharing a label. */
export const PlacesFixture = ({forceMount, onSlackDeploys, onTab}: PlacesFixtureProps) => (
  <main>
    <Tabs defaultSelectedKey="email" onSelectionChange={onTab}>
      <Tabs.ListContainer>
        <Tabs.List aria-label="Channels">
          <Tabs.Tab id="email">Email</Tabs.Tab>
          <Tabs.Tab id="slack">Slack</Tabs.Tab>
          <Tabs.Tab data-agent-confirm="Publishes the channel" id="publish">
            Publish
          </Tabs.Tab>
        </Tabs.List>
      </Tabs.ListContainer>
      <Tabs.Panel id="email" shouldForceMount={forceMount === true}>
        <LabelledSwitch label="Deploy failures" />
        <LabelledSwitch label="Digest" />
      </Tabs.Panel>
      <Tabs.Panel id="slack" shouldForceMount={!!forceMount}>
        <LabelledSwitch label="Deploy failures" onChange={onSlackDeploys} />
        <LabelledSwitch label="Digest" />
        <TextField>
          <Label>Channel webhook</Label>
          <Input />
        </TextField>
      </Tabs.Panel>
      <Tabs.Panel id="publish" shouldForceMount={!!forceMount}>
        <LabelledSwitch label="Go live" />
      </Tabs.Panel>
    </Tabs>

    <Accordion allowsMultipleExpanded>
      <Accordion.Item id="billing">
        <Accordion.Heading>
          <Accordion.Trigger>Billing</Accordion.Trigger>
        </Accordion.Heading>
        <Accordion.Panel>
          <Accordion.Body>
            <LabelledSwitch label="Auto renew" />
            <ul>
              {["Invoice 1001", "Invoice 1002", "Invoice 1003", "Invoice 1004"].map((name) => (
                <li key={name}>
                  {name} <Button>Download</Button>
                </li>
              ))}
            </ul>
          </Accordion.Body>
        </Accordion.Panel>
      </Accordion.Item>
      <Accordion.Item id="security">
        <Accordion.Heading>
          <Accordion.Trigger>Security</Accordion.Trigger>
        </Accordion.Heading>
        <Accordion.Panel>
          <Accordion.Body>
            <LabelledSwitch label="Auto renew" />
            <TextField>
              <Label>Recovery email</Label>
              <Input />
            </TextField>
          </Accordion.Body>
        </Accordion.Panel>
      </Accordion.Item>
    </Accordion>

    <section aria-label="Push">
      <LabelledSwitch label="Enabled" />
    </section>
    <section aria-label="SMS">
      <LabelledSwitch label="Enabled" />
    </section>
  </main>
);

/** A combo box that holds several items, one of them marked. */
export const AnimalsFixture = ({onChange}: {onChange?: (keys: unknown) => void}) => (
  <ComboBox defaultValue={["cat"]} selectionMode="multiple" onChange={onChange}>
    <Label>Animals</Label>
    <ComboBox.InputGroup>
      <Input placeholder="Search animals" />
      <ComboBox.Trigger />
    </ComboBox.InputGroup>
    <ComboBox.Value placeholder="No animals" />
    <ComboBox.Popover>
      <ListBox selectionMode="multiple">
        <ListBox.Item id="cat" textValue="Cat">
          Cat
        </ListBox.Item>
        <ListBox.Item id="dog" textValue="Dog">
          Dog
        </ListBox.Item>
        <ListBox.Item id="panda" textValue="Panda">
          Panda
        </ListBox.Item>
        <ListBox.Item data-agent-confirm="Adopts a snake" id="snake" textValue="Snake">
          Snake
        </ListBox.Item>
      </ListBox>
    </ComboBox.Popover>
  </ComboBox>
);
