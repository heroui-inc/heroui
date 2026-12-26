import type {ReactNode} from "react";

import {ssrSmoke} from "@heroui/testing/helpers";

import {Label} from "@/components/label";
import {SearchField} from "@/components/search-field";

import {serverElement} from "../../helpers/server-element";

describe("SearchField SSR", () => {
  it("renders without hydration mismatch with a default value", async () => {
    const {html} = await ssrSmoke(
      <SearchField defaultValue="hero" name="search">
        <Label>Search</Label>
        <SearchField.Group>
          <SearchField.SearchIcon />
          <SearchField.Input placeholder="Search..." />
          <SearchField.ClearButton />
        </SearchField.Group>
      </SearchField>,
    );

    expect(html).toContain('data-slot="search-field"');
    expect(html).toContain('data-slot="search-field-clear-button"');
  });

  describe("custom icon passed from a server component", () => {
    const icon = <svg className="child-class" data-testid="custom-icon" />;

    const renderSearch = (children: ReactNode) => (
      <SearchField aria-label="Search" name="search">
        <SearchField.Group>
          <SearchField.SearchIcon className="part-class" id="search-icon">
            {children}
          </SearchField.SearchIcon>
          <SearchField.Input />
        </SearchField.Group>
      </SearchField>
    );

    it("renders the icon with the slot props", async () => {
      const {html} = await ssrSmoke(renderSearch(serverElement(icon)));
      const container = document.createElement("div");

      container.innerHTML = html;

      const element = container.querySelector('[data-slot="search-field-search-icon"]');

      expect(element).toHaveAttribute("data-testid", "custom-icon");
      expect(element).toHaveAttribute("id", "search-icon");
      expect(element).toHaveClass("search-field__search-icon", "child-class", "part-class");
    });

    it("renders without hydration mismatch when only the server gets a reference", async () => {
      await ssrSmoke(renderSearch(icon), {serverUi: renderSearch(serverElement(icon))});
    });
  });
});
