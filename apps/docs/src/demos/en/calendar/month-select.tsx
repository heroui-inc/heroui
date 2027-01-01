"use client";

import {Calendar, ListBox, Select} from "@heroui/react";
import {DateFormatter, parseDate} from "@internationalized/date";
import {CalendarMonthPicker, useLocale} from "react-aria-components";

export function MonthSelect() {
  const {locale} = useLocale();
  const yearFormatter = new DateFormatter(locale, {year: "numeric"});

  return (
    <Calendar aria-label="Event date" defaultValue={parseDate("2025-06-15")}>
      {({state}) => (
        <>
          <Calendar.Header className="gap-2">
            <CalendarMonthPicker>
              {({items, ...selectProps}) => (
                <Select {...selectProps} className="w-24" variant="secondary">
                  <Select.Trigger>
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox items={items}>
                      {(month) => (
                        <ListBox.Item id={month.id} textValue={month.formatted}>
                          {month.formatted}
                          <ListBox.ItemIndicator />
                        </ListBox.Item>
                      )}
                    </ListBox>
                  </Select.Popover>
                </Select>
              )}
            </CalendarMonthPicker>
            <Calendar.YearPickerTrigger>
              <Calendar.YearPickerTriggerHeading>
                {yearFormatter.format(state.focusedDate.toDate(state.timeZone))}
              </Calendar.YearPickerTriggerHeading>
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
          <Calendar.YearPickerGrid visibleYears={20}>
            <Calendar.YearPickerGridBody>
              {({year}) => <Calendar.YearPickerCell year={year} />}
            </Calendar.YearPickerGridBody>
          </Calendar.YearPickerGrid>
        </>
      )}
    </Calendar>
  );
}
