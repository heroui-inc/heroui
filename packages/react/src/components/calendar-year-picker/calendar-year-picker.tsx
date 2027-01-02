"use client";

import type {DOMRenderProps} from "../../utils/dom";
import type {CalendarYearPickerVariants} from "@heroui/styles";
import type {ComponentPropsWithRef, ReactNode} from "react";
import type {CalendarHeadingProps, CalendarYearPickerProps} from "react-aria/useCalendar";

import {calendarYearPickerVariants} from "@heroui/styles";
import {toCalendar, today} from "@internationalized/date";
import React from "react";
import {useCalendarHeading, useCalendarYearPicker} from "react-aria/useCalendar";
import {Button as ButtonPrimitive} from "react-aria-components/Button";
import {useLocale} from "react-aria-components/I18nProvider";

import {getYearDifference, getYearKey, getYearRange, moveToYearOf} from "../../utils/calendar";
import {composeSlotClassName, useResolvedClassName} from "../../utils/compose";
import {dom} from "../../utils/dom";
import {IconChevronRight} from "../icons";

import {useCalendarOrRangeState} from "./use-calendar-state";
import {useYearPicker} from "./year-picker-context";

/* -------------------------------------------------------------------------------------------------
 * CalendarYearPickerTrigger
 *
 * Replaces Calendar.Heading. Shows "Month Year" with a chevron that rotates
 * when the year picker is open.  Toggles isYearPickerOpen from CalendarBaseContext.
 * -----------------------------------------------------------------------------------------------*/
interface CalendarYearPickerTriggerProps
  extends
    Omit<ComponentPropsWithRef<typeof ButtonPrimitive>, "children">,
    CalendarYearPickerVariants {
  children: React.ReactNode | ((values: CalendarYearPickerTriggerRenderProps) => React.ReactNode);
}

interface CalendarYearPickerTriggerRenderProps {
  isOpen: boolean;
  monthYear: string;
  toggle: () => void;
}

interface CalendarYearPickerTriggerHeadingProps<
  E extends keyof React.JSX.IntrinsicElements = "span",
>
  extends
    DOMRenderProps<E, undefined>,
    CalendarYearPickerVariants,
    Pick<CalendarHeadingProps, "offset" | "format"> {
  children?: ReactNode | ((values: CalendarYearPickerTriggerRenderProps) => ReactNode);
  className?: string;
}

interface CalendarYearPickerTriggerIndicatorProps<
  E extends keyof React.JSX.IntrinsicElements = "span",
>
  extends DOMRenderProps<E, undefined>, CalendarYearPickerVariants {
  children?: ReactNode | ((values: CalendarYearPickerTriggerRenderProps) => ReactNode);
  className?: string;
}

interface CalendarYearPickerTriggerContextValue extends CalendarYearPickerTriggerRenderProps {
  slots: ReturnType<typeof calendarYearPickerVariants>;
}

const CalendarYearPickerTriggerContext =
  React.createContext<CalendarYearPickerTriggerContextValue | null>(null);

function useCalendarYearPickerTriggerContext(): CalendarYearPickerTriggerContextValue {
  const context = React.use(CalendarYearPickerTriggerContext);

  if (!context) {
    throw new Error(
      "CalendarYearPicker trigger components must be used within <CalendarYearPicker.Trigger>.",
    );
  }

  return context;
}

const CalendarYearPickerTrigger = ({
  children,
  className,
  onKeyDown,
  onPress,
  ...props
}: CalendarYearPickerTriggerProps) => {
  const {isYearPickerOpen, setIsYearPickerOpen} = useYearPicker();
  const state = useCalendarOrRangeState();
  const monthYear = useCalendarHeading({}, state);

  const slots = React.useMemo(() => calendarYearPickerVariants(), []);

  const handleToggle = React.useCallback(() => {
    setIsYearPickerOpen(!isYearPickerOpen);
  }, [isYearPickerOpen, setIsYearPickerOpen]);

  const handleKeyDown = (
    e: Parameters<NonNullable<CalendarYearPickerTriggerProps["onKeyDown"]>>[0],
  ) => {
    onKeyDown?.(e);

    if (e.defaultPrevented) {
      return;
    }

    if (e.key === "Escape" && isYearPickerOpen) {
      e.preventDefault();
      setIsYearPickerOpen(false);
    }
  };

  const values: CalendarYearPickerTriggerRenderProps = React.useMemo(
    () => ({
      isOpen: isYearPickerOpen,
      monthYear,
      toggle: handleToggle,
    }),
    [handleToggle, isYearPickerOpen, monthYear],
  );

  const contextValue = React.useMemo(
    () => ({
      ...values,
      slots,
    }),
    [slots, values],
  );

  return (
    <CalendarYearPickerTriggerContext value={contextValue}>
      <ButtonPrimitive
        aria-expanded={isYearPickerOpen}
        aria-label={`${monthYear}, year selector`}
        className={useResolvedClassName(className, slots.trigger())}
        data-open={isYearPickerOpen || undefined}
        data-slot="calendar-year-picker-trigger"
        slot={null}
        onKeyDown={handleKeyDown}
        onPress={(event) => {
          onPress?.(event);
          handleToggle();
        }}
        {...props}
      >
        {typeof children === "function" ? children(values) : children}
      </ButtonPrimitive>
    </CalendarYearPickerTriggerContext>
  );
};

CalendarYearPickerTrigger.displayName = "HeroUI.CalendarYearPicker.Trigger";

/* -------------------------------------------------------------------------------------------------
 * CalendarYearPickerTriggerHeading
 * -----------------------------------------------------------------------------------------------*/
const CalendarYearPickerTriggerHeading = <E extends keyof React.JSX.IntrinsicElements = "span">({
  children,
  className,
  format,
  offset,
  ...props
}: CalendarYearPickerTriggerHeadingProps<E> &
  Omit<React.JSX.IntrinsicElements[E], keyof CalendarYearPickerTriggerHeadingProps<E>>) => {
  const {monthYear, slots, ...values} = useCalendarYearPickerTriggerContext();
  const state = useCalendarOrRangeState();
  const heading = useCalendarHeading({format, offset}, state);

  return (
    <dom.span
      className={composeSlotClassName(slots.triggerHeading, className)}
      data-slot="calendar-year-picker-trigger-heading"
      {...(props as any)}
    >
      {typeof children === "function" ? children({monthYear, ...values}) : children || heading}
    </dom.span>
  );
};

CalendarYearPickerTriggerHeading.displayName = "HeroUI.CalendarYearPicker.TriggerHeading";

/* -------------------------------------------------------------------------------------------------
 * CalendarYearPickerTriggerIndicator
 * -----------------------------------------------------------------------------------------------*/
const CalendarYearPickerTriggerIndicator = <E extends keyof React.JSX.IntrinsicElements = "span">({
  children,
  className,
  ...props
}: CalendarYearPickerTriggerIndicatorProps<E> &
  Omit<React.JSX.IntrinsicElements[E], keyof CalendarYearPickerTriggerIndicatorProps<E>>) => {
  const {monthYear, slots, ...values} = useCalendarYearPickerTriggerContext();

  return (
    <dom.span
      aria-hidden="true"
      className={composeSlotClassName(slots.triggerIndicator, className)}
      data-slot="calendar-year-picker-trigger-indicator"
      {...(props as any)}
    >
      {typeof children === "function"
        ? children({monthYear, ...values})
        : children || <IconChevronRight height="1em" width="1em" />}
    </dom.span>
  );
};

CalendarYearPickerTriggerIndicator.displayName = "HeroUI.CalendarYearPicker.TriggerIndicator";

/* -------------------------------------------------------------------------------------------------
 * CalendarYearPickerGrid
 *
 * Renders a 3-column grid of year buttons. Hidden via CSS opacity when closed,
 * visible when data-open="true".  tabIndex is toggled so only the active view
 * receives keyboard focus.
 * -----------------------------------------------------------------------------------------------*/
interface CalendarYearPickerGridProps<E extends keyof React.JSX.IntrinsicElements = "div">
  extends
    DOMRenderProps<E, undefined>,
    CalendarYearPickerVariants,
    Pick<CalendarYearPickerProps, "format" | "visibleYears"> {
  children?: ReactNode;
  className?: string;
}

interface CalendarYearPickerCellRenderProps {
  year: number;
  formattedYear: string;
  isSelected: boolean;
  isCurrentYear: boolean;
  isOpen: boolean;
  selectYear: () => void;
}

interface CalendarYearPickerGridBodyProps {
  children?: (values: CalendarYearPickerCellRenderProps) => React.ReactNode;
}

interface CalendarYearPickerCellProps
  extends
    Omit<ComponentPropsWithRef<typeof ButtonPrimitive>, "children">,
    CalendarYearPickerVariants {
  year: number;
  children?: React.ReactNode | ((values: CalendarYearPickerCellRenderProps) => React.ReactNode);
}

interface CalendarYearPickerGridContextValue {
  slots: ReturnType<typeof calendarYearPickerVariants>;
  isYearPickerOpen: boolean;
  activeKey: string | null;
  currentKey: string | null;
  focusedKey: string | null;
  years: YearItem[];
  selectYear: (key: string | null) => void;
  setActiveKey: (key: string | null) => void;
}

/** Year numbers repeat across eras (e.g. Heisei 8 and Reiwa 8), so cells are tracked by `key`. */
interface YearItem {
  formattedYear: string;
  key: string;
  year: number;
}

/** Tells a cell which item it renders, because its public `year` prop can be ambiguous. */
const CalendarYearPickerItemContext = React.createContext<YearItem | null>(null);

const CalendarYearPickerGridContext =
  React.createContext<CalendarYearPickerGridContextValue | null>(null);

function useCalendarYearPickerGridContext(): CalendarYearPickerGridContextValue {
  const context = React.use(CalendarYearPickerGridContext);

  if (!context) {
    throw new Error("CalendarYearPicker components must be used within <CalendarYearPicker.Grid>.");
  }

  return context;
}

const CalendarYearPickerGrid = <E extends keyof React.JSX.IntrinsicElements = "div">({
  children,
  className,
  format,
  onKeyDown,
  visibleYears: visibleYearsProp,
  ...props
}: CalendarYearPickerGridProps<E> &
  Omit<React.JSX.IntrinsicElements[E], keyof CalendarYearPickerGridProps<E>>) => {
  const {calendarGridSlot, calendarRef, isYearPickerOpen, setIsYearPickerOpen} = useYearPicker();
  const state = useCalendarOrRangeState();
  const {direction} = useLocale();
  const gridRef = React.useRef<HTMLDivElement>(null);

  const slots = React.useMemo(() => calendarYearPickerVariants(), []);

  const visibleYears = React.useMemo(() => {
    if (visibleYearsProp != null) {
      return visibleYearsProp;
    }

    if (!state.minValue || !state.maxValue) {
      return 20;
    }

    return getYearRange(state.minValue, state.maxValue).length;
  }, [state.maxValue, state.minValue, visibleYearsProp]);

  const {"aria-label": yearGridAriaLabel, items} = useCalendarYearPicker(
    {format, visibleYears},
    state,
  );

  // useCalendarYearPicker returns a new `items` array every render — derive a stable
  // key so effects don't re-run and steal focus back to the selected year.
  const itemsKey = items.map((item) => getYearKey(item.date)).join("|");

  // `item.formatted` depends on locale, time zone and the `format` prop, none of which
  // `itemsKey` encodes — so anything serving `formatted` needs its own key, or it keeps
  // rendering year labels in the previous format. Kept separate from `itemsKey` so a
  // locale change cannot perturb the focus effects below.
  const labelsKey = items.map((item) => item.formatted).join("|");

  // Keyed on `itemsKey` rather than `items` because `items` is a fresh array every
  // render; `itemsKey` captures the same content with a stable identity. Without this
  // the effects below re-run on every render and steal focus back to the selected year.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const yearKeys = React.useMemo(() => items.map((item) => getYearKey(item.date)), [itemsKey]);
  const years = React.useMemo<YearItem[]>(
    () =>
      items.map((item) => ({
        formattedYear: item.formatted,
        key: getYearKey(item.date),
        year: item.date.year,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [itemsKey, labelsKey],
  );
  // The hook's own `value` compares eras, so it misses the focused year when an era changes
  // partway through it (e.g. 2019 is both Heisei 31 and Reiwa 1).
  const focusedItem = items.find((item) => getYearDifference(state.focusedDate, item.date) === 0);
  const focusedKey = focusedItem ? getYearKey(focusedItem.date) : null;

  const [activeKey, setActiveKey] = React.useState(focusedKey);

  if (isYearPickerOpen && yearKeys.length > 0 && !yearKeys.includes(activeKey!)) {
    setActiveKey(yearKeys[0]!);
  }
  const wasYearPickerOpenRef = React.useRef(false);

  // Position the year grid to overlay the day grid
  React.useEffect(() => {
    const yearGrid = gridRef.current;

    if (!yearGrid) return;

    const calendar = calendarRef.current;
    const calendarGrid = calendar?.querySelector(
      `[data-slot='${calendarGridSlot}']`,
    ) as HTMLElement | null;

    if (calendarGrid) {
      yearGrid.style.top = `${calendarGrid.offsetTop}px`;
      yearGrid.style.height = `${calendarGrid.offsetHeight}px`;
    }
  }, [calendarGridSlot, calendarRef, state.focusedDate]);

  const focusYearCell = React.useCallback((key: string) => {
    const yearGrid = gridRef.current;

    if (!yearGrid) return;

    const yearCell = yearGrid.querySelector<HTMLElement>(`[data-key='${key}']`);

    if (yearCell) {
      yearCell.focus();
    }
  }, []);

  // Anchor keyboard focus to the selected year only when the picker opens — not on
  // every render while open (items from useCalendarYearPicker is unstable).
  React.useEffect(() => {
    const justOpened = isYearPickerOpen && !wasYearPickerOpenRef.current;

    wasYearPickerOpenRef.current = isYearPickerOpen;

    const [firstKey] = yearKeys;

    if (!justOpened || firstKey == null) return;

    const nextActiveKey = focusedKey ?? firstKey;

    const rafId = requestAnimationFrame(() => {
      setActiveKey(nextActiveKey);
      focusYearCell(nextActiveKey);
    });

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [focusYearCell, focusedKey, isYearPickerOpen, yearKeys]);

  const previousOpenRef = React.useRef(isYearPickerOpen);

  // Hand focus back to the trigger once the picker has actually closed. A controlled
  // picker that stays open keeps focus on the grid.
  React.useLayoutEffect(() => {
    const justClosed = !isYearPickerOpen && previousOpenRef.current;

    previousOpenRef.current = isYearPickerOpen;

    if (!justClosed || !gridRef.current?.contains(document.activeElement)) return;

    calendarRef.current
      ?.querySelector<HTMLElement>("[data-slot='calendar-year-picker-trigger']")
      ?.focus();
  }, [calendarRef, isYearPickerOpen]);

  const handleYearSelect = React.useCallback(
    (key: string | null) => {
      const item = items.find(({date}) => getYearKey(date) === key);

      if (item == null) {
        return;
      }

      setIsYearPickerOpen(false);
      // Don't use the hook's `onChange`: it focuses `item.date`, which is the month and day of
      // minValue/maxValue when the visible years are anchored to that bound.
      state.setFocusedDate(
        moveToYearOf(state.focusedDate, item.date, state.minValue, state.maxValue),
      );
    },
    [items, setIsYearPickerOpen, state],
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    (onKeyDown as React.KeyboardEventHandler<HTMLDivElement>)?.(e);

    if (e.defaultPrevented) {
      return;
    }

    if (e.key === "Escape" && isYearPickerOpen) {
      e.preventDefault();
      setIsYearPickerOpen(false);

      return;
    }

    if (!isYearPickerOpen || yearKeys.length === 0) {
      return;
    }

    const currentIndex = yearKeys.indexOf(activeKey!);

    if (currentIndex === -1) {
      return;
    }

    let nextIndex = currentIndex;

    // The grid lays years out from right to left in RTL, so the horizontal arrows swap.
    const isRTL = direction === "rtl";

    switch (e.key) {
      case isRTL ? "ArrowLeft" : "ArrowRight":
        nextIndex = Math.min(currentIndex + 1, yearKeys.length - 1);
        break;
      case isRTL ? "ArrowRight" : "ArrowLeft":
        nextIndex = Math.max(currentIndex - 1, 0);
        break;
      case "ArrowDown":
        nextIndex = Math.min(currentIndex + 3, yearKeys.length - 1);
        break;
      case "ArrowUp":
        nextIndex = Math.max(currentIndex - 3, 0);
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = yearKeys.length - 1;
        break;
      default:
        return;
    }

    if (nextIndex !== currentIndex) {
      const nextKey = yearKeys[nextIndex];

      if (nextKey == null) return;

      e.preventDefault();
      setActiveKey(nextKey);
      focusYearCell(nextKey);
    }
  };

  // Hoisted out of the cells so a grid resolves today once instead of once per year, and
  // read per render rather than memoized on [] so it stays correct across the new year. It's
  // a string, so the context memo below still compares it by value.
  const currentDate = toCalendar(today(state.timeZone), state.focusedDate.calendar);
  const currentItem = items.find((item) => getYearDifference(currentDate, item.date) === 0);
  const currentKey = currentItem ? getYearKey(currentItem.date) : null;

  const contextValue = React.useMemo(
    () => ({
      activeKey,
      currentKey,
      focusedKey,
      isYearPickerOpen,
      selectYear: handleYearSelect,
      setActiveKey,
      slots,
      years,
    }),
    [activeKey, currentKey, focusedKey, handleYearSelect, isYearPickerOpen, slots, years],
  );

  return (
    <CalendarYearPickerGridContext value={contextValue}>
      <dom.div
        ref={gridRef}
        aria-hidden={!isYearPickerOpen}
        aria-label={yearGridAriaLabel}
        className={composeSlotClassName(slots.yearGrid, className)}
        data-open={isYearPickerOpen || undefined}
        data-slot="calendar-year-picker-grid"
        role="listbox"
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        {...(props as any)}
      >
        {children}
      </dom.div>
    </CalendarYearPickerGridContext>
  );
};

CalendarYearPickerGrid.displayName = "HeroUI.CalendarYearPicker.Grid";

/* -------------------------------------------------------------------------------------------------
 * CalendarYearPickerGridBody
 * -----------------------------------------------------------------------------------------------*/
const CalendarYearPickerGridBody = ({children}: CalendarYearPickerGridBodyProps) => {
  const {currentKey, focusedKey, isYearPickerOpen, selectYear, years} =
    useCalendarYearPickerGridContext();

  return (
    <>
      {years.map((item) => {
        const {formattedYear, key, year} = item;
        const values: CalendarYearPickerCellRenderProps = {
          formattedYear,
          isCurrentYear: key === currentKey,
          isOpen: isYearPickerOpen,
          isSelected: key === focusedKey,
          selectYear: () => selectYear(key),
          year,
        };

        return (
          <CalendarYearPickerItemContext key={key} value={item}>
            {typeof children === "function" ? (
              children(values)
            ) : (
              <CalendarYearPickerCell year={year} />
            )}
          </CalendarYearPickerItemContext>
        );
      })}
    </>
  );
};

CalendarYearPickerGridBody.displayName = "HeroUI.CalendarYearPicker.GridBody";

/* -------------------------------------------------------------------------------------------------
 * CalendarYearPickerCell
 * -----------------------------------------------------------------------------------------------*/
const CalendarYearPickerCell = ({
  children,
  className,
  excludeFromTabOrder,
  onFocus,
  onPress,
  year,
  ...props
}: CalendarYearPickerCellProps) => {
  const {
    activeKey,
    currentKey,
    focusedKey,
    isYearPickerOpen,
    selectYear,
    setActiveKey,
    slots,
    years,
  } = useCalendarYearPickerGridContext();
  const itemContext = React.use(CalendarYearPickerItemContext);
  // A cell rendered outside the grid body, or for another year than its item, only has the year
  // number to go by. Where that repeats, it means the latest era.
  const item =
    itemContext?.year === year ? itemContext : years.findLast((other) => other.year === year);
  const key = item?.key ?? null;
  const isSelected = key != null && key === focusedKey;
  const isActive = key != null && key === activeKey;
  const formattedYear = item?.formattedYear ?? String(year);
  const values: CalendarYearPickerCellRenderProps = {
    formattedYear,
    isCurrentYear: key != null && key === currentKey,
    isOpen: isYearPickerOpen,
    isSelected,
    selectYear: () => selectYear(key),
    year,
  };

  return (
    <ButtonPrimitive
      aria-label={formattedYear}
      aria-selected={isSelected}
      className={useResolvedClassName(className, slots.yearCell())}
      data-key={key ?? undefined}
      data-selected={isSelected || undefined}
      data-slot="calendar-year-picker-year-cell"
      data-year={year}
      excludeFromTabOrder={excludeFromTabOrder ?? !(isYearPickerOpen && isActive)}
      slot={null}
      onFocus={(event) => {
        onFocus?.(event);
        setActiveKey(key);
      }}
      onPress={(event) => {
        onPress?.(event);
        selectYear(key);
      }}
      {...props}
    >
      {typeof children === "function" ? children(values) : children || formattedYear}
    </ButtonPrimitive>
  );
};

CalendarYearPickerCell.displayName = "HeroUI.CalendarYearPicker.Cell";

/* -------------------------------------------------------------------------------------------------
 * Exports
 * -----------------------------------------------------------------------------------------------*/
export {
  CalendarYearPickerTrigger,
  CalendarYearPickerTriggerHeading,
  CalendarYearPickerTriggerIndicator,
  CalendarYearPickerGrid,
  CalendarYearPickerGridBody,
  CalendarYearPickerCell,
};
export type {
  CalendarYearPickerTriggerProps,
  CalendarYearPickerTriggerHeadingProps,
  CalendarYearPickerTriggerIndicatorProps,
  CalendarYearPickerTriggerRenderProps,
  CalendarYearPickerGridProps,
  CalendarYearPickerGridBodyProps,
  CalendarYearPickerCellProps,
  CalendarYearPickerCellRenderProps,
};
