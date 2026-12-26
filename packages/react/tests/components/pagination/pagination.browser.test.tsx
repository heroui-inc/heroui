import {render} from "@heroui/testing/browser";
import {page, userEvent} from "vitest/browser";

import {Pagination} from "@/components/pagination";

import "@/styles.css";

describe("Pagination (browser)", () => {
  describe("focus-visible guard", () => {
    it("shows the keyboard focus ring on links and suppresses it when data-focused lacks data-focus-visible", async () => {
      await render(
        <Pagination>
          <Pagination.Content>
            <Pagination.Item>
              <Pagination.Previous>
                <Pagination.PreviousIcon />
                <span>Previous</span>
              </Pagination.Previous>
            </Pagination.Item>
            <Pagination.Item>
              <Pagination.Link isActive>1</Pagination.Link>
            </Pagination.Item>
            <Pagination.Item>
              <Pagination.Link>2</Pagination.Link>
            </Pagination.Item>
          </Pagination.Content>
        </Pagination>,
      );

      const prevLink = page.getByRole("button", {name: /previous/i}).element() as HTMLElement;

      await userEvent.tab();

      expect(prevLink).toHaveFocus();
      expect(prevLink).toHaveAttribute("data-focus-visible", "true");
      await expect.poll(() => getComputedStyle(prevLink).boxShadow).not.toBe("none");

      prevLink.setAttribute("data-focused", "true");
      prevLink.removeAttribute("data-focus-visible");

      await expect.poll(() => getComputedStyle(prevLink).boxShadow).toBe("none");
    });
  });
});
