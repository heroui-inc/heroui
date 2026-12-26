import type {AgentItem} from "./types";

import {
  click,
  clip,
  fire,
  fireMouse,
  fold,
  inDocumentOrder,
  isAgentHidden,
  isDisabled,
  isInternal,
  isRendered,
  isSecret,
  labelOf,
  pressKey,
  referenced,
  rootLabelOf,
  setNativeValue,
  settle,
  textOf,
  typeInto,
  typeSegment,
  waitFor,
} from "./dom";
import {registeredComponents} from "./registry";

/** An error whose message is written for the agent to read and act on. */
export class AgentError extends Error {
  override name = "AgentError";
}

type Action = (...args: unknown[]) => unknown;

/** One component found on the page, with what the bridge needs to read and drive it. */
export interface Found {
  /** The element that identifies the component and carries its refs and marks. */
  el: Element;
  kind: string;
  /** 0: fields and composites. 1: buttons. 2: links and status text. Used when capping. */
  rank: 0 | 1 | 2;
  label?: string;
  secret?: boolean;
  /** The value is always one of `items`. */
  closed?: boolean;
  note?: string;
  state: () => Record<string, unknown>;
  items?: () => AgentItem[];
  actions: () => Record<string, Action>;
}

/* -------------------------------------------------------------------------------------------------
 * Helpers
 * -----------------------------------------------------------------------------------------------*/
const MAX_LISTED = 20;

export const listItems = (items: AgentItem[]): string => {
  if (items.length === 0) return "nothing";

  const labels = items.slice(0, MAX_LISTED).map((item) => item.label || item.value);
  const rest = items.length - labels.length;

  return rest > 0 ? `${labels.join(", ")}, and ${rest} more` : labels.join(", ");
};

/** Resolves an argument to one of a list's items, by exact value or by label. */
export const pickItem = (items: AgentItem[], arg: unknown, name: string): AgentItem => {
  const text = String(arg);
  const byValue = items.find((item) => item.value === text);

  if (byValue) return byValue;

  const matches = items.filter((item) => fold(item.label) === fold(text));

  if (matches.length > 1) {
    throw new AgentError(
      `"${text}" names ${matches.length} items in ${name}. Use a value: ${matches
        .map((item) => item.value)
        .join(", ")}.`,
    );
  }

  const [match] = matches;

  if (!match) throw new AgentError(`No item "${text}" in ${name}. Its items: ${listItems(items)}.`);
  if (match.disabled) throw new AgentError(`"${match.label}" is disabled in ${name}.`);

  return match;
};

const isExpanded = (element: Element) => element.getAttribute("aria-expanded") === "true";

/** Items inside a list or popup that the agent may see: anything marked `data-agent-hidden` is left out. */
const listed = (container: Element, selector: string): Element[] =>
  Array.from(container.querySelectorAll(selector)).filter((item) => !isAgentHidden(item));

/** Runs before the bridge presses an item inside a list or popup. Throws to refuse it. */
export type CheckItem = (item: Element) => Promise<void>;

export interface DiscoverOptions {
  /** Lets the caller ask for permission when the item itself carries a `data-agent-confirm` mark. */
  checkItem?: CheckItem;
}

const optionItem = (option: Element): AgentItem => {
  const label = textOf(option) || labelOf(option) || "";
  const item: AgentItem = {label, value: option.getAttribute("data-key") ?? label};

  if (option.getAttribute("aria-disabled") === "true") item.disabled = true;

  return item;
};

/** Opens a popup from its trigger, presses the item with the given text, and reports a miss. */
const pressInPopup = async (
  trigger: Element,
  text: string,
  selector: string,
  name: string,
  checkItem?: CheckItem,
): Promise<void> => {
  const wasOpen = isExpanded(trigger);

  if (!wasOpen) click(trigger);

  const popup = await waitFor(() => referenced(trigger, "aria-controls")[0]);
  const read = () => (popup ? listed(popup, selector) : []);
  const matches = (option: Element) =>
    option.getAttribute("data-key") === text || fold(textOf(option)) === fold(text);
  const option = await waitFor(() => read().find(matches), 600);

  if (!option || option.getAttribute("aria-disabled") === "true") {
    const seen = read().map(optionItem);

    if (!wasOpen && popup) pressKey(popup, "Escape");
    await settle();

    throw new AgentError(
      option
        ? `"${text}" is disabled in ${name}.`
        : `No item "${text}" in ${name}. Its items: ${listItems(seen)}.`,
    );
  }

  try {
    await checkItem?.(option);
  } catch (error) {
    if (!wasOpen && popup) pressKey(popup, "Escape");
    await settle();
    throw error;
  }

  click(option);
  await settle();
};

/**
 * Opens a list from its trigger so its rendered options can be read, runs `inspect`, then
 * closes the list again if it was closed. The options carry what a hidden native twin does not:
 * which items are disabled, hidden from agents, or marked for a person.
 */
const withRenderedOptions = async <T>(
  trigger: Element,
  inspect: (options: Element[]) => Promise<T>,
): Promise<T> => {
  const wasOpen = isExpanded(trigger);
  const active = trigger.ownerDocument.activeElement as HTMLElement | null;

  if (!wasOpen) click(trigger);

  const popup = await waitFor(() => referenced(trigger, "aria-controls")[0]);

  try {
    return await inspect(popup ? Array.from(popup.querySelectorAll('[role="option"]')) : []);
  } finally {
    if (!wasOpen && popup) {
      pressKey(popup, "Escape");
      await settle();
      // Opening the list moved focus into it; looking leaves focus where the person had it.
      if (active && active !== trigger.ownerDocument.body && active.isConnected) {
        active.focus({preventScroll: true});
      }
    }
  }
};

/**
 * Chooses options in a native `<select>`, then fires `events` on it. React Aria's hidden select
 * handles `input` and `change` alike, so it gets `change` alone: both would report one choice twice.
 */
const chooseOptions = (
  select: HTMLSelectElement,
  args: unknown[],
  events: readonly string[],
): void => {
  const values = args.flat().map(String);

  if (select.multiple) {
    for (const option of Array.from(select.options)) {
      option.selected = values.includes(option.value);
    }
  } else {
    setNativeValue(select, values[0] ?? "");
  }

  for (const type of events) fire(select, type);
};

const RANGE_NOTE =
  'setValue takes {start, end}, like {"start": "2026-04-02", "end": "2026-04-09"}.';

/**
 * The two ends of a range argument: `{start, end}`, `[start, end]`, or the start and end as two
 * arguments. One date alone is refused before anything is typed, so no half-set range is left.
 */
const rangeEnds = ([first, second]: unknown[], name: string): [unknown, unknown] => {
  if (Array.isArray(first)) return [first[0], first[1]];

  if (first !== null && typeof first === "object") {
    const {end, start} = first as {end?: unknown; start?: unknown};

    return [start, end];
  }

  if (typeof first === "string" && first !== "" && second === undefined) {
    throw new AgentError(`${name} ${RANGE_NOTE}`);
  }

  return [first, second];
};

/**
 * A number, or text that is one number and nothing else. Grouped digits such as "1,000" are
 * refused rather than read as 1, and so are lists, objects, and flags.
 */
const toNumber = (arg: unknown): number => {
  if (typeof arg === "number") return arg;
  if (typeof arg === "string" && /^\s*[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?\s*$/i.test(arg)) {
    return Number.parseFloat(arg);
  }

  return Number.NaN;
};

/** Text for a field: a string, or a number written out. Anything else is refused. */
const toText = (arg: unknown, name: string, maxLength?: number): string => {
  if (arg === null || arg === undefined) return "";
  if (typeof arg !== "string" && typeof arg !== "number") {
    throw new AgentError(`${name} takes text, not ${Array.isArray(arg) ? "a list" : typeof arg}.`);
  }

  const text = String(arg);

  if (maxLength !== undefined && maxLength >= 0 && text.length > maxLength) {
    throw new AgentError(`${name} takes at most ${maxLength} characters, not ${text.length}.`);
  }

  return text;
};

const toBoolean = (arg: unknown, name: string): boolean => {
  if (typeof arg !== "boolean") throw new AgentError(`${name} takes true or false.`);

  return arg;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;

const FIELD_KINDS: Record<string, string> = {
  "color-field": "color-field",
  "input-otp": "input-otp",
  "number-field": "number-field",
  "search-field": "search-field",
  textfield: "text-field",
};

const FIELD_ROOTS = Object.keys(FIELD_KINDS)
  .map((slot) => `[data-slot="${slot}"]`)
  .join(", ");

const DIALOG_TEXT = 1500;
const DIALOG_HEADING = '[data-slot$="heading"], [data-slot$="title"], h1, h2, h3, [role="heading"]';
const DIALOG_TEXT_SKIP = `button, [role="button"], ${DIALOG_HEADING}`;

const DIALOG_KINDS: Record<string, string> = {
  "alert-dialog-dialog": "alert-dialog",
  "drawer-dialog": "drawer",
  "modal-dialog": "modal",
  "popover-dialog": "popover",
  "sheet-dialog": "sheet",
  toast: "toast",
};

/* -------------------------------------------------------------------------------------------------
 * Date and time segments
 * -----------------------------------------------------------------------------------------------*/
const SEGMENT = '[role="spinbutton"][data-type]';
const SEGMENT_ROOTS =
  '[data-slot="time-field"], [data-slot="date-range-picker"], [data-slot="date-field"], [data-slot="date-picker"]';

const segmentsOf = (container: Element): Map<string, HTMLElement> =>
  new Map(
    Array.from(container.querySelectorAll<HTMLElement>(SEGMENT), (segment) => [
      segment.getAttribute("data-type") ?? "",
      segment,
    ]),
  );

const segmentNumber = (segment: Element | undefined): number | undefined => {
  const raw = segment?.getAttribute("aria-valuenow");

  return raw === null || raw === undefined || raw === "" ? undefined : Number(raw);
};

const pad = (value: number, length = 2): string => String(value).padStart(length, "0");

/** Reads a segmented field as ISO text (`2026-01-31`, `09:30`, or both joined by `T`). */
const readSegments = (container: Element | undefined): string | null => {
  if (!container) return null;

  const segments = segmentsOf(container);
  const read = (type: string) => segmentNumber(segments.get(type));
  const out: string[] = [];

  if (segments.has("year")) {
    const [year, month, day] = [read("year"), read("month"), read("day")];

    if (year === undefined || month === undefined || day === undefined) return null;
    out.push(`${pad(year, 4)}-${pad(month)}-${pad(day)}`);
  }

  if (segments.has("hour")) {
    const [hour, minute] = [read("hour"), read("minute")];

    if (hour === undefined || (segments.has("minute") && minute === undefined)) return null;

    // With an AM/PM segment the hour reads 1-12.
    const hour24 = segments.has("dayPeriod")
      ? (hour % 12) + (read("dayPeriod") === 1 ? 12 : 0)
      : hour;
    const seconds = segments.has("second") ? `:${pad(read("second") ?? 0)}` : "";

    out.push(`${pad(hour24)}:${pad(minute ?? 0)}${seconds}`);
  }

  return out.join("T") || null;
};

/** Types ISO text into a segmented field, then checks that the field took it. */
const writeSegments = async (container: Element, text: string, name: string): Promise<void> => {
  const segments = segmentsOf(container);
  const wantsDate = segments.has("year");
  const wantsTime = segments.has("hour");
  const [dateText, timeText] = text.includes("T")
    ? text.split("T")
    : wantsDate
      ? [text, undefined]
      : [undefined, text];
  const date = dateText?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const time = timeText?.match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);

  if (wantsDate !== Boolean(date) || wantsTime !== Boolean(time)) {
    const kind = wantsDate && wantsTime ? "a date and time" : wantsDate ? "a date" : "a time";
    const example = [wantsDate ? "2026-01-31" : "", wantsTime ? "09:30" : ""]
      .filter(Boolean)
      .join("T");

    throw new AgentError(`${name} takes ${kind} such as ${example}.`);
  }

  const type = async (kind: string, value: number) => {
    const segment = segments.get(kind);

    if (segment) await typeSegment(segment, String(value));
  };
  const expected: string[] = [];

  if (date) {
    // Year and month first: they decide how many days the day segment accepts.
    await type("year", Number(date[1]));
    await type("month", Number(date[2]));
    await type("day", Number(date[3]));
    expected.push(date[0]);
  }

  if (time) {
    const hour = Number(time[1]);
    const period = segments.get("dayPeriod");

    await type("hour", period ? hour % 12 || 12 : hour);

    for (let tries = 0; period && tries < 2; tries++) {
      if (segmentNumber(period) === (hour >= 12 ? 1 : 0)) break;
      period.focus();
      pressKey(period, "ArrowUp");
      await settle();
    }

    await type("minute", Number(time[2]));
    if (segments.has("second")) await type("second", Number(time[3] ?? 0));
    expected.push(`${time[1]}:${time[2]}${segments.has("second") ? `:${time[3] ?? "00"}` : ""}`);
  }

  if (readSegments(container) !== expected.join("T")) {
    throw new AgentError(`${name} didn't take ${text}. It may be outside what the field allows.`);
  }
};

const SKIPPED_INPUT_TYPES = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "hidden",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

/* -------------------------------------------------------------------------------------------------
 * Discovery
 * -----------------------------------------------------------------------------------------------*/

/**
 * The selected labels of a combo box that holds several items, read from its list while it's open.
 * React Aria renders the list only then, so the last reading is kept and trusted while the
 * `ComboBox.Value` text still shows what it showed then.
 */
const comboReadings = new WeakMap<Element, {labels: string[]; text: string}>();

const multipleComboBox = (
  input: HTMLInputElement,
  comboRoot: Element | null,
  trigger: HTMLElement | null | undefined,
  options: () => Element[],
  name: () => string,
  checkItem?: CheckItem,
): Omit<Found, "el"> & {el: Element} => {
  const valueText = () => {
    const shown = comboRoot?.querySelector('[data-slot="combo-box-value"]');

    if (!shown) return {placeholder: false, text: ""};

    // Raw text: an open list hides the rest of the page from assistive technology, this included.
    return {
      placeholder: shown.hasAttribute("data-placeholder"),
      text: (shown.textContent ?? "").replace(/\s+/g, " ").trim(),
    };
  };
  const isSelected = (option: Element) => option.getAttribute("aria-selected") === "true";
  const read = (): string[] | string | undefined => {
    const shown = valueText();
    const list = options();

    if (isExpanded(input) && list.length > 0) {
      const labels = list.filter(isSelected).map((option) => optionItem(option).label);

      comboReadings.set(input, {labels, text: shown.text});

      return labels;
    }
    if (shown.placeholder) return [];

    const last = comboReadings.get(input);

    if (last && last.text === shown.text) return last.labels;

    return shown.text || undefined;
  };
  const open = async () => {
    if (!isExpanded(input)) {
      typeInto(input, "", {blur: false});
      if (trigger) click(trigger);
      else pressKey(input, "ArrowDown");
    }

    await waitFor(() => options().length > 0, 600);
    // The list renders its items before it marks the selected ones.
    await settle();

    return options();
  };
  const close = async () => {
    if (isExpanded(input)) pressKey(input, "Escape");
    await settle();
    input.blur();
    await settle();
  };
  const setValues = async (...args: unknown[]) => {
    // Named before the list opens: an open list hides the rest of the page, its label included.
    const title = name();
    const wanted = args.flat().map((arg) => toText(arg, title));
    const all = await open();

    try {
      const keyOf = (option: Element) => optionItem(option).value;
      const chosen = wanted.map((text) => {
        const option = all.find(
          (candidate) =>
            candidate.getAttribute("data-key") === text || fold(textOf(candidate)) === fold(text),
        );

        if (!option) {
          throw new AgentError(
            `No item "${text}" in ${title}. Its items: ${listItems(all.map(optionItem))}.`,
          );
        }
        if (option.getAttribute("aria-disabled") === "true") {
          throw new AgentError(`"${textOf(option)}" is disabled in ${title}.`);
        }

        return keyOf(option);
      });
      const toggled = all.filter((option) => isSelected(option) !== chosen.includes(keyOf(option)));

      // Every item a step adds or takes out is checked before any of them changes.
      for (const option of toggled) await checkItem?.(option);

      for (const key of toggled.map(keyOf)) {
        const option = (await open()).find((candidate) => keyOf(candidate) === key);

        if (option) click(option);
        await settle();
      }

      read();
    } finally {
      await close();
    }
  };

  return {
    actions: (): Record<string, Action> =>
      input.readOnly ? {} : {clear: () => setValues(), setValue: setValues},
    el: input,
    items: () => options().map(optionItem),
    kind: comboRoot?.getAttribute("data-slot") ?? "combo-box",
    note: "setValue takes every item to hold, as labels: it opens the list, adds the missing ones, and takes out the rest.",
    rank: 0,
    state: () => ({
      multiple: true,
      open: isExpanded(input),
      readOnly: input.readOnly || undefined,
      value: read(),
    }),
  };
};

/**
 * Finds the components under `root`. HeroUI components render the semantics the bridge
 * relies on (roles, labels, `data-slot`, and the hidden native controls React Aria keeps
 * for forms), so they are read from the page. Custom components join through the registry.
 */
export const discover = (root: ParentNode, options: DiscoverOptions = {}): Found[] => {
  const {checkItem} = options;
  const found: Found[] = [];
  const claimed = new Set<Element>();
  const owned: Element[] = [];

  const all = <T extends Element>(selector: string): T[] =>
    Array.from(root.querySelectorAll<T>(selector));

  const free = (element: Element): boolean =>
    !claimed.has(element) &&
    !isInternal(element) &&
    !isAgentHidden(element) &&
    !owned.some((owner) => owner !== element && owner.contains(element)) &&
    isRendered(element);

  const claim = (elements: Iterable<Element | null | undefined>) => {
    for (const element of elements) if (element) claimed.add(element);
  };

  const add = (entry: Found, claims: Iterable<Element | null | undefined> = []) => {
    found.push(entry);
    claimed.add(entry.el);
    claim(claims);
  };

  /* Custom components ------------------------------------------------------------------------- */
  for (const [element, read] of registeredComponents()) {
    if (!root.contains(element) || isAgentHidden(element) || !isRendered(element)) continue;

    const options = read();

    if (!options.exposeChildren) owned.push(element);
    if (options.shown && !options.shown()) {
      claimed.add(element);
      continue;
    }

    add({
      actions: () => (options.actions ?? {}) as Record<string, Action>,
      closed: options.closed,
      el: element,
      items: options.items,
      kind: options.component,
      label: options.label,
      rank: 0,
      secret: options.secret,
      state: () => options.state?.() ?? {},
    });
  }

  /* Select: React Aria keeps a hidden native <select> with every option ------------------------ */
  for (const select of all<HTMLSelectElement>('[data-testid="hidden-select-container"] select')) {
    const container = select.closest('[data-testid="hidden-select-container"]');
    const selectRoot = container?.parentElement;

    if (!selectRoot) continue;

    const listTrigger = selectRoot.querySelector('button[aria-haspopup="listbox"]');
    const trigger = listTrigger ?? selectRoot;

    if (!free(trigger)) continue;

    const name = () => labelOf(trigger) ?? rootLabelOf(selectRoot) ?? "this list";
    /** Options in the open list, by key. Empty while the list is closed. */
    const renderedOptions = () =>
      new Map(
        referenced(trigger, "aria-controls").flatMap((list) =>
          Array.from(list.querySelectorAll('[role="option"]'), (option) => [
            option.getAttribute("data-key"),
            option,
          ]),
        ),
      );
    const items = () => {
      const rendered = renderedOptions();

      return Array.from(select.options)
        .filter((option) => {
          const shown = rendered.get(option.value);

          return option.value !== "" && !(shown && isAgentHidden(shown));
        })
        .map((option) => ({
          label: clip(option.textContent ?? ""),
          value: option.value,
          ...(rendered.get(option.value)?.getAttribute("aria-disabled") === "true"
            ? {disabled: true}
            : {}),
        }));
    };
    const clearButton = selectRoot.querySelector('[data-slot$="clear-button"]');

    const selectedValues = () =>
      Array.from(select.selectedOptions, (option) => option.value).filter(Boolean);

    /**
     * The native twin knows nothing of disabled items or marks, so the rendered list is checked:
     * the items a step chooses, and the chosen items it takes out of the value.
     */
    const checkChoices = (values: string[]) => {
      const dropped = selectedValues().filter((value) => !values.includes(value));
      const added = values.filter((value) => !selectedValues().includes(value));

      if (added.length === 0 && dropped.length === 0) return Promise.resolve();

      return withRenderedOptions(trigger, async (options) => {
        const optionOf = (value: string) =>
          options.find((candidate) => candidate.getAttribute("data-key") === value);

        for (const value of added) {
          const option = optionOf(value);

          if (!option) continue;

          const label = textOf(option) || value;

          if (isAgentHidden(option)) throw new AgentError(`No item "${label}" in ${name()}.`);
          if (option.getAttribute("aria-disabled") === "true") {
            throw new AgentError(`"${label}" is disabled in ${name()}.`);
          }
          await checkItem?.(option);
        }

        for (const value of dropped) {
          const option = optionOf(value);

          if (option) await checkItem?.(option);
        }
      });
    };

    add(
      {
        actions: () => {
          const actions: Record<string, Action> = {
            setValue: async (...args) => {
              if (listTrigger) await checkChoices(args.flat().map(String).filter(Boolean));

              chooseOptions(select, args, ["change"]);
            },
          };

          if (clearButton && isRendered(clearButton)) {
            actions["clear"] = async () => {
              if (listTrigger) await checkChoices([]);
              click(clearButton);
            };
          }

          return actions;
        },
        closed: true,
        el: trigger,
        items,
        kind: selectRoot.getAttribute("data-slot") ?? "select",
        label: labelOf(trigger) ?? rootLabelOf(selectRoot),
        rank: 0,
        state: () => ({
          multiple: select.multiple || undefined,
          open: isExpanded(trigger),
          value: select.multiple
            ? Array.from(select.selectedOptions, (option) => option.value)
            : select.value || null,
        }),
      },
      [
        ...Array.from(selectRoot.querySelectorAll("button")),
        ...referenced(trigger, "aria-controls"),
      ],
    );
  }

  /* Date fields and pickers: React Aria keeps a hidden native date input ----------------------- */
  const dateRoots = new Map<Element, HTMLInputElement[]>();

  for (const input of all<HTMLInputElement>('[data-testid="hidden-dateinput-container"] input')) {
    const dateRoot = input.closest(
      '[data-testid="hidden-dateinput-container"]',
    )?.previousElementSibling;

    if (dateRoot) dateRoots.set(dateRoot, [...(dateRoots.get(dateRoot) ?? []), input]);
  }

  for (const [dateRoot, inputs] of dateRoots) {
    const group = dateRoot.querySelector('[role="group"]') ?? dateRoot;

    if (!free(group)) continue;

    const name = () => rootLabelOf(group) ?? rootLabelOf(dateRoot) ?? "This field";
    const write = (input: HTMLInputElement | undefined, arg: unknown) => {
      if (!input) return;

      const text = String(arg ?? "");
      const pattern = input.type === "date" ? ISO_DATE : ISO_DATE_TIME;

      if (text && !pattern.test(text)) {
        throw new AgentError(
          `${name()} takes ${
            input.type === "date"
              ? "a date such as 2026-01-31"
              : "a date and time such as 2026-01-31T09:30"
          }.`,
        );
      }
      setNativeValue(input, text);
      fire(input, "input");
      fire(input, "change");
    };

    add(
      {
        actions: () => ({
          setValue: (...args) => {
            if (inputs.length === 1) return write(inputs[0], args[0]);

            const [start, end] = rangeEnds(args, name());

            write(inputs[0], start);
            write(inputs[1], end);
          },
        }),
        el: group,
        kind: dateRoot.getAttribute("data-slot") ?? "date-field",
        label: rootLabelOf(group) ?? rootLabelOf(dateRoot),
        note: inputs.length > 1 ? RANGE_NOTE : undefined,
        rank: 0,
        state: () => ({
          value:
            inputs.length === 1
              ? inputs[0]?.value || null
              : {end: inputs[1]?.value || null, start: inputs[0]?.value || null},
        }),
      },
      [dateRoot, ...Array.from(dateRoot.querySelectorAll('button, [role="group"]'))],
    );
  }

  /* Date ranges and time fields have no native twin, so they are typed segment by segment ------ */
  for (const fieldRoot of all(SEGMENT_ROOTS)) {
    const group = fieldRoot.querySelector('[role="group"]') ?? fieldRoot;

    if (!free(group) || !fieldRoot.querySelector(SEGMENT)) continue;

    const parts = Array.from(fieldRoot.querySelectorAll('[data-slot="date-input-group-input"]'));
    const inputs = parts.length > 0 ? parts : [group];
    const name = () => rootLabelOf(group) ?? rootLabelOf(fieldRoot) ?? "This field";

    add(
      {
        actions: () => ({
          setValue: async (...args) => {
            const active = group.ownerDocument.activeElement as HTMLElement | null;
            const values = inputs.length === 1 ? [args[0]] : rangeEnds(args, name());

            for (const [index, input] of inputs.entries()) {
              await writeSegments(input, String(values[index] ?? ""), name());
            }

            // Leaving the field lets it commit and validate, as it does for a person.
            if (active && active !== group.ownerDocument.body && !group.contains(active)) {
              active.focus();
            } else {
              (group.ownerDocument.activeElement as HTMLElement | null)?.blur();
            }
          },
        }),
        el: group,
        kind: fieldRoot.getAttribute("data-slot") ?? "date-field",
        label: rootLabelOf(group) ?? rootLabelOf(fieldRoot),
        note: inputs.length > 1 ? RANGE_NOTE : undefined,
        rank: 0,
        state: () => ({
          value:
            inputs.length === 1
              ? readSegments(inputs[0])
              : {end: readSegments(inputs[1]), start: readSegments(inputs[0])},
        }),
      },
      [fieldRoot, ...Array.from(fieldRoot.querySelectorAll('button, [role="group"]'))],
    );
  }

  /* Combo boxes ------------------------------------------------------------------------------- */
  for (const input of all<HTMLInputElement>('input[role="combobox"]')) {
    if (!free(input)) continue;

    const comboRoot = input.closest('[data-slot="combo-box"], [data-slot="autocomplete"]');
    const options = () =>
      referenced(input, "aria-controls").flatMap((list) => listed(list, '[role="option"]'));
    const name = () => labelOf(input) ?? "this list";
    const trigger = comboRoot?.querySelector<HTMLElement>('button[aria-haspopup="listbox"]');
    const isMultiple = () =>
      comboRoot?.getAttribute("data-selection-mode") === "multiple" ||
      referenced(input, "aria-controls").some(
        (list) => list.getAttribute("aria-multiselectable") === "true",
      );

    if (isMultiple()) {
      add(multipleComboBox(input, comboRoot, trigger, options, name, checkItem), [
        ...Array.from(comboRoot?.querySelectorAll('button[aria-haspopup="listbox"]') ?? []),
        ...referenced(input, "aria-controls"),
      ]);
      continue;
    }

    add(
      {
        actions: (): Record<string, Action> =>
          input.readOnly
            ? {}
            : {
                clear: () => typeInto(input, ""),
                setValue: async (arg) => {
                  const text = toText(arg, name());
                  const previous = input.value;

                  typeInto(input, text, {blur: false});

                  const option = text
                    ? await waitFor(
                        () =>
                          options().find(
                            (candidate) =>
                              candidate.getAttribute("data-key") === text ||
                              fold(textOf(candidate)) === fold(text),
                          ),
                        600,
                      )
                    : undefined;
                  const seen = options().map(optionItem);

                  if (option) {
                    try {
                      await checkItem?.(option);
                    } catch (error) {
                      // Put the field back the way it was, so a refused choice leaves no trace.
                      typeInto(input, previous);
                      await settle();
                      throw error;
                    }
                    click(option);
                  }
                  await settle();
                  input.blur();
                  await settle();

                  if (!option && fold(input.value) !== fold(text)) {
                    throw new AgentError(
                      seen.length > 0
                        ? `No item "${text}" in ${name()}. Matching items: ${listItems(seen)}.`
                        : `No item "${text}" in ${name()}.`,
                    );
                  }
                },
              },
        el: input,
        items: () => options().map(optionItem),
        kind: comboRoot?.getAttribute("data-slot") ?? "combo-box",
        note: "setValue takes an item's label and opens the list to find it.",
        rank: 0,
        state: () => ({
          open: isExpanded(input),
          placeholder: (!input.value && input.placeholder) || undefined,
          readOnly: input.readOnly || undefined,
          value: input.value,
        }),
      },
      [
        ...Array.from(comboRoot?.querySelectorAll('button[aria-haspopup="listbox"]') ?? []),
        ...referenced(input, "aria-controls"),
      ],
    );
  }

  /* Selects too large for a native twin: found by their trigger -------------------------------- */
  for (const trigger of all('button[aria-haspopup="listbox"]')) {
    if (!free(trigger)) continue;

    const name = () => labelOf(trigger) ?? "this list";

    add(
      {
        actions: () => ({
          setValue: (arg) =>
            pressInPopup(trigger, String(arg), '[role="option"]', name(), checkItem),
        }),
        el: trigger,
        items: () =>
          referenced(trigger, "aria-controls").flatMap((list) =>
            listed(list, '[role="option"]').map(optionItem),
          ),
        kind: "select",
        note: "setValue takes an item's label and opens the list to find it.",
        rank: 0,
        state: () => ({
          open: isExpanded(trigger),
          value: textOf(trigger.querySelector('[data-slot$="value"]') ?? trigger) || null,
        }),
      },
      referenced(trigger, "aria-controls"),
    );
  }

  /* Native selects ---------------------------------------------------------------------------- */
  for (const select of all<HTMLSelectElement>("select")) {
    if (!free(select)) continue;

    add({
      actions: () => ({
        setValue: (...args) => chooseOptions(select, args, ["input", "change"]),
      }),
      closed: true,
      el: select,
      items: () =>
        Array.from(select.options, (option) => ({
          label: clip(option.textContent ?? ""),
          value: option.value,
          ...(option.disabled ? {disabled: true} : {}),
        })),
      kind: "select",
      rank: 0,
      state: () => ({
        multiple: select.multiple || undefined,
        value: select.multiple
          ? Array.from(select.selectedOptions, (option) => option.value)
          : select.value,
      }),
    });
  }

  /* Radio groups ------------------------------------------------------------------------------ */
  for (const group of all('[role="radiogroup"]')) {
    if (!free(group)) continue;

    // Items a person can't reach, hidden or kept from agents, are neither listed nor chosen.
    const radios = () =>
      Array.from(group.querySelectorAll<HTMLElement>('input[type="radio"], [role="radio"]')).filter(
        (radio) => !isAgentHidden(radio) && isRendered(radio),
      );
    // A toggle button group renders its items as buttons with the radio role: their `value` is
    // empty, so the key or label names them.
    const valueOf = (radio: Element) =>
      (radio.tagName === "INPUT" ? (radio as HTMLInputElement).value : "") ||
      radio.getAttribute("data-key") ||
      labelOf(radio) ||
      "";
    const isChecked = (radio: Element) =>
      radio.tagName === "INPUT"
        ? (radio as HTMLInputElement).checked
        : radio.getAttribute("aria-checked") === "true";
    const name = () => rootLabelOf(group) ?? "this group";

    add(
      {
        actions: () => ({
          setValue: async (arg) => {
            const all = radios();
            const radio = all.find((candidate) => valueOf(candidate) === String(arg));

            if (!radio) {
              throw new AgentError(
                `No item "${String(arg)}" in ${name()}. Its items: ${listItems(all.map((r) => ({label: labelOf(r) ?? valueOf(r), value: valueOf(r)})))}.`,
              );
            }
            if (isChecked(radio)) return;

            // Choosing one releases another: a mark on either needs its say.
            await checkItem?.(radio);

            const released = all.find(isChecked);

            if (released) await checkItem?.(released);
            click(radio);
          },
        }),
        closed: true,
        el: group,
        items: () =>
          radios().map((radio) => ({
            label: labelOf(radio) ?? valueOf(radio),
            value: valueOf(radio),
            ...(isDisabled(radio) ? {disabled: true} : {}),
          })),
        kind: "radio-group",
        label: rootLabelOf(group),
        rank: 0,
        state: () => {
          const checked = radios().find(isChecked);

          return {value: checked ? valueOf(checked) : null};
        },
      },
      Array.from(group.querySelectorAll('input[type="radio"], [role="radio"]')),
    );
  }

  /* Sliders ----------------------------------------------------------------------------------- */
  for (const input of all<HTMLInputElement>('input[type="range"]')) {
    if (!free(input)) continue;

    const sliderRoot = input.closest('[data-slot="slider"], [data-slot="color-slider"]');
    const bound = (attribute: "max" | "min" | "step") =>
      input[attribute] === "" ? undefined : Number(input[attribute]);

    add({
      actions: () => ({
        setValue: (arg) => {
          const value = toNumber(arg);
          const min = bound("min") ?? 0;
          const max = bound("max") ?? 100;

          if (Number.isNaN(value) || value < min || value > max) {
            throw new AgentError(
              `${labelOf(input) ?? "This slider"} takes a number from ${min} to ${max}.`,
            );
          }
          // React Aria commits (`onChangeEnd`) when a drag ends, so the change is made inside
          // one, as a person's would be.
          const thumb = input.closest('[data-slot$="slider-thumb"]') ?? input.parentElement;
          const active = input.ownerDocument.activeElement as HTMLElement | null;

          if (thumb) fireMouse(thumb, "mousedown");
          setNativeValue(input, String(value));
          fire(input, "input");
          fire(input, "change");
          if (thumb) fireMouse(input.ownerDocument.defaultView ?? window, "mouseup");
          // The drag focused the thumb; give focus back to wherever the person left it.
          if (active && active !== input && active !== input.ownerDocument.body) {
            active.focus({preventScroll: true});
          } else if (active !== input) {
            input.blur();
          }
        },
      }),
      el: input,
      kind: sliderRoot?.getAttribute("data-slot") ?? "slider",
      rank: 0,
      state: () => ({
        max: bound("max"),
        min: bound("min"),
        step: bound("step"),
        value: Number(input.value),
      }),
    });
  }

  /* Checkboxes, switches, and lone radios ------------------------------------------------------ */
  for (const control of all<HTMLElement>(
    'input[type="checkbox"], input[type="radio"], [role="checkbox"], [role="switch"], [role="radio"]',
  )) {
    if (!free(control)) continue;

    const native = control.tagName === "INPUT" ? (control as HTMLInputElement) : null;
    const role = control.getAttribute("role");
    const isRadio = native?.type === "radio" || role === "radio";
    const read = (): boolean | "mixed" => {
      if (native) return native.indeterminate ? "mixed" : native.checked;

      const state = control.getAttribute("aria-checked");

      return state === "mixed" ? "mixed" : state === "true";
    };
    const name = () => labelOf(control) ?? "This control";

    add({
      actions: () => ({
        setChecked: async (arg) => {
          const next = toBoolean(arg, name());

          if (isRadio && !next) throw new AgentError(`${name()} is a radio. Choose another one.`);

          // A mixed box flips the checked state hidden under it, so one click can land on either
          // side. A second click settles it; anything else means the app overrode the change.
          for (let tries = 0; tries < 2 && read() !== next; tries++) {
            click(control);
            await settle();
          }

          if (read() !== next) throw new AgentError(`${name()} didn't change to ${next}.`);
        },
        ...(isRadio ? {} : {toggle: () => click(control)}),
      }),
      el: control,
      kind: role === "switch" ? "switch" : isRadio ? "radio" : "checkbox",
      rank: 0,
      state: () => ({checked: read()}),
    });
  }

  /* Text controls ----------------------------------------------------------------------------- */
  for (const control of all<HTMLInputElement | HTMLTextAreaElement>("input, textarea")) {
    if (control.tagName === "INPUT" && SKIPPED_INPUT_TYPES.has(control.type)) continue;
    if (control.hasAttribute("hidden") || !free(control)) continue;

    const fieldRoot = control.closest(FIELD_ROOTS);
    const slot = fieldRoot?.getAttribute("data-slot");
    const kind =
      (slot ? FIELD_KINDS[slot] : undefined) ??
      (control.tagName === "TEXTAREA"
        ? "textarea"
        : control.type === "search"
          ? "search-field"
          : "input");

    add(
      {
        actions: (): Record<string, Action> =>
          control.readOnly
            ? {}
            : {
                clear: () => typeInto(control, ""),
                setValue: (arg) => {
                  const name = labelOf(control) ?? "This field";

                  // React Aria parses a number field's text in the page's locale, so a number
                  // or numeric text is passed on and anything else is refused here.
                  if (
                    kind === "number-field" &&
                    !(typeof arg === "number" && Number.isFinite(arg)) &&
                    !(typeof arg === "string" && /\d/.test(arg))
                  ) {
                    throw new AgentError(`${name} takes a number.`);
                  }

                  typeInto(
                    control,
                    toText(arg, name, control.maxLength > 0 ? control.maxLength : undefined),
                  );
                },
              },
        el: control,
        kind,
        rank: 0,
        secret: isSecret(control),
        state: () => ({
          placeholder: (!control.value && control.placeholder) || undefined,
          readOnly: control.readOnly || undefined,
          value: control.value,
        }),
      },
      kind === "number-field" || kind === "search-field"
        ? Array.from(fieldRoot?.querySelectorAll("button") ?? [])
        : [],
    );
  }

  /* Tabs -------------------------------------------------------------------------------------- */
  for (const list of all('[role="tablist"]')) {
    if (!free(list)) continue;

    const tabs = () =>
      Array.from(list.querySelectorAll('[role="tab"]')).filter(
        (tab) => !isAgentHidden(tab) && isRendered(tab),
      );
    const valueOf = (tab: Element) => tab.getAttribute("data-key") ?? textOf(tab);
    const isSelected = (tab: Element) => tab.getAttribute("aria-selected") === "true";

    add(
      {
        actions: () => ({
          setValue: async (arg) => {
            const all = tabs();
            const tab = all.find((candidate) => valueOf(candidate) === String(arg));

            if (!tab)
              throw new AgentError(`No tab "${String(arg)}" in ${labelOf(list) ?? "these tabs"}.`);
            if (isSelected(tab)) return;

            await checkItem?.(tab);

            const released = all.find(isSelected);

            if (released) await checkItem?.(released);
            click(tab);
          },
        }),
        closed: true,
        el: list,
        items: () =>
          tabs().map((tab) => ({
            label: textOf(tab) || valueOf(tab),
            value: valueOf(tab),
            ...(tab.getAttribute("aria-disabled") === "true" ? {disabled: true} : {}),
          })),
        kind: "tabs",
        rank: 0,
        state: () => {
          const selected = tabs().find((tab) => tab.getAttribute("aria-selected") === "true");

          return {value: selected ? valueOf(selected) : null};
        },
      },
      [
        ...Array.from(list.querySelectorAll('[role="tab"]')),
        ...Array.from(
          list.closest('[data-slot="tabs-list-container"]')?.querySelectorAll("button") ?? [],
        ),
      ],
    );
  }

  /* Menus opened from a trigger --------------------------------------------------------------- */
  for (const trigger of all(
    'button[aria-haspopup="true"], button[aria-haspopup="menu"], [role="button"][aria-haspopup="menu"]',
  )) {
    if (!free(trigger)) continue;

    const menuItems = () =>
      referenced(trigger, "aria-controls").flatMap((menu) => listed(menu, '[role^="menuitem"]'));
    const name = () => labelOf(trigger) ?? "this menu";

    add(
      {
        actions: () => ({
          press: (arg) =>
            arg === undefined
              ? click(trigger)
              : pressInPopup(trigger, String(arg), '[role^="menuitem"]', name(), checkItem),
          setOpen: (arg) => {
            if (isExpanded(trigger) !== toBoolean(arg, name())) click(trigger);
          },
        }),
        el: trigger,
        items: () => menuItems().map(optionItem),
        kind: "menu",
        note: "press takes an item's label and opens the menu to find it.",
        rank: 1,
        state: () => ({open: isExpanded(trigger)}),
      },
      referenced(trigger, "aria-controls"),
    );
  }

  /* Dialogs, drawers, popovers, and toasts that are open --------------------------------------- */
  for (const dialog of all('[role="dialog"], [role="alertdialog"]')) {
    if (!free(dialog)) continue;

    const slot = dialog.getAttribute("data-slot") ?? "";

    add({
      actions: () => ({
        close: async () => {
          const closer = dialog.querySelector(
            '[data-slot$="close-trigger"], [data-slot="toast-close"]',
          );
          const gone = () => !isRendered(dialog);

          if (slot === "toast" && closer) click(closer);
          else pressKey(dialog, "Escape");

          if (!(await waitFor(gone, 250)) && closer) {
            click(closer);
            await waitFor(gone, 250);
          }

          if (!gone()) {
            throw new AgentError(
              `${labelOf(dialog) ?? "This dialog"} can't be dismissed. Press one of its buttons.`,
            );
          }
        },
      }),
      el: dialog,
      kind: DIALOG_KINDS[slot] ?? dialog.getAttribute("role") ?? "dialog",
      label: labelOf(dialog) ?? (textOf(dialog.querySelector(DIALOG_HEADING)) || undefined),
      rank: 0,
      // Its body text, without what the snapshot names elsewhere: the heading and the buttons.
      state: () => ({open: true, text: textOf(dialog, DIALOG_TEXT, DIALOG_TEXT_SKIP) || undefined}),
    });
  }

  /* Lists and menus that are always on the page ------------------------------------------------ */
  for (const list of all('[role="listbox"]')) {
    if (!free(list)) continue;

    const options = () => listed(list, '[role="option"]');
    const multiple = list.getAttribute("aria-multiselectable") === "true";
    const isSelected = (option: Element) => option.getAttribute("aria-selected") === "true";

    add({
      actions: () => ({
        setValue: async (...args) => {
          const values = args.flat().map(String);
          const changing = options().filter(
            (option) => values.includes(optionItem(option).value) !== isSelected(option),
          );

          // Every item a step chooses or takes out of the value has its say first.
          for (const option of changing) await checkItem?.(option);

          for (const option of changing) {
            if (values.includes(optionItem(option).value) || multiple) click(option);
          }
        },
      }),
      closed: true,
      el: list,
      items: () => options().map(optionItem),
      kind: "list-box",
      rank: 0,
      state: () => {
        const selected = options()
          .filter(isSelected)
          .map((option) => optionItem(option).value);

        return {
          multiple: multiple || undefined,
          value: multiple ? selected : (selected[0] ?? null),
        };
      },
    });
  }

  for (const menu of all('[role="menu"]')) {
    if (!free(menu)) continue;

    const menuItems = () => listed(menu, '[role^="menuitem"]');

    add({
      actions: () => ({
        press: async (arg) => {
          const elements = menuItems();
          const items = elements.map(optionItem);
          const target = pickItem(items, arg, labelOf(menu) ?? "this menu");
          const element = elements[items.indexOf(target)];

          if (!element) return;
          await checkItem?.(element);
          click(element);
        },
      }),
      el: menu,
      items: () => menuItems().map(optionItem),
      kind: "menu",
      rank: 1,
      state: () => ({open: true}),
    });
  }

  /* Buttons: toggles, disclosures, and plain actions ------------------------------------------- */
  for (const button of all<HTMLElement>(
    'button, [role="button"], summary, input[type="button"], input[type="submit"], input[type="reset"]',
  )) {
    if (!free(button)) continue;
    // Calendar days are a grid of buttons; listing each one would bury the rest of the page.
    if (button.closest('[role="gridcell"]')) continue;
    if (!labelOf(button) && button.tabIndex < 0) continue;

    const slot = button.getAttribute("data-slot");
    const name = () => labelOf(button) ?? "This button";

    if (button.hasAttribute("aria-pressed")) {
      const isPressed = () => button.getAttribute("aria-pressed") === "true";

      add({
        actions: () => ({
          press: () => click(button),
          setPressed: (arg) => {
            if (isPressed() !== toBoolean(arg, name())) click(button);
          },
        }),
        el: button,
        kind: "toggle-button",
        rank: 1,
        state: () => ({pressed: isPressed()}),
      });
      continue;
    }

    if (button.hasAttribute("aria-expanded")) {
      add({
        actions: () => ({
          press: () => click(button),
          setOpen: (arg) => {
            if (isExpanded(button) !== toBoolean(arg, name())) click(button);
          },
        }),
        el: button,
        kind:
          slot === "accordion-trigger"
            ? "accordion"
            : slot === "disclosure-trigger"
              ? "disclosure"
              : "button",
        rank: 1,
        state: () => ({open: isExpanded(button)}),
      });
      continue;
    }

    add({
      actions: () => ({press: () => click(button)}),
      el: button,
      kind: "button",
      rank: 1,
      state: () => ({}),
    });
  }

  /* Links ------------------------------------------------------------------------------------- */
  for (const link of all<HTMLAnchorElement>("a[href]")) {
    if (!free(link)) continue;

    add({
      actions: () => ({press: () => click(link)}),
      el: link,
      kind: "link",
      rank: 2,
      state: () => ({href: link.getAttribute("href") ?? undefined}),
    });
  }

  /* Alerts and status messages ---------------------------------------------------------------- */
  for (const message of all('[role="alert"], [role="status"]')) {
    if (!free(message) || message.closest("[data-live-announcer]")) continue;

    const text = textOf(message, 240);

    if (!text) continue;

    add({
      actions: () => ({}),
      el: message,
      kind: message.getAttribute("role") === "alert" ? "alert" : "status",
      rank: 2,
      state: () => ({text: textOf(message, 240) || undefined}),
    });
  }

  return found.sort((a, b) => inDocumentOrder(a.el, b.el));
};
