import type {CheckItem, Found} from "./discover";
import type {
  Agent,
  AgentActOptions,
  AgentActResult,
  AgentAction,
  AgentAllow,
  AgentChange,
  AgentComponent,
  AgentItem,
  AgentOptions,
  AgentQuery,
  AgentStep,
  AgentStepResult,
} from "./types";

import {AgentError, discover, pickItem} from "./discover";
import {
  REDACTED,
  asAgent,
  confirmOf,
  descriptionOf,
  fold,
  groupOf,
  hasWords,
  isAgentHidden,
  isDisabled,
  isSecret,
  labelOf,
  rowOf,
  sectionsOf,
  settle,
  textOf,
  waitFor,
} from "./dom";

const MAX_COMPONENTS = 100;
const MAX_INLINE_ITEMS = 10;
const MAX_QUERY_ITEMS = 50;
/** The most closed tabs and sections one step or query opens to look for what it names. */
const MAX_LOOKS = 24;
/** The rows of each closed place a `query({closed: true})` with no text shows. */
const SAMPLED_ROWS = 3;
const CLOSED_NOTE =
  'act opens a closed section by itself to reach a component in it by its label, and a tab when the step names it first, like "Slack > Digest", so one act can hold every step. query with closed: true lists what they hold.';
const TABS_NOTE =
  'These tabs were not opened: leaving the tab shown would lose what was typed on it. A step that names a tab first, like "Slack > Digest", opens it.';
const TABS_ROOT = '[data-slot="tabs"]';
const TAB_PANEL = '[data-slot="tabs-panel"], [role="tabpanel"]';
/** Kinds that hide what they hold until they open. Tabs swap theirs instead. */
const SECTION_KINDS = new Set(["accordion", "disclosure"]);
/** Keys an `expect` step checks, in order: the first one a component has is its value. */
const EXPECT_KEYS = ["value", "checked", "pressed", "open"] as const;

/** A component named nowhere on the page. Closed places are looked through for it. */
class NotFoundError extends AgentError {}

/** An item marked for a person, which a look leaves closed. */
class MarkedPlace extends Error {}

/** A closed tab or section, by the ref of the component that opens it. */
interface Place {
  ref: string;
  label: string;
  /** A tab's value. Tabs swap what is shown; sections only add to it. */
  value?: string;
  swaps: boolean;
  /**
   * Whether opening it to look loses nothing: always for a section, and for a tab only when its
   * hidden panels stay in the page, since leaving a panel that unmounts drops what was typed there.
   */
  safe: boolean;
}

/**
 * Whether every panel of a tab list stays in the page while its tab isn't selected. The shown
 * panel is in the page either way, so each panel has to say it is force mounted.
 */
const keepsPanels = (list: Element): boolean => {
  const root = list.closest(TABS_ROOT);
  const tabs = list.querySelectorAll('[role="tab"]').length;

  if (!root || tabs === 0) return false;

  const panels = Array.from(root.querySelectorAll(TAB_PANEL)).filter(
    (panel) => panel.closest(TABS_ROOT) === root,
  );

  return (
    panels.length >= tabs &&
    panels.every((panel) => panel.getAttribute("data-force-mount") === "true")
  );
};

/** What one step or query learned while looking behind closed places. */
interface Survey {
  extra?: AgentAllow;
  signal?: AbortSignal;
  tries: number;
  /** Whether a place couldn't be opened or held nothing yet, so a look may have missed some. */
  partial: boolean;
  /** Labels each place holds, by its path, like "Notifications > Email". */
  held: Map<string, string[]>;
  /** The components a query read behind each place. */
  noted?: AgentComponent[];
  /** Which places that aren't safe to look in the step names, so it may open them. */
  names?: (label: string) => boolean;
  /** Tabs left closed because leaving the tab shown could lose what was typed there. */
  skipped: Set<string>;
  /** Closes the place a step's one way ends in, left open so it isn't opened a second time. */
  open?: () => Promise<void>;
}

/** A ref written with its place first, like "Billing > Auto renew". */
const scopeOf = (ref: string): {name: string; place: string} | undefined => {
  if (!ref.includes(">")) return undefined;

  const names = ref.split(">").map((name) => name.trim());
  const name = names.pop() ?? "";
  const place = names.filter(Boolean).join(" > ");

  return name && fold(place) ? {name, place} : undefined;
};

/**
 * Whether a step's ref names a place before its component, like "Slack" in "Slack > Digest". Only
 * a whole place before ">" counts: a label that merely shares a word with a tab doesn't open it.
 */
const namesPlace = (ref: string, label: string): boolean => {
  const scope = scopeOf(ref);

  return !!scope && scope.place.split(">").some((part) => fold(part) === fold(label));
};
const DEFAULT_TIMEOUT = 5 * 60 * 1000;
const TRACKED_KEYS = ["value", "checked", "open", "pressed"] as const;

type Tracked = {
  component: string;
  keys: Record<string, unknown>;
  label?: string;
};

/** Compares two non-null objects of the same prototype by content. */
const sameContent = (a: object, b: object, seen: WeakMap<object, object>): boolean => {
  if (a instanceof Date) return a.getTime() === (b as Date).getTime();

  if (Array.isArray(a)) {
    const other = b as unknown[];

    return a.length === other.length && a.every((value, index) => same(value, other[index], seen));
  }

  if (a instanceof Set) {
    const other = [...(b as Set<unknown>)];

    return (
      a.size === other.length &&
      [...a].every((value) => other.some((candidate) => same(value, candidate, seen)))
    );
  }

  if (a instanceof Map) {
    const other = b as Map<unknown, unknown>;

    return (
      a.size === other.size &&
      [...a].every(([key, value]) => other.has(key) && same(value, other.get(key), seen))
    );
  }

  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);

  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => Object.hasOwn(right, key) && same(left[key], right[key], seen))
  );
};

/**
 * Whether two state values hold the same content. Arrays, plain objects (in any key order),
 * sets, maps, and dates are compared by what they contain. A pair already being compared
 * further up counts as equal, so cycles end.
 */
const same = (a: unknown, b: unknown, seen = new WeakMap<object, object>()): boolean => {
  if (a === b || (Number.isNaN(a) && Number.isNaN(b))) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  if (seen.get(a) === b) return true;

  seen.set(a, b);

  const result = sameContent(a, b, seen);

  // Only pairs still being compared stay assumed equal; a pair that differs must not match later.
  seen.delete(a);

  return result;
};

const isFilled = (value: unknown): boolean =>
  value !== undefined && value !== null && value !== "" && !(Array.isArray(value) && !value.length);

/** How long a step waits for an app that takes a change a moment later, such as after a fetch. */
const LATE_CHANGE_TIMEOUT = 1000;

/** The state key each action sets, so a step that left it as it was can be caught. */
const SET_ACTIONS: Record<string, string> = {
  clear: "value",
  setChecked: "checked",
  setOpen: "open",
  setPressed: "pressed",
  setValue: "value",
  toggle: "checked",
};

const STEP_KEYS = new Set(["action", "args", "ref"]);

/** Actions that need a value to act on. */
const VALUE_ACTIONS = new Set(["expect", "setChecked", "setOpen", "setPressed", "setValue"]);

/** The most components read behind closed places that the bridge keeps a way back to. */
const MAX_OFF_PAGE = 500;

/** Components whose `press` takes no argument but their own text. */
const BUTTON_KINDS = new Set(["accordion", "button", "disclosure", "link", "toggle-button"]);

/** A number written as text, with or without grouping: "1,000" and "1000" read the same. */
const asNumber = (value: unknown): number | undefined => {
  if (typeof value === "number") return value;
  if (typeof value !== "string" || !/^\s*-?[\d,\s]*\.?\d+\s*$/.test(value)) return undefined;

  return Number.parseFloat(value.replace(/[,\s]/g, ""));
};

/** Whether a read value and an asked one say the same thing, as a person would read them. */
const sameReading = (now: unknown, asked: unknown): boolean => {
  if (now === asked) return true;

  const [a, b] = [asNumber(now), asNumber(asked)];

  if (a !== undefined && b !== undefined) return a === b;

  return fold(String(now ?? "")) === fold(String(asked ?? ""));
};

/** Whether the state a set step left behind is what it asked for. */
const takes = (now: unknown, wanted: unknown[]): boolean => {
  if (wanted.length === 0) return !isFilled(now);

  const asked = wanted.length === 1 ? wanted[0] : wanted;

  if (now !== null && typeof now === "object" && "start" in now && "end" in now) {
    const {end, start} = now as {end: unknown; start: unknown};
    const ends = Array.isArray(asked)
      ? asked
      : asked !== null && typeof asked === "object"
        ? [(asked as {start?: unknown}).start, (asked as {end?: unknown}).end]
        : [asked];

    return sameReading(start, ends[0]) && sameReading(end, ends[1]);
  }

  if (Array.isArray(now)) {
    const list = (Array.isArray(asked) ? asked : [asked]).flat();

    return (
      now.length === list.length && list.every((value) => now.some((v) => sameReading(v, value)))
    );
  }

  return sameReading(now, asked);
};

const describeValue = (value: unknown): string => {
  if (!isFilled(value)) return "empty";

  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
};

/** Says what is wrong with a call's shape before any of its steps run. */
const malformed = (input: unknown): {step: number; message: string} | undefined => {
  const steps = (input as {steps?: unknown} | null | undefined)?.steps;

  if (!Array.isArray(steps) || steps.length === 0) {
    return {
      message:
        'act takes {"steps": [{"ref": "…", "action": "…", "args": […]}]}, with one step or more.',
      step: 0,
    };
  }

  for (const [index, step] of steps.entries()) {
    const at = `Step ${index + 1}`;

    if (step === null || typeof step !== "object" || Array.isArray(step)) {
      return {message: `${at} is not an object like {"ref": "…", "action": "…"}.`, step: index};
    }

    const {action, args, ref} = step as Record<string, unknown>;
    const unknown = Object.keys(step).filter((key) => !STEP_KEYS.has(key));

    if (unknown.length > 0) {
      return {
        message: `${at} has ${unknown.map((key) => `"${key}"`).join(", ")}. A step takes ref, action, and args.`,
        step: index,
      };
    }
    if (typeof ref !== "string" || !ref.trim()) {
      return {
        message: `${at} needs a ref: a component's ref from snapshot, or its label.`,
        step: index,
      };
    }
    if (typeof action !== "string" || !action.trim()) {
      return {message: `${at}, on "${ref}", needs an action, like "press".`, step: index};
    }
    if (args !== undefined && !Array.isArray(args)) {
      return {
        message: `${at}, ${action} on "${ref}", takes args as a list, like ["Europe"].`,
        step: index,
      };
    }
    // Built-in set actions only: a custom component's `setDefault()` may take nothing.
    if (VALUE_ACTIONS.has(action) && !(args as unknown[])?.length) {
      return {
        message: `${at}, ${action} on "${ref}", needs ${
          action === "expect" ? "what to check" : "its value"
        }, as "args": [value].`,
        step: index,
      };
    }
  }

  return undefined;
};

/**
 * Creates the bridge between an agent and the HeroUI components on the page.
 *
 * - `snapshot()` lists components with their labels, state, and available actions.
 * - `act({steps})` calls those actions through the components' own change handlers.
 * - `query({within, text, kind})` finds components and list choices.
 * - `subscribe(listener)` reports changes made by people, the app, and the agent.
 */
export const createAgent = (options: AgentOptions = {}): Agent => {
  const refs = new WeakMap<Element, string>();
  let counter = 0;

  const refOf = (element: Element): string => {
    let ref = refs.get(element);

    if (!ref) {
      ref = `c${++counter}`;
      refs.set(element, ref);
    }

    return ref;
  };

  const getRoot = (): ParentNode | null => {
    if (typeof document === "undefined") return null;

    const root = typeof options.root === "function" ? options.root() : options.root;

    return root ?? document;
  };

  /** Set while a step runs: asks for permission when the item it presses is marked itself. */
  let stepCheck: CheckItem | undefined;
  const checkItem: CheckItem = async (item) => stepCheck?.(item);

  const find = (): Found[] => {
    const root = getRoot();

    return root ? discover(root, {checkItem}) : [];
  };

  /* Describing ------------------------------------------------------------------------------- */
  const nameOf = (found: Found): string | undefined => found.label ?? labelOf(found.el);

  const titleOf = (found: Found): string => {
    const label = nameOf(found);

    return label ? `${label} (${refOf(found.el)})` : `${found.kind} ${refOf(found.el)}`;
  };

  const isSecretFound = (found: Found): boolean => found.secret === true || isSecret(found.el);

  const readState = (found: Found): Record<string, unknown> => {
    const state = {...found.state()};

    if (isSecretFound(found) && isFilled(state["value"])) state["value"] = REDACTED;

    return state;
  };

  const describe = (found: Found, itemLimit = MAX_INLINE_ITEMS): AgentComponent => {
    const element = found.el;
    const label = nameOf(found);
    const disabled = isDisabled(element);
    // `actions` is assigned last so the identifying fields lead in the serialized result.
    const out = {ref: refOf(element), component: found.kind} as AgentComponent;
    const set = (key: string, value: unknown) => {
      if (value !== undefined && value !== "") out[key] = value;
    };

    set("label", label);
    set("group", groupOf(element, label));
    set("row", rowOf(element, label));

    for (const [key, value] of Object.entries(readState(found))) set(key, value);

    if (found.items) {
      const items = found.items();

      if (items.length > 0 && items.length <= itemLimit) out.items = items;
      else if (items.length > 0) out.itemCount = items.length;
    }

    set("description", descriptionOf(element));
    if (element.getAttribute("aria-invalid") === "true") out.invalid = true;
    if (
      element.getAttribute("aria-required") === "true" ||
      (element as HTMLInputElement).required === true
    ) {
      out.required = true;
    }
    if (disabled) out.disabled = true;
    set("confirm", confirmOf(element));
    set("note", found.note);
    out.actions = disabled ? [] : Object.keys(found.actions());

    return out;
  };

  /** Keeps fields first when a page has more components than fit in one answer. */
  const cap = (list: Found[], itemLimit?: number): AgentComponent[] => {
    if (list.length <= MAX_COMPONENTS) return list.map((found) => describe(found, itemLimit));

    const kept = new Set([...list].sort((a, b) => a.rank - b.rank).slice(0, MAX_COMPONENTS));
    const components = list.filter((found) => kept.has(found)).map((found) => describe(found));

    components.push({
      actions: [],
      component: "more",
      more: list.length - MAX_COMPONENTS,
      note: "Use query to find the rest.",
      ref: "more",
    });

    return components;
  };

  /** Puts its section on each component whose kind, label, and row another one shares. */
  const apart = (list: Found[], components: AgentComponent[]): AgentComponent[] => {
    const byRef = new Map(list.map((found) => [refOf(found.el), found]));
    const keyOf = (component: AgentComponent) =>
      `${component.component}|${component.label ?? ""}|${component.row ?? ""}`;
    const counts = new Map<string, number>();

    for (const component of components) {
      counts.set(keyOf(component), (counts.get(keyOf(component)) ?? 0) + 1);
    }

    return components.map((component) => {
      const found = byRef.get(component.ref);

      if (!found || (counts.get(keyOf(component)) ?? 0) < 2) return component;

      const section = sectionsOf(found.el).join(" > ");

      if (!section || section === component.group) return component;

      const {actions, ...rest} = component;

      return {...rest, actions, section};
    });
  };

  const snapshot = (): AgentComponent[] => {
    const list = find();
    const components = apart(list, cap(list));
    const closed = [...new Set(places(list).map((place) => place.label))];

    if (closed.length > 0) {
      components.push({actions: [], closed, component: "closed", note: CLOSED_NOTE, ref: "closed"});
    }

    return components;
  };

  /* Finding a step's target -------------------------------------------------------------------- */
  const isNamed = (found: Found, text: string): boolean => {
    const label = nameOf(found);

    return (
      hasWords(label, text) ||
      hasWords(groupOf(found.el, label), text) ||
      hasWords(rowOf(found.el, label), text)
    );
  };

  /**
   * Whether every word of `place` is in the labelled regions around `found`, like a tab panel and
   * an accordion section, or names a component around it by label or kind, like "dialog".
   */
  const isWithin = (list: Found[], found: Found, place: string): boolean => {
    const words = fold(place).replace(/>/g, " ").split(" ").filter(Boolean);

    if (words.length === 0) return false;

    const around = sectionsOf(found.el).join(" ");

    if (words.every((word) => hasWords(around, word))) return true;

    const kind = words.join("-");

    return list.some(
      (other) =>
        other !== found &&
        other.el.contains(found.el) &&
        (fold(other.kind) === kind ||
          fold(other.kind).endsWith(`-${kind}`) ||
          words.every((word) => hasWords(nameOf(other), word))),
    );
  };

  /** The components `text` names, before several are told apart. */
  const candidates = (list: Found[], text: string): Found[] => {
    const scope = scopeOf(text);

    if (scope) {
      // A label that holds ">" itself comes first.
      const whole = list.filter((found) => fold(nameOf(found) ?? "") === fold(text));

      if (whole.length > 0) return whole;

      return list.filter(
        (found) => isNamed(found, scope.name) && isWithin(list, found, scope.place),
      );
    }

    let matches = list.filter((found) => isNamed(found, text));

    if (matches.length === 0) matches = list.filter((found) => fold(found.kind) === fold(text));

    if (matches.length === 0) {
      // Its place written before a whole label, like "Email digest" for Digest on the Email tab.
      const words = text.split(/\s+/);
      const split = words.slice(1).flatMap((_, at) => {
        const place = words.slice(0, at + 1).join(" ");
        const name = words.slice(at + 1).join(" ");

        return list.filter(
          (found) => fold(nameOf(found) ?? "") === fold(name) && isWithin(list, found, place),
        );
      });

      matches = [...new Set(split)];
    }

    return matches;
  };

  const resolve = (list: Found[], ref: string, action?: string, args?: unknown[]): Found => {
    const text = ref.trim();
    const byRef = list.find((found) => refOf(found.el) === text);

    if (byRef) return byRef;

    let matches = candidates(list, text);

    if (matches.length > 1 && action) {
      const able = matches.filter((found) => Object.hasOwn(found.actions(), action));

      if (able.length === 1) matches = able;
    }

    // A row's text and a button's own text, like "Jane Doe" with press "Remove".
    const [pressText] = args ?? [];

    if (matches.length > 1 && action === "press" && typeof pressText === "string") {
      const named = matches.filter(
        (found) => BUTTON_KINDS.has(found.kind) && hasWords(nameOf(found), pressText),
      );

      if (named.length === 1) matches = named;
    }

    if (matches.length > 1) {
      const exact = matches.filter((found) => fold(nameOf(found) ?? "") === fold(text));

      // An exact label only wins when nothing else on the page could have been meant.
      if (exact.length === 1 && matches.every((found) => found === exact[0] || found.rank > 0)) {
        matches = exact;
      }
    }

    const [match] = matches;

    if (match && matches.length === 1) return match;

    if (matches.length > 1) {
      const section = matches.map((found) => sectionsOf(found.el).at(-1)).find(Boolean);

      throw new AgentError(
        `"${text}" names ${matches.length} components: ${matches
          .slice(0, 8)
          .map((found) => {
            const label = nameOf(found);
            const row =
              rowOf(found.el, label) ?? groupOf(found.el, label) ?? sectionsOf(found.el).at(-1);

            return `${refOf(found.el)} ${found.kind} ${label ?? ""}${row ? ` (${row})` : ""}`.trim();
          })
          .join(", ")}. Use a ref${
          section && !scopeOf(text) ? `, or put its section first, like "${section} > ${text}"` : ""
        }. A page tells them apart with a word in one label the other lacks, like a verb or the row's name.`,
      );
    }

    const root = getRoot();
    const hidden = root
      ? Array.from(
          root.querySelectorAll(
            "[data-agent-hidden] :is(input, textarea, select, button, a, [role], [data-slot])",
          ),
        ).some((node) => hasWords(labelOf(node), scopeOf(text)?.name ?? text))
      : false;

    if (hidden) {
      throw new AgentError(`"${text}" is kept from agents. Ask the person to do this themselves.`);
    }

    throw new NotFoundError(
      `No component "${text}" on the page. Take a snapshot to see what is there.`,
    );
  };

  /* Closed tabs and sections ------------------------------------------------------------------- */
  /** Components read behind a closed place, by ref, with the path a step names them by. */
  const offPage = new Map<string, string>();

  /** The closed places on the page: accordion and disclosure sections, and the tabs not shown. */
  const places = (list: Found[], known?: Set<string>): Place[] =>
    list.flatMap((found): Place[] => {
      const ref = refOf(found.el);

      // A place marked for a person takes a step of its own, which asks them.
      if (known?.has(ref) || isDisabled(found.el) || confirmOf(found.el)) return [];

      const state = found.state();

      if (SECTION_KINDS.has(found.kind)) {
        return state["open"] === false
          ? [{label: nameOf(found) ?? found.kind, ref, safe: true, swaps: false}]
          : [];
      }
      if (found.kind !== "tabs" || !found.items) return [];

      const safe = keepsPanels(found.el);
      const tabs = Array.from(found.el.querySelectorAll('[role="tab"]'));
      // A tab marked for a person takes a step of its own, which asks them, and so does leaving one.
      const marked = new Set(
        tabs
          .filter((tab) => tab.closest("[data-agent-confirm]"))
          .map((tab) => tab.getAttribute("data-key") ?? textOf(tab)),
      );

      if (marked.has(String(state["value"]))) return [];

      return found
        .items()
        .filter(
          (item) => !item.disabled && !marked.has(item.value) && item.value !== state["value"],
        )
        .map((item) => ({label: item.label, ref, safe, swaps: true, value: item.value}));
    });

  /** Asks the app's checks quietly: a refusal means the place stays closed, not that a step failed. */
  const isAllowed = async (action: AgentAction, extra?: AgentAllow, signal?: AbortSignal) => {
    for (const check of [options.allow, extra]) {
      if (check && !(await ask(check, action, signal))) return false;
    }

    return true;
  };

  /**
   * Opens a place once `allow` lets it, and returns how it closes again. The holder is found again
   * each time, since opening another place can render it anew.
   */
  const enter = async (
    place: Place,
    extra?: AgentAllow,
    signal?: AbortSignal,
  ): Promise<(() => Promise<void>) | undefined> => {
    const holder = find().find((found) => refOf(found.el) === place.ref);
    const name = place.swaps ? "setValue" : "setOpen";
    const actions = holder?.actions();
    const run = actions && Object.hasOwn(actions, name) ? actions[name] : undefined;

    if (!holder || !run || confirmOf(holder.el)) return undefined;

    const was = holder.state()["value"];
    const action: AgentAction = {
      action: name,
      args: [place.swaps ? place.value : true],
      component: holder.kind,
      label: nameOf(holder),
      ref: place.ref,
    };

    if (!(await isAllowed(action, extra, signal))) return undefined;

    const isOpen = () =>
      place.swaps ? holder.state()["value"] === place.value : holder.state()["open"] === true;
    const drive = async (args: unknown[], check?: CheckItem) => {
      stepCheck = check;
      try {
        await asAgent(() => run(...args));
        await settle();
      } finally {
        stepCheck = undefined;
      }
    };

    try {
      // An item marked for a person, like a tab that publishes, stays closed while looking.
      await drive(action.args, async (item) => {
        if (item.closest("[data-agent-confirm]")) throw new MarkedPlace();
      });
    } catch (error) {
      if (error instanceof MarkedPlace) return undefined;
      throw error;
    }

    if (!(await waitFor(isOpen, LATE_CHANGE_TIMEOUT))) return undefined;

    return async () => {
      await drive(place.swaps ? [was] : [false]);
      await waitFor(() => !isOpen(), LATE_CHANGE_TIMEOUT);
    };
  };

  const newSurvey = (
    extra?: AgentAllow,
    signal?: AbortSignal,
    noted?: AgentComponent[],
    names?: (label: string) => boolean,
  ): Survey => ({
    extra,
    held: new Map(),
    names,
    noted,
    partial: false,
    signal,
    skipped: new Set(),
    tries: MAX_LOOKS,
  });

  /**
   * Every way through closed places to what `look` finds, opening each place and closing it again,
   * one level of places inside places deep. Sections come first, and tabs only when no section has
   * it: leaving a tab can unmount what a person typed there.
   */
  const behind = async (
    survey: Survey,
    look: () => boolean,
    known?: Set<string>,
    trail: Place[] = [],
  ): Promise<Place[][]> => {
    const ways: Place[][] = [];
    const list = find();
    const before = new Set(list.map((found) => refOf(found.el)));
    const closed = places(list, known);
    // Only a top-level place a way ends in stays open, and only while no other place is entered.
    const top = trail.length === 0 && !known;
    const shut = async () => {
      const close = survey.open;

      survey.open = undefined;
      await close?.();
    };

    for (const swaps of [false, true]) {
      for (const place of closed.filter((candidate) => candidate.swaps === swaps)) {
        if (!place.safe && !survey.names?.(place.label)) {
          survey.skipped.add(place.label);
          continue;
        }
        if (survey.tries-- <= 0 || survey.signal?.aborted) {
          survey.partial = true;
          break;
        }

        if (top) await shut();

        const back = await enter(place, survey.extra, survey.signal);

        if (!back) {
          survey.partial = true;
          continue;
        }

        let keep = false;

        // A look that stops part way, like an `allow` nobody answers, closes the place too.
        try {
          const way = [...trail, place];
          const path = way.map((step) => step.label).join(" > ");
          const brought = find().filter((found) => !before.has(refOf(found.el)));

          // An empty place may still be loading what it holds, like a lazy panel.
          if (brought.length === 0) survey.partial = true;
          survey.held.set(path, [...new Set(brought.flatMap((found) => nameOf(found) ?? []))]);

          for (const found of brought) {
            const label = nameOf(found);
            const sections = sectionsOf(found.el);
            const section = sections.length > 0 ? sections.join(" > ") : path;

            if (label) {
              offPage.set(refOf(found.el), `${section} > ${label}`);
              // The oldest goes first: a page whose tabs render anew makes new refs each time.
              if (offPage.size > MAX_OFF_PAGE) offPage.delete(offPage.keys().next().value!);
            }
            if (!survey.noted) continue;

            const {actions, ...rest} = describe(found);

            survey.noted.push({...rest, offPage: true, section, actions});
          }

          if (look()) {
            ways.push(way);
            keep = top;
          } else if (!known) ways.push(...(await behind(survey, look, before, way)));
        } finally {
          if (keep) survey.open = back;
          else await back();
        }
      }

      if (ways.length > 0) break;
    }

    if (top && ways.length !== 1) await shut();

    return ways;
  };

  /** The labels behind what is closed, for a step that named something the page doesn't have. */
  const outline = (survey: Survey): string => {
    const lines = [...survey.held]
      .filter(([, labels]) => labels.length > 0)
      .slice(0, 12)
      .map(
        ([place, labels]) =>
          `${place}: ${labels.slice(0, 8).join(", ")}${
            labels.length > 8 ? ` and ${labels.length - 8} more` : ""
          }`,
      );

    return lines.length > 0 ? ` Behind what is closed: ${lines.join(". ")}.` : "";
  };

  /** Runs `task` as the agent, so the watcher doesn't report what it opens and closes. */
  const quietly = async <T>(task: () => Promise<T>): Promise<T> => {
    const was = acting;

    acting = true;
    try {
      return await task();
    } finally {
      acting = was;
    }
  };

  /**
   * Finds a step's component on the page, else behind closed places, where the one way to it
   * opens again. A name two places share is refused, not guessed.
   */
  const reveal = async (
    list: Found[],
    step: AgentStep,
    extra?: AgentAllow,
    signal?: AbortSignal,
  ): Promise<{found: Found; opened: boolean}> => {
    const asked = step.ref.trim();
    const ref = list.some((found) => refOf(found.el) === asked)
      ? asked
      : (offPage.get(asked) ?? asked);

    try {
      return {found: resolve(list, ref, step.action, step.args), opened: false};
    } catch (error) {
      if (!(error instanceof NotFoundError)) throw error;
    }

    const scope = scopeOf(ref);
    const name = scope?.name ?? ref;
    const survey = newSurvey(extra, signal, undefined, (label) => namesPlace(ref, label));
    const ways = await quietly(async () => {
      try {
        return await behind(survey, () => candidates(find(), ref).length > 0);
      } catch (error) {
        const close = survey.open;

        survey.open = undefined;
        await close?.();
        throw error;
      }
    });
    const [way, ...others] = ways;
    const pathOf = (places: Place[]) => places.map((place) => place.label).join(" > ");

    if (way && others.length > 0) {
      throw new AgentError(
        `"${name}" is in ${ways.length} closed places: ${ways.map(pathOf).join(", ")}. Put the one you mean first, like "${
          way.at(-1)?.label
        } > ${name}".`,
      );
    }

    if (!way) {
      const [tab] = survey.skipped;
      const tabs = tab
        ? ` It may be on another tab: ${[...survey.skipped].join(", ")}. Name the tab first, like "${tab} > ${name}".`
        : "";

      if (scope) {
        throw new AgentError(
          `No "${scope.name}" in a section or tab named like "${scope.place}".${outline(survey)}${tabs}`,
        );
      }

      throw new NotFoundError(
        `No component "${asked}" on the page.${outline(survey)}${tabs} Take a snapshot to see what is there.`,
      );
    }

    // The look left the one way open when it ended in a top-level place, so it isn't opened twice.
    await quietly(async () => {
      if (survey.open) return;
      for (const place of way) {
        if (!(await enter(place, extra, signal))) {
          throw new AgentError(`${place.label} didn't open, so "${name}" can't be reached.`);
        }
      }
    });

    return {found: resolve(find(), ref, step.action, step.args), opened: true};
  };

  /* Permissions ------------------------------------------------------------------------------ */
  const cancelled = (action: Pick<AgentAction, "action" | "label" | "ref">) =>
    new AgentError(`${action.action} on ${action.label ?? action.ref} was cancelled.`);

  const ask = async (
    allow: AgentAllow,
    action: AgentAction,
    signal?: AbortSignal,
  ): Promise<boolean> => {
    const controller = new AbortController();
    const timeout = options.timeout ?? DEFAULT_TIMEOUT;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let onAbort: (() => void) | undefined;

    if (signal?.aborted) throw cancelled(action);

    try {
      return await Promise.race([
        Promise.resolve(allow(action, {signal: controller.signal})),
        new Promise<boolean>((_, reject) => {
          timer = setTimeout(
            () =>
              reject(
                new AgentError(
                  `Nobody answered within ${Math.round(timeout / 1000)}s, so the step didn't run. Tell the person it is waiting for them.`,
                ),
              ),
            timeout,
          );
        }),
        new Promise<boolean>((_, reject) => {
          onAbort = () => reject(cancelled(action));
          signal?.addEventListener("abort", onAbort, {once: true});
        }),
      ]);
    } catch (error) {
      controller.abort();
      throw error;
    } finally {
      if (timer) clearTimeout(timer);
      if (onAbort) signal?.removeEventListener("abort", onAbort);
    }
  };

  const permit = async (
    action: AgentAction,
    extra?: AgentAllow,
    signal?: AbortSignal,
  ): Promise<void> => {
    const checks = [options.allow, extra].filter((check): check is AgentAllow => Boolean(check));
    const target = action.label ? `"${action.label}"` : `${action.component} ${action.ref}`;

    if (action.confirm && checks.length === 0) {
      throw new AgentError(
        `Needs a person: "${action.confirm}". Ask them to use ${target} themselves.`,
      );
    }

    for (const check of checks) {
      if (await ask(check, action, signal)) continue;

      // Only the app's own `allow` speaks for the person; a per-call one, such as the
      // browser agent's through `registerTools`, is a rule of the app.
      throw new AgentError(
        action.confirm && check === options.allow
          ? `The person said no to "${action.confirm}".`
          : `The app doesn't allow ${action.action} on ${target}.`,
      );
    }
  };

  /* Tracking state for change reports --------------------------------------------------------- */
  const track = (list: Found[] = find()): Map<string, Tracked> => {
    const states = new Map<string, Tracked>();

    for (const found of list) {
      const state = readState(found);
      const keys: Record<string, unknown> = {};

      for (const key of TRACKED_KEYS) if (key in state) keys[key] = state[key];

      states.set(refOf(found.el), {component: found.kind, keys, label: nameOf(found)});
    }

    return states;
  };

  const diff = (
    before: Map<string, Tracked>,
    after: Map<string, Tracked>,
  ): Omit<AgentChange, "source">[] => {
    const changes: Omit<AgentChange, "source">[] = [];

    for (const [ref, next] of after) {
      const previous = before.get(ref);

      if (!previous) continue;

      for (const [key, value] of Object.entries(next.keys)) {
        if (same(previous.keys[key], value)) continue;

        changes.push({
          component: next.component,
          key,
          ...(next.label ? {label: next.label} : {}),
          previous: previous.keys[key],
          ref,
          value,
        });
      }
    }

    return changes;
  };

  const listeners = new Set<(change: AgentChange) => void>();
  let baseline: Map<string, Tracked> | null = null;
  let scheduled: ReturnType<typeof setTimeout> | undefined;
  let stopWatching: (() => void) | undefined;
  let acting = false;

  const emit = (changes: Omit<AgentChange, "source">[], source: AgentChange["source"]) => {
    for (const change of changes) {
      for (const listener of listeners) listener({...change, source});
    }
  };

  /** Reports what changed since the last look, attributed to `source`. */
  const flush = (source: AgentChange["source"]): Omit<AgentChange, "source">[] => {
    if (scheduled) clearTimeout(scheduled);
    scheduled = undefined;

    const next = track();
    const changes = baseline ? diff(baseline, next) : [];

    baseline = next;
    emit(changes, source);

    return changes;
  };

  const schedule = () => {
    // Events the bridge dispatches itself are reported by the step that caused them.
    if (acting || scheduled || listeners.size === 0) return;
    scheduled = setTimeout(() => {
      scheduled = undefined;
      flush("user");
    }, 0);
  };

  const watch = () => {
    const root = getRoot();

    if (!root) return;

    const target =
      "documentElement" in root ? (root as Document).documentElement : (root as Element);

    const events = ["input", "change", "click", "keyup"];

    for (const type of events) target.addEventListener(type, schedule, true);

    const observer =
      typeof MutationObserver === "undefined" ? undefined : new MutationObserver(schedule);

    observer?.observe(target, {
      attributeFilter: ["aria-checked", "aria-expanded", "aria-pressed", "aria-selected", "value"],
      attributes: true,
      childList: true,
      subtree: true,
    });

    stopWatching = () => {
      for (const type of events) target.removeEventListener(type, schedule, true);
      observer?.disconnect();
      if (scheduled) clearTimeout(scheduled);
      scheduled = undefined;
      baseline = null;
      stopWatching = undefined;
    };
  };

  const subscribe = (listener: (change: AgentChange) => void): (() => void) => {
    if (listeners.size === 0) {
      baseline = track();
      watch();
    }
    listeners.add(listener);

    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) stopWatching?.();
    };
  };

  /* Acting ----------------------------------------------------------------------------------- */
  const valuesOf = (list: Found[]): Record<string, unknown> => {
    const values: Record<string, unknown> = {};

    for (const found of list) {
      if (found.rank !== 0 || Object.keys(values).length >= MAX_COMPONENTS) continue;

      const state = readState(found);
      const value = "value" in state ? state["value"] : state["checked"];

      if (value === undefined) continue;

      const label = nameOf(found);

      values[label ? `${refOf(found.el)} ${label}` : refOf(found.el)] = value;
    }

    return values;
  };

  /** Turns labels into values for lists whose value is always one of their items. */
  const resolveArgs = (found: Found, action: string, args: unknown[]): unknown[] => {
    if (!found.closed || !found.items || action !== "setValue") return args;

    const items: AgentItem[] = found.items();
    const toValue = (arg: unknown) => pickItem(items, arg, titleOf(found)).value;
    const multiple = found.state()["multiple"] === true;

    if (!multiple && (args.length > 1 || Array.isArray(args[0]))) {
      throw new AgentError(`${titleOf(found)} takes one item, not a list.`);
    }

    return args.map((arg) => (Array.isArray(arg) ? arg.map(toValue) : toValue(arg)));
  };

  /** Waits until `ref` reports a change since `before`, for apps that update a step later. */
  const awaitChange = async (before: Map<string, Tracked>, ref: string) => {
    let after = track();

    await waitFor(() => {
      after = track();

      return !after.has(ref) || diff(before, after).some((change) => change.ref === ref);
    }, LATE_CHANGE_TIMEOUT);

    return after;
  };

  /**
   * An `expect` step: the component's value, that value's label, or its label or row text is
   * what the step says, or the steps after it don't run. It changes nothing.
   */
  const check = (found: Found, wanted: unknown) => {
    const state = found.state();
    const key = EXPECT_KEYS.find((candidate) => candidate in state);
    const held = key ? (state[key] ?? null) : undefined;

    // Guesses at a private value would read it, one check at a time.
    if (isSecretFound(found) && isFilled(held)) {
      throw new AgentError(`${titleOf(found)} is private, so expect can't check it.`);
    }

    const items = found.items?.() ?? [];
    const labelFor = (value: unknown) =>
      items.find((item) => item.value === String(value))?.label ?? value;
    const shown = Array.isArray(held) ? held.map(labelFor) : labelFor(held);
    const label = nameOf(found);
    const words = typeof wanted === "string" ? wanted : "";
    const onRow =
      fold(words) !== "" &&
      (hasWords(`${label ?? ""} ${rowOf(found.el, label) ?? ""}`, words) ||
        hasWords(state["text"] as string | undefined, words));
    const fits = key !== undefined && (takes(held, [wanted]) || takes(shown, [wanted]));

    if (fits || onRow) return;

    const now = key ? held : (rowOf(found.el, label) ?? state["text"] ?? null);

    throw new AgentError(
      `${titleOf(found)} is ${describeValue(now)}, not ${describeValue(wanted)}.`,
    );
  };

  const runStep = async (
    step: AgentStep,
    index: number,
    extra?: AgentAllow,
    signal?: AbortSignal,
  ): Promise<AgentStepResult> => {
    if (signal?.aborted) throw cancelled(step);

    // Anything a person changed before this step is theirs, not the agent's.
    if (listeners.size > 0) flush("user");

    const list = find();
    const start = listeners.size > 0 && baseline ? baseline : track(list);
    const {found, opened} = await reveal(list, step, extra, signal);
    const ref = refOf(found.el);
    // A tab or section the step opened to reach its component is a change the agent made.
    let revealed: Omit<AgentChange, "source">[] = [];

    if (opened) {
      const now = track();

      revealed = diff(start, now);
      if (listeners.size > 0) {
        baseline = now;
        emit(revealed, "agent");
      }
    }

    if (isAgentHidden(found.el)) {
      throw new AgentError(`${titleOf(found)} is kept from agents. Ask the person.`);
    }
    if (step.action === "expect") {
      check(found, step.args?.[0]);

      return {changes: revealed, ref, step: index};
    }
    if (isDisabled(found.el)) throw new AgentError(`${titleOf(found)} is disabled.`);

    const actions = found.actions();
    // Own keys only: "constructor" or "toString" are not actions.
    const run = Object.hasOwn(actions, step.action) ? actions[step.action] : undefined;

    if (!run) {
      throw new AgentError(
        `${titleOf(found)} takes no ${step.action} now. It takes: ${
          Object.keys(actions).join(", ") || "nothing"
        }.`,
      );
    }

    let args = resolveArgs(found, step.action, step.args ?? []);

    // A button takes its own text, so "press Remove" on a row reaches the row's Remove button.
    // Other text would press the wrong button.
    if (step.action === "press" && BUTTON_KINDS.has(found.kind) && args.length > 0) {
      const [text] = args;

      if (typeof text !== "string" || !hasWords(nameOf(found), text)) {
        throw new AgentError(
          `${titleOf(found)} is a ${found.kind}: press takes no ${describeValue(text)}. Name the button to press in ref.`,
        );
      }
      args = [];
    }
    const action: AgentAction = {
      action: step.action,
      args,
      component: found.kind,
      confirm: confirmOf(found.el),
      label: nameOf(found),
      ref,
    };

    await permit(action, extra, signal);

    // Anything a person changed while `allow` waited is theirs, not the agent's.
    if (listeners.size > 0) flush("user");

    const before = listeners.size > 0 && baseline ? baseline : track(opened ? find() : list);
    const was = readState(found);
    let result: unknown;

    // An item in a menu or list can carry its own mark, often in a popup outside the component.
    const approved = found.el.closest("[data-agent-confirm]");

    stepCheck = async (item) => {
      const mark = item.closest("[data-agent-confirm]");

      if (!mark || mark === approved) return;

      await permit(
        {...action, confirm: confirmOf(item), label: labelOf(item) ?? action.label},
        extra,
        signal,
      );
    };

    acting = true;
    try {
      result = await asAgent(() => run(...args));
      await settle();
    } finally {
      acting = false;
      stepCheck = undefined;
    }

    let after = track();
    const tracked = SET_ACTIONS[step.action];
    const changedHere = () => diff(before, after).some((change) => change.ref === ref);

    // A step on a tracked key, or a custom action that reports `false`, must change something.
    if (
      after.has(ref) &&
      !changedHere() &&
      ((tracked && tracked in was) || (!tracked && result === false))
    ) {
      after = await awaitChange(before, ref);

      if (after.has(ref) && !changedHere()) {
        if (!tracked) throw new AgentError(`${step.action} on ${titleOf(found)} changed nothing.`);

        const now = readState(found)[tracked];

        if (now === REDACTED || takes(now, tracked === "value" ? args : args.slice(0, 1))) {
          result ??= `${titleOf(found)} is already ${describeValue(now)}, so nothing changed.`;
        } else {
          throw new AgentError(
            `${step.action} on ${titleOf(found)} didn't take: it is still ${describeValue(now)}.`,
          );
        }
      }
    }

    const changes = diff(before, after);

    if (listeners.size > 0) {
      baseline = after;
      emit(changes, "agent");
    }

    return {
      changes: [...revealed, ...changes],
      ref,
      step: index,
      ...(result === undefined ? {} : {result}),
    };
  };

  let queue: Promise<unknown> = Promise.resolve();

  /**
   * Runs tasks one at a time. A task whose `signal` aborts while it waits for its turn
   * settles at once with `onCancel`, and never runs.
   */
  const enqueue = <T>(
    task: () => Promise<T>,
    signal?: AbortSignal,
    onCancel?: () => T,
  ): Promise<T> => {
    let started = false;
    const run = () => {
      started = true;

      return signal?.aborted && onCancel ? onCancel() : task();
    };
    const next = queue.then(run, run);

    queue = next.catch(() => undefined);

    if (!signal || !onCancel) return next;

    return new Promise<T>((resolve, reject) => {
      // A running task answers the abort itself, at its next step or while it waits on `allow`.
      const onAbort = () => {
        if (!started) resolve(onCancel());
      };

      if (signal.aborted) onAbort();
      else signal.addEventListener("abort", onAbort, {once: true});

      next.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
    });
  };

  const runSteps = async (
    steps: AgentStep[],
    allow?: AgentAllow,
    signal?: AbortSignal,
  ): Promise<AgentActResult> => {
    const startRefs = new Set(find().map((found) => refOf(found.el)));
    const result: AgentActResult = {ok: true, steps: [], values: {}};

    for (const [index, step] of steps.entries()) {
      try {
        result.steps.push(await runStep(step, index, allow, signal));
      } catch (error) {
        result.ok = false;
        result.error = {
          message: error instanceof Error ? error.message : String(error),
          step: index,
        };
        break;
      }
    }

    const end = find();
    const endRefs = new Set(end.map((found) => refOf(found.el)));
    const appeared = end.filter((found) => !startRefs.has(refOf(found.el)));
    const gone = [...startRefs].filter((ref) => !endRefs.has(ref));

    result.values = valuesOf(end);
    if (appeared.length > 0) result.appeared = cap(appeared.slice(0, 20));
    if (gone.length > 0) result.gone = gone.slice(0, 20);

    return result;
  };

  const act: Agent["act"] = (input, actOptions) => {
    const signal = actOptions?.signal;
    const [first] = Array.isArray(input?.steps) ? input.steps : [];
    const cancelledResult = (): AgentActResult => ({
      error: {
        message: cancelled({action: String(first?.action), ref: String(first?.ref)}).message,
        step: 0,
      },
      ok: false,
      steps: [],
      values: {},
    });

    return enqueue(
      async () => {
        const invalid = malformed(input);

        if (invalid) return {error: invalid, ok: false, steps: [], values: {}};

        return runSteps(input.steps, actOptions?.allow, signal);
      },
      signal,
      cancelledResult,
    );
  };

  /* Querying --------------------------------------------------------------------------------- */
  const filterItems = (
    found: Found,
    text?: string,
    from = 0,
  ): Pick<AgentComponent, "items" | "more"> => {
    const all = found.items?.() ?? [];
    const needle = text ? fold(text) : "";
    const matching = needle
      ? all.filter((item) => fold(item.label).includes(needle) || fold(item.value).includes(needle))
      : all;
    const rest = matching.length - from - MAX_QUERY_ITEMS;

    return {
      items: matching.slice(from, from + MAX_QUERY_ITEMS),
      ...(rest > 0 ? {more: rest} : {}),
    };
  };

  /** Components behind closed places, a few rows of each place when the whole page is listed. */
  const readClosed = async (
    noted: AgentComponent[],
    queryOptions: AgentActOptions | undefined,
    keep: (component: AgentComponent) => boolean,
    sample: boolean,
  ): Promise<AgentComponent[]> => {
    const survey = newSurvey(queryOptions?.allow, queryOptions?.signal, noted);

    await quietly(() => behind(survey, () => false));

    const rows = new Map<string, Set<string>>();
    const kept = noted.filter((component) => {
      if (!keep(component)) return false;
      if (!sample || !component.row) return true;

      const place = component.section ?? "";
      const seen = rows.get(place) ?? new Set<string>();

      rows.set(place, seen);
      if (!seen.has(component.row) && seen.size >= SAMPLED_ROWS) return false;
      seen.add(component.row);

      return true;
    });

    // Tabs whose panels unmount stay closed, and say how a step reaches them.
    if (survey.skipped.size > 0) {
      kept.push({
        actions: [],
        closed: [...survey.skipped],
        component: "closed",
        note: TABS_NOTE,
        ref: "closed",
      });
    }

    return kept;
  };

  const query: Agent["query"] = (input: AgentQuery, queryOptions?: AgentActOptions) =>
    enqueue(
      async () => {
        const {closed, from, kind, text, within} = input ?? {};

        if (!kind && !text && !within && !closed) {
          return {error: "Pass text, within, kind, or closed. snapshot lists what is on the page."};
        }
        if (from !== undefined && (!within || !Number.isInteger(from) || from < 0)) {
          return {
            error:
              'from goes with within and counts the choices to skip, like {"within": "Country", "from": 50}.',
          };
        }

        let list = find();

        if (kind) list = list.filter((found) => fold(found.kind) === fold(kind));

        if (within) {
          let found: Found;

          try {
            const asked = within.trim();

            found = resolve(
              list,
              list.some((candidate) => refOf(candidate.el) === asked)
                ? asked
                : (offPage.get(asked) ?? asked),
            );
          } catch (error) {
            return {error: error instanceof Error ? error.message : String(error)};
          }

          const component = describe(found, 0);

          delete component.itemCount;
          Object.assign(component, filterItems(found, text, from));

          if (component.items?.length === 0 && !text) {
            component.note = found.note ?? "It has no items to list right now.";
          }

          return [component];
        }

        const matches: AgentComponent[] = [];

        for (const found of list) {
          if (!text || isNamed(found, text)) {
            matches.push(describe(found));
            continue;
          }

          if (!found.items) continue;

          const filtered = filterItems(found, text);

          if (filtered.items && filtered.items.length > 0) {
            const component = describe(found, 0);

            delete component.itemCount;
            matches.push(Object.assign(component, filtered));
          }
        }

        const results = apart(list, matches);

        if (closed) {
          try {
            results.push(
              ...(await readClosed(
                [],
                queryOptions,
                (component) =>
                  (!kind || fold(component.component) === fold(kind)) &&
                  (!text ||
                    hasWords(
                      `${component.label ?? ""} | ${component.group ?? ""} | ${component.row ?? ""}`,
                      text,
                    )),
                !text && !kind,
              )),
            );
          } catch (error) {
            return {
              error: `${error instanceof Error ? error.message : String(error)} What is closed wasn't read.`,
            };
          }
        }

        // The tabs a closed query left closed come last, past the cap, so they're never cut.
        const tabs = results.at(-1)?.component === "closed" ? results.pop() : undefined;

        if (results.length > MAX_COMPONENTS) {
          const more = results.length - MAX_COMPONENTS;

          results.length = MAX_COMPONENTS;
          results.push({actions: [], component: "more", more, ref: "more"});
        }
        if (tabs) results.push(tabs);

        return results;
      },
      queryOptions?.signal,
      () => ({error: "The query was cancelled."}),
    );

  return {act, query, snapshot, subscribe};
};
