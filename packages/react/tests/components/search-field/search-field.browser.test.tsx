import {render} from "@heroui/testing/browser";
import {page} from "vitest/browser";

import {SearchField} from "@/components/search-field";

// Layout lives in CSS; Vite Tailwind compiles `@/styles.css`.
import "@/styles.css";

const NarrowSearchField = ({width}: {width: number}) => (
  <div style={{width}}>
    <SearchField fullWidth aria-label="Search" defaultValue="example" variant="secondary">
      <SearchField.Group>
        <SearchField.SearchIcon />
        <SearchField.Input />
        <SearchField.ClearButton />
      </SearchField.Group>
    </SearchField>
  </div>
);

describe("SearchField (browser)", () => {
  describe("layout", () => {
    it.each([188, 256])(
      "renders the icon, input, and clear button inside a %ipx group",
      async (width) => {
        await render(<NarrowSearchField width={width} />);

        const group = page.getByRole("searchbox").element().closest(".search-field__group")!;
        const clearButton = page.getByRole("button", {name: /clear/i}).element();

        expect(group.scrollWidth).toBe(group.clientWidth);
        expect(clearButton.getBoundingClientRect().right).toBeLessThanOrEqual(
          group.getBoundingClientRect().right,
        );
      },
    );
  });
});
