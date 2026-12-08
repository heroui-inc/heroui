import {unstable_doesMiddlewareMatch} from "next/experimental/testing/server";
import {NextRequest} from "next/server";
import {describe, expect, it, vi} from "vitest";

import {GET as getMarkdown} from "@/app/agent-markdown/route";
import {resolveDocsPath} from "@/lib/agent-markdown";
import {source} from "@/lib/source";
import {config, proxy} from "@/proxy";

vi.mock("@/lib/get-llm-text", () => ({
  getLLMText: vi.fn(async (page: {title: string}) => `# ${page.title}\n`),
}));
vi.mock("@/lib/source", () => ({
  source: {
    getPage: vi.fn(),
    getPages: vi.fn(() => []),
  },
}));

const BUTTON_PATH = "/react/components/button";

function proxyRuns(pathname: string, accept?: string): boolean {
  return unstable_doesMiddlewareMatch({
    config,
    headers: accept ? {accept} : {},
    url: `https://heroui.com${pathname}`,
  });
}

function runProxy(pathname: string, accept: string) {
  return proxy(new NextRequest(`https://heroui.com${pathname}`, {headers: {accept}}));
}

describe("Markdown content negotiation", () => {
  describe("proxy matcher", () => {
    it.each(["/en/docs", "/cn/docs"])(
      "does not run the proxy for HTML requests to %s pages",
      (prefix) => {
        const browserAccept = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";

        expect(proxyRuns(`${prefix}${BUTTON_PATH}`)).toBe(false);
        expect(proxyRuns(`${prefix}${BUTTON_PATH}`, browserAccept)).toBe(false);
        expect(proxyRuns(`${prefix}${BUTTON_PATH}`, "*/*")).toBe(false);
      },
    );

    it.each(["/en/docs", "/cn/docs"])(
      "runs the proxy for markdown requests to %s pages",
      (prefix) => {
        expect(proxyRuns(`${prefix}${BUTTON_PATH}`, "text/markdown")).toBe(true);
        expect(proxyRuns(`${prefix}${BUTTON_PATH}`, "text/markdown, text/html;q=0.5")).toBe(true);
      },
    );

    it("keeps other localized routes off the proxy even for markdown requests", () => {
      expect(proxyRuns("/en/themes", "text/markdown")).toBe(false);
    });

    it("still runs the proxy for unprefixed docs paths", () => {
      expect(proxyRuns(`/docs${BUTTON_PATH}`)).toBe(true);
    });
  });

  describe("proxy rewrite", () => {
    it.each(["/en/docs", "/cn/docs"])(
      "rewrites %s markdown requests to the markdown route",
      (prefix) => {
        const pathname = `${prefix}${BUTTON_PATH}`;
        const rewrite = new URL(
          runProxy(pathname, "text/markdown").headers.get("x-middleware-rewrite")!,
        );

        expect(rewrite.pathname).toBe("/agent-markdown");
        expect(rewrite.searchParams.get("path")).toBe(pathname);
      },
    );

    it("leaves requests that prefer HTML to the static page", () => {
      const response = runProxy(`/en/docs${BUTTON_PATH}`, "text/html, text/markdown;q=0.5");

      expect(response.headers.get("x-middleware-rewrite")).toBeNull();
      expect(response.headers.get("x-middleware-next")).toBe("1");
    });

    it("leaves .mdx URLs to the static llms.mdx rewrite", () => {
      const response = runProxy(`/en/docs${BUTTON_PATH}.mdx`, "text/markdown");

      expect(response.headers.get("x-middleware-rewrite")).toBeNull();
    });
  });

  describe("docs path resolution", () => {
    it.each([
      ["/docs/react/components/button", {slug: ["react", "components", "button"]}],
      ["/en/docs/react/components/button", {lang: "en", slug: ["react", "components", "button"]}],
      ["/cn/docs/react/components/button/", {lang: "cn", slug: ["react", "components", "button"]}],
    ])("resolves %s", (pathname, expected) => {
      expect(resolveDocsPath(pathname)).toEqual(expected);
    });

    it.each(["/", "/en", "/en/docs", "/fr/docs/react", "/en/themes", "/llms.txt"])(
      "rejects %s",
      (pathname) => {
        expect(resolveDocsPath(pathname)).toBeNull();
      },
    );
  });

  describe("markdown route", () => {
    it("serves the page in the requested locale", async () => {
      vi.mocked(source.getPage).mockReturnValue({title: "按钮"} as never);

      const response = await getMarkdown(
        new NextRequest("https://heroui.com/agent-markdown", {
          headers: {"x-heroui-markdown-path": `/cn/docs${BUTTON_PATH}`},
        }),
      );

      expect(source.getPage).toHaveBeenCalledWith(["react", "components", "button"], "cn");
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
      expect(response.headers.get("vary")).toContain("Accept");
      expect(await response.text()).toBe("# 按钮\n");
    });

    it("returns a markdown 404 for unknown pages", async () => {
      vi.mocked(source.getPage).mockReturnValue(undefined);

      const response = await getMarkdown(
        new NextRequest("https://heroui.com/agent-markdown", {
          headers: {"x-heroui-markdown-path": "/en/docs/react/components/missing"},
        }),
      );

      expect(response.status).toBe(404);
      expect(response.headers.get("content-type")).toContain("text/markdown");
    });
  });
});
