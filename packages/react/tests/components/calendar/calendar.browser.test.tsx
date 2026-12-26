import {render} from "@heroui/testing/browser";
import {CalendarDate} from "@internationalized/date";
import {page, userEvent} from "vitest/browser";

import {Calendar} from "@/components/calendar";
import {CalendarYearPicker} from "@/components/calendar-year-picker";
import {I18nProvider} from "@/components/rac";

// Column sizing and label truncation live in CSS; Vite Tailwind compiles `@/styles.css`.
import "@/styles.css";

const renderCalendar = (locale: string) =>
  render(
    <I18nProvider locale={locale}>
      <Calendar aria-label="Event date" defaultValue={new CalendarDate(2026, 10, 1)}>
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
      </Calendar>
    </I18nProvider>,
  );

const getHeaderCells = () =>
  Array.from(document.querySelectorAll<HTMLElement>('[data-slot="calendar-header-cell"]'));

const getGrid = () => document.querySelector<HTMLElement>('[data-slot="calendar-grid"]')!;

// Sub-pixel rounding between tracks is expected; anything beyond that is a real overflow.
const TOLERANCE = 1;

describe("Calendar (browser)", () => {
  describe("weekday header layout", () => {
    it("renders Portuguese (pt-PT) weekday labels in seven equal columns inside the grid", async () => {
      await renderCalendar("pt-PT");

      await expect.element(page.getByRole("grid", {name: "Event date"})).toBeInTheDocument();

      const grid = getGrid().getBoundingClientRect();
      const cells = getHeaderCells();

      expect(cells).toHaveLength(7);

      const rects = cells.map((cell) => cell.getBoundingClientRect());
      const columnWidth = grid.width / 7;

      for (const [index, rect] of rects.entries()) {
        expect(rect.left).toBeGreaterThanOrEqual(grid.left - TOLERANCE);
        expect(rect.right).toBeLessThanOrEqual(grid.right + TOLERANCE);
        expect(Math.abs(rect.width - columnWidth)).toBeLessThanOrEqual(TOLERANCE);

        const next = rects[index + 1];

        if (next) {
          expect(rect.right).toBeLessThanOrEqual(next.left + TOLERANCE);
        }
      }
    });

    it("truncates pt-PT labels that are wider than their column instead of overflowing", async () => {
      await renderCalendar("pt-PT");

      await expect.element(page.getByRole("grid", {name: "Event date"})).toBeInTheDocument();

      const cells = getHeaderCells();

      // pt-PT "short" weekdays are "domingo", "segunda", … — wider than a 36px column.
      expect(cells.map((cell) => cell.textContent)).toEqual([
        "domingo",
        "segunda",
        "terça",
        "quarta",
        "quinta",
        "sexta",
        "sábado",
      ]);

      for (const cell of cells) {
        const style = getComputedStyle(cell);

        expect(style.overflow).toBe("hidden");
        expect(style.textOverflow).toBe("ellipsis");
        expect(style.whiteSpace).toBe("nowrap");
      }
    });

    it("keeps short English labels fully visible with no truncation", async () => {
      await renderCalendar("en-US");

      await expect.element(page.getByRole("grid", {name: "Event date"})).toBeInTheDocument();

      const grid = getGrid().getBoundingClientRect();
      const cells = getHeaderCells();

      expect(cells.map((cell) => cell.textContent)).toEqual([
        "Sun",
        "Mon",
        "Tue",
        "Wed",
        "Thu",
        "Fri",
        "Sat",
      ]);

      for (const cell of cells) {
        const rect = cell.getBoundingClientRect();

        expect(rect.right).toBeLessThanOrEqual(grid.right + TOLERANCE);
        expect(cell.scrollWidth).toBeLessThanOrEqual(cell.clientWidth);
      }
    });

    it("keeps body day cells aligned with the header columns", async () => {
      await renderCalendar("pt-PT");

      await expect.element(page.getByRole("grid", {name: "Event date"})).toBeInTheDocument();

      const headerRects = getHeaderCells().map((cell) => cell.getBoundingClientRect());
      const firstRow = document.querySelector<HTMLElement>(
        '[data-slot="calendar-grid-body"] > tr',
      )!;
      const dayRects = Array.from(firstRow.children).map((cell) => cell.getBoundingClientRect());

      expect(dayRects).toHaveLength(7);

      for (const [index, headerRect] of headerRects.entries()) {
        expect(Math.abs(headerRect.left - dayRects[index]!.left)).toBeLessThanOrEqual(TOLERANCE);
        expect(Math.abs(headerRect.right - dayRects[index]!.right)).toBeLessThanOrEqual(TOLERANCE);
      }
    });
  });

  describe("focus-visible guard", () => {
    it("shows the keyboard focus ring on calendar nav buttons and suppresses it when data-focused lacks data-focus-visible", async () => {
      await renderCalendar("en-US");

      const prevButton = page.getByRole("button", {name: /previous/i}).element() as HTMLElement;

      await userEvent.tab();

      expect(prevButton).toHaveFocus();
      expect(prevButton).toHaveAttribute("data-focus-visible", "true");
      await expect.poll(() => getComputedStyle(prevButton).boxShadow).not.toBe("none");

      prevButton.setAttribute("data-focused", "true");
      prevButton.removeAttribute("data-focus-visible");

      await expect.poll(() => getComputedStyle(prevButton).boxShadow).toBe("none");
    });

    it("shows the keyboard focus ring on CalendarYearPicker trigger and year cells", async () => {
      await render(
        <Calendar aria-label="Event date" defaultValue={new CalendarDate(2026, 10, 1)}>
          <Calendar.Header>
            <CalendarYearPicker.Trigger>
              <CalendarYearPicker.TriggerHeading />
              <CalendarYearPicker.TriggerIndicator />
            </CalendarYearPicker.Trigger>
            <Calendar.NavButton slot="previous" />
            <Calendar.NavButton slot="next" />
          </Calendar.Header>
          <CalendarYearPicker.Grid>
            <CalendarYearPicker.GridBody>
              {({year}) => <CalendarYearPicker.Cell year={year} />}
            </CalendarYearPicker.GridBody>
          </CalendarYearPicker.Grid>
          <Calendar.Grid>
            <Calendar.GridHeader>
              {(day) => <Calendar.HeaderCell>{day}</Calendar.HeaderCell>}
            </Calendar.GridHeader>
            <Calendar.GridBody>{(date) => <Calendar.Cell date={date} />}</Calendar.GridBody>
          </Calendar.Grid>
        </Calendar>,
      );

      const trigger = document.querySelector<HTMLElement>(
        '[data-slot="calendar-year-picker-trigger"]',
      )!;

      await userEvent.tab();

      expect(trigger).toHaveFocus();
      expect(trigger).toHaveAttribute("data-focus-visible", "true");
      await expect.poll(() => getComputedStyle(trigger).boxShadow).not.toBe("none");

      // Programmatic/pointer focus state without `data-focus-visible` suppresses the ring.
      trigger.setAttribute("data-focused", "true");
      trigger.removeAttribute("data-focus-visible");

      await expect.poll(() => getComputedStyle(trigger).boxShadow).toBe("none");

      // Open the year picker via keyboard and verify the active year cell shows a focus ring.
      await userEvent.keyboard("{Enter}");

      const activeYearCell = document.querySelector<HTMLElement>(
        '[data-slot="calendar-year-picker-year-cell"][tabindex="0"]',
      )!;

      await expect.element(activeYearCell).toBeVisible();
      activeYearCell.setAttribute("data-focused", "true");
      activeYearCell.setAttribute("data-focus-visible", "true");

      await expect.poll(() => getComputedStyle(activeYearCell).boxShadow).not.toBe("none");

      activeYearCell.removeAttribute("data-focus-visible");

      await expect.poll(() => getComputedStyle(activeYearCell).boxShadow).toBe("none");
    });
  });
});
