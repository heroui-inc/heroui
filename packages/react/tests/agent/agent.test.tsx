import type {Agent, AgentChange, AgentComponent} from "@/agent";

import {cleanup, render, screen, setupUser} from "@heroui/testing/helpers";
import {useRef} from "react";

import {createAgent, getChangeSource, useAgentComponent} from "@/agent";

import {
  AnimalsFixture,
  LabelledSwitch,
  MarksFixture,
  PickersFixture,
  PlacesFixture,
  RatingFixture,
  SettingsFixture,
  StateFixture,
  SwappingRatingFixture,
  SyncFixture,
} from "./fixtures";

const byLabel = (components: AgentComponent[], label: string) =>
  components.find((component) => component.label === label);

const run = (agent: Agent, ...steps: Parameters<Agent["act"]>[0]["steps"]) => agent.act({steps});

const environment = globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean};

describe("Agent bridge", () => {
  // The bridge drives the page the way a browser does, outside any test `act()` scope,
  // so React schedules its work as it would in production.
  beforeEach(() => {
    environment.IS_REACT_ACT_ENVIRONMENT = false;
  });

  afterEach(() => {
    environment.IS_REACT_ACT_ENVIRONMENT = true;
    cleanup();
  });

  describe("snapshot", () => {
    it("exposes components with their label, state, and actions", () => {
      render(<SettingsFixture />);

      const components = createAgent().snapshot();

      expect(byLabel(components, "Project name")).toMatchObject({
        actions: ["clear", "setValue"],
        component: "text-field",
        description: "Shown to your team",
        value: "Apollo",
      });
      // A placeholder is listed only while the field is empty, where it tells what goes in.
      expect(byLabel(components, "Project name")).not.toHaveProperty("placeholder");
      expect(byLabel(components, "Region")).toMatchObject({
        actions: ["setValue"],
        component: "select",
        items: [
          {label: "Europe", value: "europe"},
          {label: "North America", value: "north-america"},
          {label: "Asia Pacific", value: "asia-pacific"},
        ],
        open: false,
        value: "europe",
      });
      expect(byLabel(components, "Email notifications")).toMatchObject({
        checked: false,
        component: "checkbox",
      });
      expect(byLabel(components, "Public project")).toMatchObject({component: "switch"});
      expect(byLabel(components, "Plan")).toMatchObject({component: "radio-group", value: "free"});
      expect(byLabel(components, "Volume")).toMatchObject({max: 100, min: 0, value: 30});
      expect(byLabel(components, "Seats")).toMatchObject({component: "number-field", value: "3"});
      expect(byLabel(components, "Due date")).toMatchObject({value: "2026-01-02"});
      expect(byLabel(components, "Sections")).toMatchObject({component: "tabs", value: "general"});
      expect(byLabel(components, "Advanced")).toMatchObject({component: "accordion", open: false});
      expect(byLabel(components, "More actions")).toMatchObject({component: "menu", open: false});
    });

    it("exposes one entry per component, not one per internal control", () => {
      render(<SettingsFixture />);

      const components = createAgent().snapshot();
      const labels = components.map((component) => component.label);

      // The select trigger, combo box button, steppers, radios, and tabs belong to their parent.
      expect(labels.filter((label) => label === "Region")).toHaveLength(1);
      expect(labels).not.toContain("Free");
      expect(labels).not.toContain("General");
      expect(
        components.some((component) => /Increase|Decrease|suggestions/.test(component.label ?? "")),
      ).toBe(false);
      expect(new Set(components.map((component) => component.ref)).size).toBe(components.length);
    });

    it("exposes stable refs across snapshots", () => {
      render(<SettingsFixture />);

      const agent = createAgent();

      expect(agent.snapshot().map((component) => component.ref)).toEqual(
        agent.snapshot().map((component) => component.ref),
      );
    });

    it("redacts secret values and leaves hidden regions out", () => {
      render(<SettingsFixture />);

      const components = createAgent().snapshot();

      expect(byLabel(components, "Tax ID")?.value).toBe("[redacted]");
      expect(byLabel(components, "Recovery code")).toBeUndefined();
      expect(JSON.stringify(components)).not.toContain("1234-5678");
      expect(JSON.stringify(components)).not.toContain("12-3456789");
    });

    it("exposes confirm marks and closed content stays out", () => {
      render(<SettingsFixture />);

      const components = createAgent().snapshot();

      expect(byLabel(components, "Delete project")?.confirm).toBe(
        "Deletes the project for everyone",
      );
      expect(byLabel(components, "Webhook URL")).toBeUndefined();
      expect(byLabel(components, "Email")).toBeUndefined();
    });
  });

  describe("act", () => {
    it("supports setting values through each component's own change handler", async () => {
      const onNameChange = vi.fn();
      const onRegionChange = vi.fn();

      render(<SettingsFixture onNameChange={onNameChange} onRegionChange={onRegionChange} />);

      const agent = createAgent();
      const result = await run(
        agent,
        {action: "setValue", args: ["Atlas"], ref: "Project name"},
        {action: "setValue", args: ["North America"], ref: "Region"},
        {action: "setValue", args: ["Grace Hopper"], ref: "Owner"},
        {action: "setChecked", args: [true], ref: "Email notifications"},
        {action: "setChecked", args: [true], ref: "Public project"},
        {action: "setValue", args: ["Pro"], ref: "Plan"},
        {action: "setValue", args: [70], ref: "Volume"},
        {action: "setValue", args: [8], ref: "Seats"},
        {action: "setValue", args: ["2026-03-15"], ref: "Due date"},
        {action: "setValue", args: ["Billing"], ref: "Sections"},
      );

      expect(result.error).toBeUndefined();
      expect(result.ok).toBe(true);
      expect(onNameChange).toHaveBeenLastCalledWith("Atlas");
      expect(onRegionChange).toHaveBeenLastCalledWith("north-america");
      expect(result.steps).toHaveLength(10);
      expect(result.steps[1]?.changes).toEqual([
        expect.objectContaining({key: "value", previous: "europe", value: "north-america"}),
      ]);
      expect(Object.entries(result.values)).toEqual(
        expect.arrayContaining([
          [expect.stringMatching(/Project name$/), "Atlas"],
          [expect.stringMatching(/Region$/), "north-america"],
          [expect.stringMatching(/Owner$/), "Grace Hopper"],
          [expect.stringMatching(/Email notifications$/), true],
          [expect.stringMatching(/Public project$/), true],
          [expect.stringMatching(/Plan$/), "pro"],
          [expect.stringMatching(/Volume$/), 70],
          [expect.stringMatching(/Seats$/), "8"],
          [expect.stringMatching(/Due date$/), "2026-03-15"],
          [expect.stringMatching(/Sections$/), "billing"],
        ]),
      );
      expect(screen.getByRole("tab", {name: "Billing"})).toHaveAttribute("aria-selected", "true");
      expect(screen.getByRole("switch")).toBeChecked();
    });

    it("supports refs, case-insensitive labels, and whole-word matches", async () => {
      render(<SettingsFixture />);

      const agent = createAgent();
      const ref = byLabel(agent.snapshot(), "Project name")?.ref ?? "";

      expect((await run(agent, {action: "setValue", args: ["One"], ref})).ok).toBe(true);
      expect((await run(agent, {action: "setValue", args: ["Two"], ref: "project NAME"})).ok).toBe(
        true,
      );
      expect(
        (await run(agent, {action: "setValue", args: ["Three"], ref: "Project"})).values,
      ).toEqual(expect.objectContaining({[`${ref} Project name`]: "Three"}));
    });

    it("reports an unknown item with the real items", async () => {
      render(<SettingsFixture />);

      const result = await run(createAgent(), {action: "setValue", args: ["Mars"], ref: "Region"});

      expect(result.ok).toBe(false);
      expect(result.error).toEqual({
        message: expect.stringMatching(
          /No item "Mars" in Region \(c\d+\)\. Its items: Europe, North America, Asia Pacific\./,
        ),
        step: 0,
      });
    });

    it("reports unknown components, unknown actions, and invalid arguments", async () => {
      render(<SettingsFixture />);

      const agent = createAgent();

      expect((await run(agent, {action: "press", ref: "Launch rocket"})).error?.message).toMatch(
        /No component "Launch rocket" on the page.*Advanced/,
      );
      expect((await run(agent, {action: "open", ref: "Project name"})).error?.message).toMatch(
        /takes no open now\. It takes: clear, setValue\./,
      );
      expect(
        (await run(agent, {action: "setChecked", args: ["yes"], ref: "Public project"})).error
          ?.message,
      ).toBe("Public project takes true or false.");
      expect(
        (await run(agent, {action: "setValue", args: [500], ref: "Volume"})).error?.message,
      ).toBe("Volume takes a number from 0 to 100.");
      expect(
        (await run(agent, {action: "setValue", args: ["tomorrow"], ref: "Due date"})).error
          ?.message,
      ).toBe("Due date takes a date such as 2026-01-31.");
    });

    it("stops at the first failing step and keeps earlier steps applied", async () => {
      render(<SettingsFixture />);

      const result = await run(
        createAgent(),
        {action: "setValue", args: ["Atlas"], ref: "Project name"},
        {action: "setValue", args: ["Mars"], ref: "Region"},
        {action: "setChecked", args: [true], ref: "Public project"},
      );

      expect(result.ok).toBe(false);
      expect(result.error?.step).toBe(1);
      expect(result.steps).toHaveLength(1);
      expect(screen.getByRole("textbox", {name: "Project name"})).toHaveValue("Atlas");
      expect(screen.getByRole("switch")).not.toBeChecked();
    });

    it("supports opening sections and reaching what they reveal", async () => {
      render(<SettingsFixture />);

      const agent = createAgent();
      const result = await run(
        agent,
        {action: "setOpen", args: [true], ref: "Advanced"},
        {action: "setValue", args: ["https://example.com/hook"], ref: "Webhook URL"},
      );

      expect(result.ok).toBe(true);
      expect(result.appeared?.map((component) => component.label)).toContain("Webhook URL");
      expect(screen.getByRole("textbox", {name: "Webhook URL"})).toHaveValue(
        "https://example.com/hook",
      );
    });

    it("supports pressing a menu item by its label", async () => {
      const onMenuAction = vi.fn();

      render(<SettingsFixture onMenuAction={onMenuAction} />);

      const agent = createAgent();

      expect((await run(agent, {action: "press", args: ["Archive"], ref: "More actions"})).ok).toBe(
        true,
      );
      expect(onMenuAction.mock.calls[0]?.[0]).toBe("archive");

      const missing = await run(agent, {action: "press", args: ["Explode"], ref: "More actions"});

      expect(missing.error?.message).toMatch(/No item "Explode".*Its items: Duplicate, Archive\./);
    });

    it("supports dialogs: open, fill, and close", async () => {
      render(<SettingsFixture />);

      const agent = createAgent();
      const opened = await run(agent, {action: "press", ref: "Invite member"});

      expect(opened.appeared).toEqual(
        expect.arrayContaining([
          expect.objectContaining({component: "modal", label: "Invite a member", open: true}),
          expect.objectContaining({component: "text-field", label: "Email"}),
        ]),
      );

      const filled = await run(
        agent,
        {action: "setValue", args: ["ada@example.com"], ref: "Email"},
        {action: "close", ref: "Invite a member"},
      );

      expect(filled.error).toBeUndefined();
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  describe("dates, times, and searchable lists", () => {
    it("exposes each picker as one component named by its label", () => {
      render(<PickersFixture />);

      expect(
        createAgent()
          .snapshot()
          .map(({component, label}) => [component, label]),
      ).toEqual([
        ["date-picker", "Launch date"],
        ["date-range-picker", "Trip dates"],
        ["time-field", "Standup time"],
        ["autocomplete", "State"],
      ]);
    });

    it("supports setting a date picker without opening its calendar", async () => {
      const onDateChange = vi.fn();

      render(<PickersFixture onDateChange={onDateChange} />);

      const result = await run(createAgent(), {
        action: "setValue",
        args: ["2026-03-01"],
        ref: "Launch date",
      });

      expect(result.error).toBeUndefined();
      expect(String(onDateChange.mock.calls.at(-1)?.[0])).toBe("2026-03-01");
    });

    it("supports setting both ends of a date range", async () => {
      const onRangeChange = vi.fn();

      render(<PickersFixture onRangeChange={onRangeChange} />);

      const agent = createAgent();
      const result = await run(agent, {
        action: "setValue",
        args: [{end: "2026-04-09", start: "2026-04-02"}],
        ref: "Trip dates",
      });
      const range = onRangeChange.mock.calls.at(-1)?.[0] as {end: unknown; start: unknown};

      expect(result.error).toBeUndefined();
      expect([String(range.start), String(range.end)]).toEqual(["2026-04-02", "2026-04-09"]);
      expect(byLabel(agent.snapshot(), "Trip dates")?.value).toEqual({
        end: "2026-04-09",
        start: "2026-04-02",
      });
    });

    it.each([
      ["09:30", "09:30:00"],
      ["14:05", "14:05:00"],
      ["00:15", "00:15:00"],
      ["12:00", "12:00:00"],
    ])("supports setting a time field to %s", async (time, expected) => {
      const onTimeChange = vi.fn();

      render(<PickersFixture onTimeChange={onTimeChange} />);

      const agent = createAgent();
      const result = await run(agent, {action: "setValue", args: [time], ref: "Standup time"});

      expect(result.error).toBeUndefined();
      expect(String(onTimeChange.mock.calls.at(-1)?.[0])).toBe(expected);
      expect(byLabel(agent.snapshot(), "Standup time")?.value).toBe(time);
    });

    it("exposes the format a date or time field takes when the value doesn't fit", async () => {
      render(<PickersFixture />);

      const result = await run(
        createAgent(),
        {action: "setValue", args: ["tomorrow"], ref: "Trip dates"},
        {action: "setValue", args: ["9am"], ref: "Standup time"},
      );

      expect(result.error).toEqual({
        message:
          'Trip dates setValue takes {start, end}, like {"start": "2026-04-02", "end": "2026-04-09"}.',
        step: 0,
      });

      const time = await run(createAgent(), {
        action: "setValue",
        args: ["9am"],
        ref: "Standup time",
      });

      expect(time.error?.message).toBe("Standup time takes a time such as 09:30.");
    });

    it("supports choosing an autocomplete item by its label", async () => {
      const onStateChange = vi.fn();

      render(<PickersFixture onStateChange={onStateChange} />);

      const result = await run(createAgent(), {action: "setValue", args: ["Texas"], ref: "State"});

      expect(result.error).toBeUndefined();
      expect(onStateChange.mock.calls.at(-1)?.[0]).toBe("texas");
    });
  });

  describe("permissions", () => {
    it("refuses a confirm-marked control when nobody can be asked", async () => {
      const onDelete = vi.fn();

      render(<SettingsFixture onDelete={onDelete} />);

      const result = await run(createAgent(), {action: "press", ref: "Delete project"});

      expect(result.error?.message).toBe(
        'Needs a person: "Deletes the project for everyone". Ask them to use "Delete project" themselves.',
      );
      expect(onDelete).not.toHaveBeenCalled();
    });

    it("calls allow with the resolved action and waits for its answer", async () => {
      const onDelete = vi.fn();
      const allow = vi.fn(async (action: {confirm?: string}) => action.confirm === undefined);

      render(<SettingsFixture onDelete={onDelete} />);

      const agent = createAgent({allow});

      expect(
        (await run(agent, {action: "setValue", args: ["Asia Pacific"], ref: "Region"})).ok,
      ).toBe(true);
      expect(allow).toHaveBeenLastCalledWith(
        expect.objectContaining({
          action: "setValue",
          args: ["asia-pacific"],
          component: "select",
          label: "Region",
        }),
        expect.objectContaining({signal: expect.any(AbortSignal)}),
      );

      const refused = await run(agent, {action: "press", ref: "Delete project"});

      expect(refused.error?.message).toBe(
        'The person said no to "Deletes the project for everyone".',
      );
      expect(onDelete).not.toHaveBeenCalled();
    });

    it("supports a second allow for one call", async () => {
      const onSave = vi.fn();

      render(<SettingsFixture onSave={onSave} />);

      const agent = createAgent({allow: () => true});
      const result = await agent.act(
        {steps: [{action: "press", ref: "Save"}]},
        {allow: (action) => action.action !== "press"},
      );

      expect(result.error?.message).toBe(`The app doesn't allow press on "Save".`);
      expect(onSave).not.toHaveBeenCalled();
    });

    it("refuses hidden regions and never returns a secret", async () => {
      render(<SettingsFixture />);

      const agent = createAgent();
      const hidden = await run(agent, {action: "setValue", args: ["x"], ref: "Recovery code"});

      expect(hidden.error?.message).toMatch(/kept from agents/);

      const secret = await run(
        agent,
        {action: "setValue", args: ["hunter2"], ref: "Password"},
        {action: "setValue", args: ["98-7654321"], ref: "Tax ID"},
      );

      expect(secret.ok).toBe(true);
      expect(JSON.stringify(secret)).not.toMatch(/hunter2|98-7654321|12-3456789/);
      expect(screen.getByLabelText("Password")).toHaveValue("hunter2");
    });

    it("refuses a confirm-marked menu item when nobody can be asked", async () => {
      const onMenuAction = vi.fn();

      render(<MarksFixture onMenuAction={onMenuAction} />);

      const result = await run(createAgent(), {
        action: "press",
        args: ["Delete"],
        ref: "Project actions",
      });

      expect(result.error?.message).toBe(
        'Needs a person: "Deletes the project for everyone". Ask them to use "Delete" themselves.',
      );
      expect(onMenuAction).not.toHaveBeenCalled();
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });

    it("calls allow with the menu item's own mark", async () => {
      const onMenuAction = vi.fn();
      const allow = vi.fn(() => true);

      render(<MarksFixture onMenuAction={onMenuAction} />);

      const result = await run(createAgent({allow}), {
        action: "press",
        args: ["Delete"],
        ref: "Project actions",
      });

      expect(result.ok).toBe(true);
      expect(allow).toHaveBeenLastCalledWith(
        expect.objectContaining({confirm: "Deletes the project for everyone", label: "Delete"}),
        expect.anything(),
      );
      expect(onMenuAction.mock.calls[0]?.[0]).toBe("delete");
    });

    it("keeps hidden menu items from the agent", async () => {
      const onMenuAction = vi.fn();

      render(<MarksFixture onMenuAction={onMenuAction} />);

      const result = await run(createAgent(), {
        action: "press",
        args: ["Transfer"],
        ref: "Project actions",
      });

      expect(result.error?.message).toBe(
        'No item "Transfer" in Project actions. Its items: Rename, Delete.',
      );
      expect(onMenuAction).not.toHaveBeenCalled();
    });

    it("refuses a disabled choice in a select", async () => {
      const onPlanChange = vi.fn();

      render(<MarksFixture onPlanChange={onPlanChange} />);

      const agent = createAgent();
      const refused = await run(agent, {action: "setValue", args: ["Enterprise"], ref: "Plan"});

      expect(refused.error?.message).toBe('"Enterprise" is disabled in Plan.');
      expect(onPlanChange).not.toHaveBeenCalled();
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

      expect((await run(agent, {action: "setValue", args: ["Pro"], ref: "Plan"})).ok).toBe(true);
      expect(onPlanChange).toHaveBeenCalledTimes(1);
      expect(onPlanChange).toHaveBeenLastCalledWith("pro");
    });

    it("keeps hidden text and secret values out of page text", () => {
      render(<MarksFixture />);

      const dialog = byLabel(createAgent().snapshot(), "Account summary");

      expect(dialog?.text).toBe("Plan renews monthly. Tier:");
    });

    it("exposes the agent as the change source inside handlers", async () => {
      const sources: string[] = [];
      const user = setupUser();

      render(<SettingsFixture onNameChange={() => sources.push(getChangeSource())} />);

      await run(createAgent(), {action: "setValue", args: ["Atlas"], ref: "Project name"});
      await user.type(screen.getByRole("textbox", {name: "Project name"}), "!");

      expect(sources).toEqual(["agent", "user"]);
      expect(getChangeSource()).toBe("user");
    });
  });

  describe("change reports", () => {
    it("reports a change inside a set", async () => {
      render(<StateFixture />);

      const result = await run(createAgent(), {action: "add", args: ["launch"], ref: "Tags"});

      expect(result.steps[0]?.changes).toEqual([
        expect.objectContaining({
          key: "value",
          previous: new Set(["design"]),
          value: new Set(["design", "launch"]),
        }),
      ]);
    });

    it("does not report a value rebuilt with the same content", async () => {
      render(<StateFixture />);

      const agent = createAgent();
      const rebuilt = await run(agent, {action: "rebuild", ref: "Tags"});
      const reordered = await run(agent, {action: "reorder", ref: "Filters"});

      expect(rebuilt.steps[0]?.changes).toEqual([]);
      expect(reordered.steps[0]?.changes).toEqual([]);
    });
  });

  describe("native select", () => {
    it("supports choosing an option by its label", async () => {
      const onCurrencyChange = vi.fn();

      render(<StateFixture onCurrencyChange={onCurrencyChange} />);

      const result = await run(createAgent(), {
        action: "setValue",
        args: ["Euro"],
        ref: "Currency",
      });

      expect(result.ok).toBe(true);
      expect(onCurrencyChange).toHaveBeenCalledTimes(1);
      expect(onCurrencyChange).toHaveBeenCalledWith("eur");
      expect(screen.getByRole("combobox", {name: "Currency"})).toHaveValue("eur");
    });
  });

  describe("checkboxes", () => {
    it("supports unchecking a mixed checkbox", async () => {
      render(<MarksFixture />);

      const agent = createAgent();

      expect(byLabel(agent.snapshot(), "Select all")?.checked).toBe("mixed");

      const result = await run(agent, {action: "setChecked", args: [false], ref: "Select all"});

      expect(result.ok).toBe(true);
      expect(byLabel(agent.snapshot(), "Select all")?.checked).toBe(false);
    });
  });

  describe("query", () => {
    it("supports listing and filtering one list's choices", async () => {
      render(<SettingsFixture />);

      const agent = createAgent();

      expect(await agent.query({within: "Region"})).toEqual([
        expect.objectContaining({
          items: [
            {label: "Europe", value: "europe"},
            {label: "North America", value: "north-america"},
            {label: "Asia Pacific", value: "asia-pacific"},
          ],
          label: "Region",
        }),
      ]);
      expect(await agent.query({text: "asia", within: "Region"})).toEqual([
        expect.objectContaining({items: [{label: "Asia Pacific", value: "asia-pacific"}]}),
      ]);
    });

    it("supports finding components by text, choice, and kind", async () => {
      render(<SettingsFixture />);

      const agent = createAgent();
      const byText = (await agent.query({text: "project"})) as AgentComponent[];
      const byChoice = (await agent.query({text: "Europe"})) as AgentComponent[];
      const byKind = (await agent.query({kind: "switch"})) as AgentComponent[];

      expect(byText.map((component) => component.label)).toEqual([
        "Project name",
        "Public project",
        "Delete project",
      ]);
      expect(byChoice).toEqual([
        expect.objectContaining({items: [{label: "Europe", value: "europe"}], label: "Region"}),
      ]);
      expect(byKind.map((component) => component.label)).toEqual(["Public project"]);
    });

    it("reports a call with no input or an unknown list", async () => {
      render(<SettingsFixture />);

      const agent = createAgent();

      expect(await agent.query({})).toEqual({
        error: "Pass text, within, kind, or closed. snapshot lists what is on the page.",
      });
      expect(await agent.query({within: "Nope"})).toEqual({
        error: expect.stringContaining('No component "Nope"'),
      });
    });
  });

  describe("subscribe", () => {
    it("calls the listener with changes from people and from the agent", async () => {
      const user = setupUser();
      const changes: AgentChange[] = [];

      render(<SettingsFixture />);

      const agent = createAgent();
      const stop = agent.subscribe((change) => changes.push(change));

      await user.click(screen.getByRole("checkbox", {name: "Email notifications"}));
      await new Promise((resolve) => setTimeout(resolve, 10));
      await run(agent, {action: "setValue", args: ["Pro"], ref: "Plan"});

      expect(changes).toEqual([
        expect.objectContaining({
          key: "checked",
          label: "Email notifications",
          previous: false,
          source: "user",
          value: true,
        }),
        expect.objectContaining({
          key: "value",
          label: "Plan",
          previous: "free",
          source: "agent",
          value: "pro",
        }),
      ]);

      stop();
      await run(agent, {action: "setValue", args: ["Free"], ref: "Plan"});

      expect(changes).toHaveLength(2);
    });
  });

  describe("custom components", () => {
    it("exposes a registered component with its state and actions", async () => {
      const onRate = vi.fn();

      render(<RatingFixture onRate={onRate} />);

      const agent = createAgent();

      expect(agent.snapshot()).toEqual([
        {actions: ["rate"], component: "rating", label: "Your rating", ref: "c1", value: 0},
      ]);

      const result = await run(agent, {action: "rate", args: [4], ref: "Your rating"});

      expect(onRate).toHaveBeenCalledWith(4);
      expect(result.steps[0]?.changes).toEqual([
        expect.objectContaining({key: "value", previous: 0, value: 4}),
      ]);
      expect(agent.snapshot()[0]?.value).toBe(4);
    });

    it("supports exposing inner controls and hiding the component", () => {
      const {rerender} = render(<RatingFixture exposeChildren />);
      const agent = createAgent();

      expect(agent.snapshot().map((component) => component.component)).toEqual([
        "rating",
        "toggle-button",
        "toggle-button",
        "toggle-button",
        "toggle-button",
        "toggle-button",
      ]);

      rerender(<RatingFixture shown={() => false} />);

      expect(agent.snapshot()).toEqual([]);
    });

    it("supports a root element that changes after mount", () => {
      const {rerender} = render(<SwappingRatingFixture />);
      const agent = createAgent();

      expect(agent.snapshot().map((component) => component.label)).toEqual(["Your rating"]);

      rerender(<SwappingRatingFixture editing />);

      expect(agent.snapshot()).toEqual([
        expect.objectContaining({component: "rating", editing: true, label: "Edit rating"}),
      ]);
    });

    it("removes the component when it unmounts", () => {
      const {unmount} = render(<RatingFixture />);
      const agent = createAgent();

      expect(agent.snapshot()).toHaveLength(1);
      unmount();
      expect(agent.snapshot()).toEqual([]);
    });
  });

  describe("root", () => {
    it("supports limiting the bridge to part of the page", () => {
      render(
        <>
          <SettingsFixture />
          <aside data-testid="panel">
            <button type="button">Help</button>
          </aside>
        </>,
      );

      const agent = createAgent({root: () => screen.getByTestId("panel")});

      expect(agent.snapshot().map((component) => component.label)).toEqual(["Help"]);
    });
  });

  describe("checks on a call", () => {
    it("exposes what a malformed call is missing before any step runs", async () => {
      const onSave = vi.fn();

      render(<SettingsFixture onSave={onSave} />);

      const agent = createAgent();
      const act = (steps: unknown) => agent.act({steps} as Parameters<Agent["act"]>[0]);

      expect((await act([{action: "press", ref: "Save"}, {action: "press"}])).error).toEqual({
        message: "Step 2 needs a ref: a component's ref from snapshot, or its label.",
        step: 1,
      });
      expect(onSave).not.toHaveBeenCalled();
      expect((await act([{ref: "Save"}])).error?.message).toBe(
        'Step 1, on "Save", needs an action, like "press".',
      );
      expect(
        (await act([{action: "setValue", args: "Atlas", ref: "Project name"}])).error?.message,
      ).toBe('Step 1, setValue on "Project name", takes args as a list, like ["Europe"].');
      expect((await act([{action: "press", ref: "Save", wait: true}])).error?.message).toBe(
        'Step 1 has "wait". A step takes ref, action, and args.',
      );
      expect((await act([])).ok).toBe(false);
    });

    it("refuses inherited names as actions", async () => {
      const allow = vi.fn(() => true);

      render(<SettingsFixture />);

      const result = await run(createAgent({allow}), {action: "constructor", ref: "Project name"});

      expect(result.error?.message).toMatch(/takes no constructor now/);
      expect(allow).not.toHaveBeenCalled();
    });

    it("supports pressing a button named by its row and its own text", async () => {
      const onRemove = vi.fn();

      render(<SyncFixture onRemove={onRemove} />);

      const agent = createAgent();

      expect((await run(agent, {action: "press", args: ["Remove"], ref: "Jane Doe"})).ok).toBe(
        true,
      );
      expect(onRemove).toHaveBeenCalledWith("Jane Doe");

      // Text that isn't the button's own would press the wrong one, so it's refused.
      const other = await run(agent, {action: "press", args: ["Remove"], ref: "Team"});

      expect(other.error?.message).toMatch(/^Team \(c\d+\) is a button: press takes no "Remove"\./);
    });

    it("calls a set that the app refuses a failure, and one already done a success", async () => {
      render(<SyncFixture />);

      const agent = createAgent();
      const refused = await run(agent, {
        action: "setValue",
        args: ["Asia Pacific"],
        ref: "Locked region",
      });

      expect(refused.error?.message).toMatch(
        /^setValue on Locked region \(c\d+\) didn't take: it is still "europe"\.$/,
      );

      const done = await run(agent, {action: "setValue", args: ["Europe"], ref: "Locked region"});

      expect(done.ok).toBe(true);
      expect(done.steps[0]?.result).toMatch(/is already "europe", so nothing changed\./);
    });

    it("calls a custom action that returns false and changed nothing a failure", async () => {
      render(<RatingFixture actions={{rate: () => false}} />);

      const result = await run(createAgent(), {action: "rate", args: [4], ref: "Your rating"});

      expect(result.error?.message).toMatch(/rate on Your rating \(c\d+\) changed nothing\./);
    });

    it("refuses a list for a list that holds one item", async () => {
      render(<SettingsFixture />);

      const result = await run(createAgent(), {
        action: "setValue",
        args: [["free", "pro"]],
        ref: "Plan",
      });

      expect(result.error?.message).toMatch(/takes one item, not a list\./);
    });
  });

  describe("synced field rules", () => {
    it("supports a slider value as one number and commits it", async () => {
      const onBudgetCommit = vi.fn();

      render(<SyncFixture onBudgetCommit={onBudgetCommit} />);

      const agent = createAgent();
      const grouped = await run(agent, {action: "setValue", args: ["1,500"], ref: "Budget"});

      expect(grouped.error?.message).toBe("Budget takes a number from 0 to 5000.");
      expect(byLabel(agent.snapshot(), "Budget")?.value).toBe(1000);

      expect((await run(agent, {action: "setValue", args: [2500], ref: "Budget"})).ok).toBe(true);
      expect(onBudgetCommit).toHaveBeenCalledTimes(1);
      expect(onBudgetCommit).toHaveBeenCalledWith(2500);
    });

    it("supports text within a field's limits and refuses anything else", async () => {
      render(<SyncFixture />);

      const agent = createAgent();

      expect(
        (await run(agent, {action: "setValue", args: ["abcdef"], ref: "Code"})).error?.message,
      ).toBe("Code takes at most 5 characters, not 6.");
      expect((await run(agent, {action: "setValue", args: [{}], ref: "Code"})).error?.message).toBe(
        "Code takes text, not object.",
      );
      expect((await run(agent, {action: "setValue", args: [42], ref: "Code"})).ok).toBe(true);
      expect(byLabel(agent.snapshot(), "Code")?.value).toBe("42");
    });

    it("refuses anything but a number for a number field", async () => {
      render(<SettingsFixture />);

      const result = await run(createAgent(), {action: "setValue", args: [true], ref: "Seats"});

      expect(result.error?.message).toBe("Seats takes a number.");
    });

    it("exposes no actions on a read-only combo box", () => {
      render(<SyncFixture />);

      expect(byLabel(createAgent().snapshot(), "Reviewer")).toMatchObject({
        actions: [],
        readOnly: true,
        value: "Ada Lovelace",
      });
    });

    it("exposes an empty field's placeholder", () => {
      render(<SettingsFixture />);

      expect(byLabel(createAgent().snapshot(), "Owner")?.placeholder).toBe("Search people");
    });

    it("supports a date range as [start, end]", async () => {
      const onRangeChange = vi.fn();

      render(<PickersFixture onRangeChange={onRangeChange} />);

      const agent = createAgent();
      const result = await run(agent, {
        action: "setValue",
        args: [["2026-04-02", "2026-04-09"]],
        ref: "Trip dates",
      });

      expect(result.error).toBeUndefined();
      expect(byLabel(agent.snapshot(), "Trip dates")).toMatchObject({
        note: expect.stringContaining("{start, end}"),
        value: {end: "2026-04-09", start: "2026-04-02"},
      });
    });

    it("supports choosing a toggle in a single-selection group by its label", async () => {
      render(<SyncFixture />);

      const agent = createAgent();

      expect((await run(agent, {action: "setValue", args: ["Right"], ref: "Alignment"})).ok).toBe(
        true,
      );
      // React Aria renders no key on a toggle button, so its label is its value.
      expect(byLabel(agent.snapshot(), "Alignment")?.value).toBe("Right");
    });
  });

  describe("synced marks and hidden content", () => {
    it("asks before a step releases a marked radio", async () => {
      const onStatusChange = vi.fn();

      render(<SyncFixture onStatusChange={onStatusChange} />);

      const result = await run(createAgent(), {action: "setValue", args: ["Draft"], ref: "Status"});

      // The mark is on the radio the step releases, so the person is asked about that one.
      expect(result.error?.message).toBe(
        'Needs a person: "Unpublishes the post". Ask them to use "Published" themselves.',
      );
      expect(onStatusChange).not.toHaveBeenCalled();
    });

    it("asks before a step takes a marked item out of a select", async () => {
      render(<SyncFixture />);

      const agent = createAgent();
      const result = await run(agent, {action: "setValue", args: [["Viewer"]], ref: "Roles"});

      expect(result.error?.message).toMatch(/^Needs a person: "Removes admin access"\./);
      expect(byLabel(agent.snapshot(), "Roles")?.value).toEqual(["viewer", "admin"]);
    });

    it("leaves out radios kept from agents and content under aria-hidden", async () => {
      render(<SyncFixture />);

      const agent = createAgent();
      const json = JSON.stringify(agent.snapshot());

      expect(byLabel(agent.snapshot(), "Status")?.items).toEqual([
        {label: "Published", value: "published"},
        {label: "Draft", value: "draft"},
      ]);
      expect(json).not.toContain("9931");
      expect(json).not.toContain("Payroll");
      expect(json).not.toContain("Hidden from assistive technology");
      expect(byLabel(agent.snapshot(), "Team")?.component).toBe("button");
    });

    it("exposes a dialog's body text without its buttons, heading, or secret values", () => {
      render(<SyncFixture />);

      const dialog = byLabel(createAgent().snapshot(), "Delete workspace");
      const text = String(dialog?.text);

      expect(text.length).toBeGreaterThan(240);
      expect(text).toContain("Everything in the workspace is removed.");
      expect(text).not.toMatch(/sk-123|Cancel|^Delete workspace/);
    });
  });
  describe("closed tabs and sections", () => {
    const tabValue = () =>
      screen.getAllByRole("tab").find((tab) => tab.getAttribute("aria-selected") === "true")
        ?.textContent;

    it("exposes closed places last and a section on components that share a label", () => {
      render(<PlacesFixture />);

      const components = createAgent().snapshot();

      expect(components.at(-1)).toMatchObject({
        closed: ["Slack", "Billing", "Security"],
        component: "closed",
        ref: "closed",
      });
      expect(
        components.filter((component) => component.label === "Enabled").map((c) => c.section),
      ).toEqual(["Push", "SMS"]);
      expect(byLabel(components, "Deploy failures")?.section).toBeUndefined();
    });

    it("supports reaching a component on another tab with its place first", async () => {
      const onSlackDeploys = vi.fn();

      render(<PlacesFixture onSlackDeploys={onSlackDeploys} />);

      const result = await run(createAgent(), {
        action: "setChecked",
        args: [true],
        ref: "Slack > Deploy failures",
      });

      expect(result.error).toBeUndefined();
      expect(onSlackDeploys).toHaveBeenCalledWith(true);
      expect(tabValue()).toBe("Slack");
      expect(result.steps[0]?.changes).toEqual(
        expect.arrayContaining([
          expect.objectContaining({key: "value", previous: "email", value: "slack"}),
          expect.objectContaining({key: "checked", label: "Deploy failures", value: true}),
        ]),
      );
    });

    it("supports a section written before a whole label, without >, but not a tab", async () => {
      const onTab = vi.fn();

      render(<PlacesFixture onTab={onTab} />);

      const agent = createAgent();
      const section = await run(agent, {
        action: "setValue",
        args: ["ada@example.com"],
        ref: "Security recovery email",
      });

      expect(section.error).toBeUndefined();
      expect(screen.getByRole("textbox", {name: "Recovery email"})).toHaveValue("ada@example.com");

      const tab = await run(agent, {action: "setValue", args: ["x"], ref: "Slack channel webhook"});

      expect(tab.error?.message).toContain(
        'Name the tab first, like "Slack > Slack channel webhook".',
      );
      expect(onTab).not.toHaveBeenCalled();
    });

    it("supports opening a closed section to reach a component by its label", async () => {
      render(<PlacesFixture />);

      const result = await run(createAgent(), {
        action: "setValue",
        args: ["ada@example.com"],
        ref: "Recovery email",
      });

      expect(result.error).toBeUndefined();
      expect(screen.getByRole("textbox", {name: "Recovery email"})).toHaveValue("ada@example.com");
      expect(screen.getByRole("button", {name: "Security"})).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      // Sections come first, so no tab was left.
      expect(tabValue()).toBe("Email");
    });

    it("supports refusing a label two closed places hold, and taking it with its place", async () => {
      render(<PlacesFixture />);

      const agent = createAgent();

      expect(
        (await run(agent, {action: "setChecked", args: [true], ref: "Auto renew"})).error,
      ).toMatchObject({
        message:
          '"Auto renew" is in 2 closed places: Billing, Security. Put the one you mean first, like "Billing > Auto renew".',
      });
      // Looking closed what it opened.
      expect(screen.getByRole("button", {name: "Billing"})).toHaveAttribute(
        "aria-expanded",
        "false",
      );

      const result = await run(agent, {
        action: "setChecked",
        args: [true],
        ref: "Billing > Auto renew",
      });

      expect(result.error).toBeUndefined();
      expect(screen.getByRole("switch", {name: "Auto renew"})).toBeChecked();
      expect(screen.getByRole("button", {name: "Security"})).toHaveAttribute(
        "aria-expanded",
        "false",
      );
    });

    it("supports reporting what closed places hold, and puts sections back, when nothing matches", async () => {
      const onTab = vi.fn();

      render(<PlacesFixture onTab={onTab} />);

      const result = await run(createAgent(), {action: "press", ref: "Launch rocket"});

      expect(result.error?.message).toBe(
        'No component "Launch rocket" on the page. Behind what is closed: Billing: Auto renew, Download. Security: Auto renew, Recovery email. It may be on another tab: Slack. Name the tab first, like "Slack > Launch rocket". Take a snapshot to see what is there.',
      );
      expect(screen.queryByRole("switch", {name: "Auto renew"})).toBeNull();
      // Its panels unmount, so the tab shown is never left to look.
      expect(onTab).not.toHaveBeenCalled();
    });

    it("supports leaving the tab shown when its panels unmount, unless the step names a tab", async () => {
      const onTab = vi.fn();

      render(<PlacesFixture onTab={onTab} />);

      const agent = createAgent();

      expect((await run(agent, {action: "setChecked", args: [true], ref: "Digest"})).ok).toBe(true);
      expect(
        (await run(agent, {action: "setValue", args: ["https://hooks"], ref: "Channel webhook"}))
          .error?.message,
      ).toBe(
        'No component "Channel webhook" on the page. Behind what is closed: Billing: Auto renew, Download. Security: Auto renew, Recovery email. It may be on another tab: Slack. Name the tab first, like "Slack > Channel webhook". Take a snapshot to see what is there.',
      );
      expect(onTab).not.toHaveBeenCalled();
      expect(screen.getByRole("switch", {name: "Digest"})).toBeChecked();

      const named = await run(agent, {
        action: "setValue",
        args: ["https://hooks"],
        ref: "Slack > Channel webhook",
      });

      expect(named.error).toBeUndefined();
      expect(tabValue()).toBe("Slack");
      expect(screen.getByRole("textbox", {name: "Channel webhook"})).toHaveValue("https://hooks");
      // The look leaves the named tab open, so it's selected once, not left and selected again.
      expect(onTab.mock.calls).toEqual([["slack"]]);
    });

    it("supports leaving the tab shown when only the hidden panels stay mounted", async () => {
      const onTab = vi.fn();

      render(<PlacesFixture forceMount="hidden" onTab={onTab} />);

      const result = await run(createAgent(), {action: "press", ref: "Launch rocket"});

      expect(result.error?.message).toContain("It may be on another tab: Slack.");
      expect(onTab).not.toHaveBeenCalled();
    });

    it("supports leaving the tab shown when a label only shares a word with a tab", async () => {
      const onTab = vi.fn();

      render(<PlacesFixture onTab={onTab} />);

      const result = await run(createAgent(), {
        action: "setValue",
        args: ["https://hooks"],
        ref: "Slack hook",
      });

      expect(result.error?.message).toContain('Name the tab first, like "Slack > Slack hook".');
      expect(onTab).not.toHaveBeenCalled();
    });

    it("supports keeping the closed entry past the query cap", async () => {
      render(
        <>
          <PlacesFixture />
          {Array.from({length: 110}, (_, index) => (
            <LabelledSwitch key={index} label={`Extra ${index}`} />
          ))}
        </>,
      );

      const found = (await createAgent().query({closed: true})) as AgentComponent[];

      expect(found.at(-2)).toEqual(expect.objectContaining({component: "more"}));
      expect(found.at(-1)).toEqual(
        expect.objectContaining({closed: ["Slack"], component: "closed"}),
      );
    });

    it("supports listing tabs whose panels unmount as closed, without opening them, in query closed", async () => {
      const onTab = vi.fn();

      render(<PlacesFixture onTab={onTab} />);

      const found = (await createAgent().query({
        closed: true,
        text: "Deploy failures",
      })) as AgentComponent[];

      expect(found).toEqual([
        expect.objectContaining({label: "Deploy failures"}),
        expect.objectContaining({closed: ["Slack"], component: "closed", ref: "closed"}),
      ]);
      expect(onTab).not.toHaveBeenCalled();
    });

    it("supports keeping what was set on a tab whose panels stay mounted while it looks", async () => {
      render(<PlacesFixture forceMount />);

      const agent = createAgent();

      expect((await run(agent, {action: "setChecked", args: [true], ref: "Digest"})).ok).toBe(true);
      expect(
        (await run(agent, {action: "setChecked", args: [true], ref: "Slack > Deploy failures"}))
          .error,
      ).toBeUndefined();
      expect((await run(agent, {action: "press", ref: "Launch rocket"})).ok).toBe(false);
      expect(
        (await run(agent, {action: "expect", args: [true], ref: "Email > Digest"})).error,
      ).toBeUndefined();
    });

    it("supports a scoped name that no place holds", async () => {
      render(<PlacesFixture />);

      expect(
        (await run(createAgent(), {action: "setChecked", args: [true], ref: "Billing > Go live"}))
          .error?.message,
      ).toMatch(/^No "Go live" in a section or tab named like "Billing"\./);
    });

    it("calls allow before opening a place to look, and leaves a refused one closed", async () => {
      const allow = vi.fn((action: {action: string}) => action.action !== "setOpen");

      render(<PlacesFixture />);

      const result = await createAgent({allow}).act({
        steps: [{action: "setValue", args: ["ada@example.com"], ref: "Recovery email"}],
      });

      expect(allow).toHaveBeenCalledWith(
        expect.objectContaining({action: "setOpen", args: [true], label: "Billing"}),
        expect.anything(),
      );
      expect(result.error?.message).toMatch(/^No component "Recovery email"/);
      expect(screen.queryByRole("textbox", {name: "Recovery email"})).toBeNull();
    });

    it("supports listing what closed places hold with query closed", async () => {
      render(<PlacesFixture forceMount />);

      const agent = createAgent();
      const found = await agent.query({closed: true, text: "Deploy failures"});

      expect(found).toEqual([
        expect.objectContaining({label: "Deploy failures"}),
        expect.objectContaining({label: "Deploy failures", offPage: true, section: "Slack"}),
      ]);
      expect(tabValue()).toBe("Email");

      const all = (await agent.query({closed: true})) as AgentComponent[];
      const downloads = all.filter((component) => component.label === "Download");

      // A listing of the whole page shows a closed place's first rows.
      expect(downloads.map((component) => component.row)).toEqual([
        "Invoice 1001",
        "Invoice 1002",
        "Invoice 1003",
      ]);

      // A ref read behind a closed place reaches it again.
      const slack = (found as AgentComponent[])[1]!;
      const result = await run(agent, {action: "setChecked", args: [true], ref: slack.ref});

      expect(result.error).toBeUndefined();
      expect(tabValue()).toBe("Slack");
    });
  });

  describe("expect steps", () => {
    it("supports checking a value, a label, or row text, and stops the steps after a miss", async () => {
      const onNameChange = vi.fn();

      render(<SettingsFixture onNameChange={onNameChange} />);

      const agent = createAgent();

      expect(
        (
          await run(
            agent,
            {action: "expect", args: ["Europe"], ref: "Region"},
            {action: "expect", args: ["europe"], ref: "Region"},
            {action: "expect", args: ["Apollo"], ref: "Project name"},
          )
        ).ok,
      ).toBe(true);

      const missed = await run(
        agent,
        {action: "expect", args: ["Asia Pacific"], ref: "Region"},
        {action: "setValue", args: ["Atlas"], ref: "Project name"},
      );

      expect(missed.error).toEqual({
        message: 'Region (c3) is "europe", not "Asia Pacific".',
        step: 0,
      });
      expect(missed.steps).toHaveLength(0);
      expect(onNameChange).not.toHaveBeenCalled();
    });

    it("supports a custom set action that takes no value", async () => {
      const setDefault = vi.fn();
      const Custom = () => {
        const ref = useRef<HTMLDivElement>(null);

        useAgentComponent(ref, {actions: {setDefault}, component: "theme", label: "Theme"});

        return <div ref={ref} />;
      };

      render(<Custom />);

      expect(
        (await run(createAgent(), {action: "setDefault", ref: "Theme"})).error,
      ).toBeUndefined();
      expect(setDefault).toHaveBeenCalledOnce();
    });

    it("supports refusing to check a private value or a step without what to check", async () => {
      render(<SettingsFixture />);

      const agent = createAgent();

      await run(agent, {action: "setValue", args: ["hunter22"], ref: "Password"});

      expect(
        (await run(agent, {action: "expect", args: ["hunter22"], ref: "Password"})).error?.message,
      ).toMatch(/^Password \(c\d+\) is private, so expect can't check it\.$/);
      expect((await run(agent, {action: "expect", ref: "Region"})).error?.message).toBe(
        'Step 1, expect on "Region", needs what to check, as "args": [value].',
      );
    });

    it("supports checking a component behind a closed section", async () => {
      render(<PlacesFixture />);

      const result = await run(createAgent(), {
        action: "expect",
        args: [false],
        ref: "Security > Auto renew",
      });

      expect(result.ok).toBe(true);
    });
  });

  describe("query paging", () => {
    it("supports skipping choices with from, and refuses from without within", async () => {
      render(<SettingsFixture />);

      const agent = createAgent();
      const [region] = (await agent.query({from: 1, within: "Region"})) as AgentComponent[];

      expect(region?.items?.map((item) => item.label)).toEqual(["North America", "Asia Pacific"]);
      expect(await agent.query({from: 1, text: "Region"})).toEqual({
        error:
          'from goes with within and counts the choices to skip, like {"within": "Country", "from": 50}.',
      });
    });
  });

  describe("a combo box that holds several items", () => {
    it("supports setting, re-setting, and clearing its items", async () => {
      const onChange = vi.fn();

      render(<AnimalsFixture onChange={onChange} />);

      const agent = createAgent();

      expect(byLabel(agent.snapshot(), "Animals")).toMatchObject({
        component: "combo-box",
        multiple: true,
        value: "Cat",
      });

      const result = await run(agent, {
        action: "setValue",
        args: [["Dog", "Panda"]],
        ref: "Animals",
      });

      expect(result.error).toBeUndefined();
      expect(onChange).toHaveBeenLastCalledWith(["dog", "panda"]);
      expect(result.values).toEqual({[`${result.steps[0]!.ref} Animals`]: ["Dog", "Panda"]});

      const again = await run(agent, {action: "setValue", args: ["Dog", "Panda"], ref: "Animals"});

      expect(again.steps[0]?.result).toMatch(/is already \["Dog","Panda"\], so nothing changed\./);
      expect(onChange).toHaveBeenCalledTimes(3);

      expect((await run(agent, {action: "clear", ref: "Animals"})).ok).toBe(true);
      expect(byLabel(agent.snapshot(), "Animals")?.value).toEqual([]);
    });

    it("supports refusing an unknown item, and asking before a marked one", async () => {
      const onChange = vi.fn();

      render(<AnimalsFixture onChange={onChange} />);

      const agent = createAgent();

      expect(
        (await run(agent, {action: "setValue", args: ["Mars"], ref: "Animals"})).error?.message,
      ).toBe('No item "Mars" in Animals. Its items: Cat, Dog, Panda, Snake.');
      expect(
        (await run(agent, {action: "setValue", args: ["Cat", "Snake"], ref: "Animals"})).error
          ?.message,
      ).toBe('Needs a person: "Adopts a snake". Ask them to use "Snake" themselves.');
      expect(onChange).not.toHaveBeenCalled();
    });
  });
});
