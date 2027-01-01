import type {DateValue} from "@internationalized/date";
import type {ComponentProps, ReactNode} from "react";

import {act, render, screen, setupUser, waitFor} from "@heroui/testing/helpers";
import {CalendarDate, HebrewCalendar, JapaneseCalendar, toCalendar} from "@internationalized/date";

import {Calendar} from "@/components/calendar";
import {I18nProvider} from "@/components/rac";

const MIN_VALUE = new CalendarDate(2020, 1, 1);
const MAX_VALUE = new CalendarDate(2030, 12, 31);

const renderCalendar = (
  props: Partial<ComponentProps<typeof Calendar>> = {},
  options?: Parameters<typeof render>[1],
) =>
  render(
    <Calendar
      aria-label="Event date"
      defaultValue={new CalendarDate(2026, 8, 15)}
      maxValue={MAX_VALUE}
      minValue={MIN_VALUE}
      {...props}
    >
      <Calendar.Header>
        <Calendar.YearPickerTrigger>
          <Calendar.YearPickerTriggerHeading />
          <Calendar.YearPickerTriggerIndicator />
        </Calendar.YearPickerTrigger>
        <Calendar.NavButton slot="previous" />
        <Calendar.NavButton slot="next" />
      </Calendar.Header>
      <Calendar.Grid>
        <Calendar.GridHeader>
          {(day) => <Calendar.HeaderCell>{day}</Calendar.HeaderCell>}
        </Calendar.GridHeader>
        <Calendar.GridBody>{(date) => <Calendar.Cell date={date} />}</Calendar.GridBody>
      </Calendar.Grid>
      <Calendar.YearPickerGrid>
        <Calendar.YearPickerGridBody>
          {({year}) => <Calendar.YearPickerCell year={year} />}
        </Calendar.YearPickerGridBody>
      </Calendar.YearPickerGrid>
    </Calendar>,
    options,
  );

const inLocale = (locale: string) => ({
  wrapper: ({children}: {children: ReactNode}) => (
    <I18nProvider locale={locale}>{children}</I18nProvider>
  ),
});

const getDayCell = (label: string) =>
  screen.getByRole("button", {name: (accessibleName) => accessibleName.includes(label)});

describe("Calendar", () => {
  let user: ReturnType<typeof setupUser>;

  beforeAll(() => {
    user = setupUser();
  });

  it("renders a grid with an accessible name", () => {
    renderCalendar();

    expect(screen.getByRole("grid", {name: /Event date/})).toBeInTheDocument();
  });

  it("exposes data-slots and BEM block", () => {
    renderCalendar();

    expect(document.querySelector('[data-slot="calendar"]')?.className).toEqual(
      expect.stringContaining("calendar"),
    );
    expect(document.querySelector('[data-slot="calendar-header"]')).not.toBeNull();
    expect(document.querySelector('[data-slot="calendar-grid"]')).not.toBeNull();
    expect(document.querySelector('[data-slot="calendar-grid-header"]')).not.toBeNull();
    expect(document.querySelector('[data-slot="calendar-grid-body"]')).not.toBeNull();
    expect(document.querySelectorAll('[data-slot="calendar-cell"]').length).toBeGreaterThan(0);
  });

  describe("day selection", () => {
    it("exposes aria-selected and data-selected on the selected day", () => {
      renderCalendar();

      const selected = getDayCell("August 15, 2026");

      expect(selected.closest('[role="gridcell"]')).toHaveAttribute("aria-selected", "true");
      expect(selected).toHaveAttribute("data-selected", "true");
    });

    it("calls onChange when selecting a new day", async () => {
      const onChange = vi.fn();

      renderCalendar({onChange});

      await user.click(getDayCell("August 20, 2026"));

      expect(onChange).toHaveBeenCalledTimes(1);
      const value = onChange.mock.calls[0]?.[0] as DateValue;

      expect(value.toString()).toBe("2026-08-20");
    });

    it("supports controlled value", () => {
      const onChange = vi.fn();

      const {rerender} = render(
        <Calendar
          aria-label="Event date"
          maxValue={MAX_VALUE}
          minValue={MIN_VALUE}
          value={new CalendarDate(2026, 8, 15)}
          onChange={onChange}
        >
          <Calendar.Header>
            <Calendar.Heading />
            <Calendar.NavButton slot="previous" />
            <Calendar.NavButton slot="next" />
          </Calendar.Header>
          <Calendar.Grid>
            <Calendar.GridHeader>
              {(day) => <Calendar.HeaderCell>{day}</Calendar.HeaderCell>}
            </Calendar.GridHeader>
            <Calendar.GridBody>{(date) => <Calendar.Cell date={date} />}</Calendar.GridBody>
          </Calendar.Grid>
        </Calendar>,
      );

      expect(getDayCell("August 15, 2026")).toHaveAttribute("data-selected", "true");

      rerender(
        <Calendar
          aria-label="Event date"
          maxValue={MAX_VALUE}
          minValue={MIN_VALUE}
          value={new CalendarDate(2026, 8, 20)}
          onChange={onChange}
        >
          <Calendar.Header>
            <Calendar.Heading />
            <Calendar.NavButton slot="previous" />
            <Calendar.NavButton slot="next" />
          </Calendar.Header>
          <Calendar.Grid>
            <Calendar.GridHeader>
              {(day) => <Calendar.HeaderCell>{day}</Calendar.HeaderCell>}
            </Calendar.GridHeader>
            <Calendar.GridBody>{(date) => <Calendar.Cell date={date} />}</Calendar.GridBody>
          </Calendar.Grid>
        </Calendar>,
      );

      expect(getDayCell("August 20, 2026")).toHaveAttribute("data-selected", "true");
    });

    it("supports ArrowRight to move focus to the next day", async () => {
      renderCalendar();

      const currentCell = getDayCell("August 15, 2026");

      await act(async () => {
        currentCell.focus();
      });
      expect(currentCell).toHaveFocus();

      await user.keyboard("{ArrowRight}");

      expect(getDayCell("August 16, 2026")).toHaveFocus();
    });

    it("supports isDisabled to block day selection", async () => {
      const onChange = vi.fn();

      renderCalendar({isDisabled: true, onChange});

      expect(document.querySelector('[data-slot="calendar"]')).toHaveAttribute(
        "data-disabled",
        "true",
      );

      await user.click(getDayCell("August 20, 2026"));
      expect(onChange).not.toHaveBeenCalled();
    });
  });

  describe("day view", () => {
    it("renders a weekday header and day cells when visibleDuration is set in days", () => {
      renderCalendar({visibleDuration: {days: 7}});

      expect(document.querySelector('[data-slot="calendar"]')?.className).toEqual(
        expect.stringContaining("calendar--day-view"),
      );
      expect(document.querySelectorAll('[data-slot="calendar-grid-header"] th')).toHaveLength(7);

      // The visible range is centered on the selected day, so its edges prove the
      // range reached the day view grid through the calendar context.
      expect(getDayCell("August 12, 2026")).toBeInTheDocument();
      expect(getDayCell("August 15, 2026")).toBeInTheDocument();
      expect(getDayCell("August 18, 2026")).toBeInTheDocument();
    });
  });

  describe("navigation", () => {
    it("supports next and previous month via NavButton", async () => {
      renderCalendar();

      expect(screen.getByRole("grid", {name: /August 2026/})).toBeInTheDocument();

      const nextButton = document.querySelector(
        '[data-slot="calendar-nav-button"][slot="next"]',
      ) as HTMLElement;
      const previousButton = document.querySelector(
        '[data-slot="calendar-nav-button"][slot="previous"]',
      ) as HTMLElement;

      await user.click(nextButton);
      expect(screen.getByRole("grid", {name: /September 2026/})).toBeInTheDocument();

      await user.click(previousButton);
      expect(screen.getByRole("grid", {name: /August 2026/})).toBeInTheDocument();
    });
  });

  describe("year picker", () => {
    it("supports opening the year picker from the trigger", async () => {
      renderCalendar();

      const trigger = screen.getByRole("button", {name: /year selector/});

      expect(trigger).toHaveAttribute("aria-expanded", "false");
      expect(document.querySelector('[data-slot="calendar-year-picker-grid"]')).toHaveAttribute(
        "aria-hidden",
        "true",
      );

      await user.click(trigger);

      expect(trigger).toHaveAttribute("aria-expanded", "true");
      expect(document.querySelector('[data-slot="calendar-year-picker-grid"]')).not.toHaveAttribute(
        "aria-hidden",
        "true",
      );
    });

    it("supports selecting a year and closing the picker", async () => {
      renderCalendar();

      await user.click(screen.getByRole("button", {name: /year selector/}));
      await user.click(screen.getByRole("button", {name: "2028"}));

      expect(screen.getByRole("grid", {name: /2028/})).toBeInTheDocument();
      expect(screen.getByRole("button", {name: /year selector/})).toHaveAttribute(
        "aria-expanded",
        "false",
      );
      expect(document.querySelector('[data-slot="calendar-year-picker-grid"]')).toHaveAttribute(
        "aria-hidden",
        "true",
      );
    });

    it("exposes data-selected on the focused year", async () => {
      renderCalendar();

      await user.click(screen.getByRole("button", {name: /year selector/}));

      expect(screen.getByRole("button", {name: "2026"})).toHaveAttribute("data-selected", "true");
    });

    it.each([
      {direction: "LTR", locale: "en-US", next: "{ArrowRight}", previous: "{ArrowLeft}"},
      {direction: "RTL", locale: "he-IL", next: "{ArrowLeft}", previous: "{ArrowRight}"},
    ])(
      "supports arrow keys that follow the visual order of the years in $direction",
      async ({locale, next, previous}) => {
        renderCalendar({}, inLocale(locale));

        const getYear = (year: number) => screen.getByRole("button", {name: String(year)});

        await user.click(screen.getByRole("button", {name: /year selector/}));
        await waitFor(() => expect(getYear(2026)).toHaveFocus());

        await user.keyboard(next);
        expect(getYear(2027)).toHaveFocus();

        await user.keyboard(previous);
        expect(getYear(2026)).toHaveFocus();

        await user.keyboard("{ArrowDown}");
        expect(getYear(2029)).toHaveFocus();
      },
    );

    it("supports Escape dismiss for the year picker", async () => {
      renderCalendar();

      const trigger = screen.getByRole("button", {name: /year selector/});

      await user.click(trigger);
      expect(trigger).toHaveAttribute("aria-expanded", "true");

      await user.keyboard("{Escape}");
      expect(trigger).toHaveAttribute("aria-expanded", "false");
      expect(document.querySelector('[data-slot="calendar-year-picker-grid"]')).toHaveAttribute(
        "aria-hidden",
        "true",
      );
    });

    describe("keeping the visible month", () => {
      const selectYear = async (year: number) => {
        await user.click(screen.getByRole("button", {name: /year selector/}));
        await user.click(
          document.querySelector(
            `[data-slot="calendar-year-picker-year-cell"][data-year="${year}"]`,
          ) as HTMLElement,
        );
      };

      it.each([
        {expected: "2026-09-15", from: new CalendarDate(2025, 9, 15), year: 2026},
        {expected: "1986-09-15", from: new CalendarDate(1985, 9, 15), year: 1986},
        {expected: "2023-02-28", from: new CalendarDate(2024, 2, 29), year: 2023},
        {expected: "1900-09-15", from: new CalendarDate(2025, 9, 15), year: 1900},
        {expected: "2099-09-15", from: new CalendarDate(2025, 9, 15), year: 2099},
      ])("supports the default bounds (to $expected)", async ({expected, from, year}) => {
        const onFocusChange = vi.fn();

        renderCalendar({
          defaultValue: from,
          maxValue: undefined,
          minValue: undefined,
          onFocusChange,
        });

        expect(
          document.querySelectorAll('[data-slot="calendar-year-picker-year-cell"]'),
        ).toHaveLength(200);

        await selectYear(year);

        expect(onFocusChange.mock.lastCall?.[0].toString()).toBe(expected);
      });

      it("renders the same month in the chosen year", async () => {
        renderCalendar({
          defaultValue: new CalendarDate(2025, 9, 15),
          maxValue: undefined,
          minValue: undefined,
        });

        await selectYear(2026);

        expect(screen.getByRole("grid", {name: /September 2026/})).toBeInTheDocument();
      });

      it.each([
        {expected: "2020-03-10", year: 2020},
        {expected: "2024-02-15", year: 2024},
        {expected: "2030-01-20", year: 2030},
      ])("supports clamping $year to minValue and maxValue", async ({expected, year}) => {
        const onFocusChange = vi.fn();

        renderCalendar({
          defaultValue: new CalendarDate(2026, 2, 15),
          maxValue: new CalendarDate(2030, 1, 20),
          minValue: new CalendarDate(2020, 3, 10),
          onFocusChange,
        });

        await selectYear(year);

        expect(onFocusChange.mock.lastCall?.[0].toString()).toBe(expected);
      });

      // Nisan is month 7 in a common year and month 8 in a leap year.
      it.each([
        {from: 5786, fromMonth: 7, toMonth: 8, year: 5787},
        {from: 5787, fromMonth: 8, toMonth: 7, year: 5788},
      ])(
        "supports Hebrew years with a different month count ($from to $year)",
        async ({from, fromMonth, toMonth, year}) => {
          const onFocusChange = vi.fn();

          renderCalendar(
            {
              defaultValue: new CalendarDate(new HebrewCalendar(), from, fromMonth, 10),
              maxValue: undefined,
              minValue: undefined,
              onFocusChange,
            },
            inLocale("en-US-u-ca-hebrew"),
          );

          await selectYear(year);

          expect(onFocusChange.mock.lastCall?.[0]).toMatchObject({day: 10, month: toMonth, year});
          expect(screen.getByRole("grid", {name: /Nisan/})).toBeInTheDocument();
        },
      );

      it("supports Gregorian bounds with a non-Gregorian calendar", async () => {
        const onFocusChange = vi.fn();

        renderCalendar(
          {
            defaultValue: new CalendarDate(2027, 9, 15),
            onFocusChange,
          },
          inLocale("en-US-u-ca-buddhist"),
        );

        // React Aria anchors the cells to maxValue, so they carry its Gregorian years.
        await selectYear(2028);

        expect(onFocusChange.mock.lastCall?.[0]).toMatchObject({day: 15, month: 9, year: 2571});
      });

      it("supports clamping to a Gregorian bound without leaving the displayed calendar", async () => {
        renderCalendar(
          {defaultValue: new CalendarDate(2027, 9, 15), maxValue: new CalendarDate(2030, 6, 30)},
          inLocale("en-US-u-ca-buddhist"),
        );

        await selectYear(2030);

        expect(screen.getByRole("grid", {name: /June 2573/})).toBeInTheDocument();
      });

      // Heisei 20 is 2008. The 2019 cell is Heisei 31 or Reiwa 1 depending on the bound it is
      // anchored to, and either one stands for the whole year.
      it.each([
        {era: "reiwa", expected: "2020-09-15", selectedYear: 2, year: 2},
        {era: "heisei", expected: "2009-09-15", selectedYear: 21, year: 21},
        {era: "reiwa", expected: "2019-09-15", selectedYear: 1, year: 31},
      ])(
        "supports Japanese eras (year $year to $expected)",
        async ({era, expected, selectedYear, year}) => {
          const onFocusChange = vi.fn();
          const japanese = new JapaneseCalendar();

          renderCalendar(
            {
              defaultValue: new CalendarDate(2008, 9, 15),
              maxValue: toCalendar(new CalendarDate(2024, 12, 31), japanese),
              minValue: toCalendar(new CalendarDate(2008, 1, 1), japanese),
              onFocusChange,
            },
            inLocale("en-US-u-ca-japanese"),
          );

          await selectYear(year);

          expect(onFocusChange.mock.lastCall?.[0].era).toBe(era);
          expect(onFocusChange.mock.lastCall?.[0].toString()).toBe(expected);

          const selected = document.querySelectorAll(
            '[data-slot="calendar-year-picker-year-cell"][data-selected="true"]',
          );

          expect(selected).toHaveLength(1);
          expect(selected[0]).toHaveAttribute("data-year", String(selectedYear));
        },
      );
    });
  });

  it("supports focus-visible via keyboard", async () => {
    renderCalendar();

    await user.tab();
    expect(document.querySelector("[data-focus-visible='true']")).not.toBeNull();
  });
});
