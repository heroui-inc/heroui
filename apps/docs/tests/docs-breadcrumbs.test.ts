import type {DocsPageLookup} from "@/lib/docs-breadcrumbs";

import {describe, expect, it} from "vitest";

import {getDocsBreadcrumbItems} from "@/lib/docs-breadcrumbs";
import {
  DOCS_FRAMEWORK_LANDING_PATHS,
  DOCS_ROOT_LANDING_PATH,
  getDocsSectionLandingPath,
} from "@/lib/docs-landing";
import {absoluteUrl} from "@/lib/seo";

import {getRedirects} from "../next-redirects";

const PAGE_TITLES: Record<string, string> = {
  "native/getting-started": "Getting Started",
  "react/components": "All Components",
  "react/components/button": "Button",
  "react/getting-started": "Getting Started",
  "react/getting-started/quick-start": "Quick Start",
};

const getPage: DocsPageLookup = (slug) => {
  const title = PAGE_TITLES[slug.join("/")];

  return title ? {title} : undefined;
};

describe("Docs breadcrumbs", () => {
  it("links every crumb to its final URL instead of a redirecting section path", () => {
    expect(getDocsBreadcrumbItems("en", ["react", "components", "button"], getPage)).toEqual([
      {name: "Home", url: absoluteUrl("/")},
      {name: "React", url: absoluteUrl("/en/docs/react/getting-started")},
      {name: "All Components", url: absoluteUrl("/en/docs/react/components")},
      {name: "Button", url: absoluteUrl("/en/docs/react/components/button")},
    ]);
  });

  it("collapses sections that redirect to the current page", () => {
    expect(getDocsBreadcrumbItems("en", ["react", "getting-started"], getPage)).toEqual([
      {name: "Home", url: absoluteUrl("/")},
      {name: "Getting Started", url: absoluteUrl("/en/docs/react/getting-started")},
    ]);
  });

  it("keeps the locale prefix for docs crumbs in non-default locales", () => {
    expect(
      getDocsBreadcrumbItems("cn", ["react", "getting-started", "quick-start"], getPage),
    ).toEqual([
      {name: "Home", url: absoluteUrl("/")},
      {name: "Getting Started", url: absoluteUrl("/cn/docs/react/getting-started")},
      {name: "Quick Start", url: absoluteUrl("/cn/docs/react/getting-started/quick-start")},
    ]);
  });

  it("does not link Native pages to the React landing page", () => {
    expect(getDocsBreadcrumbItems("en", ["native", "getting-started"], getPage)).toEqual([
      {name: "Home", url: absoluteUrl("/")},
      {name: "Getting Started", url: absoluteUrl("/en/docs/native/getting-started")},
    ]);
  });

  it("omits path segments that are neither a page nor a known section", () => {
    const items = getDocsBreadcrumbItems("en", ["react", "orphan", "button"], (slug) =>
      slug.join("/") === "react/orphan/button" ? {title: "Button"} : undefined,
    );

    expect(items.map((item) => item.url)).toEqual([
      absoluteUrl("/"),
      absoluteUrl("/en/docs/react/getting-started"),
      absoluteUrl("/en/docs/react/orphan/button"),
    ]);
  });

  it("matches the permanent redirects for every docs section landing page", async () => {
    const redirects = await getRedirects();

    const sections = [
      ["/docs", DOCS_ROOT_LANDING_PATH],
      ...Object.entries(DOCS_FRAMEWORK_LANDING_PATHS),
    ] as const;

    for (const [section, landing] of sections) {
      expect(getDocsSectionLandingPath(section)).toBe(landing);
      expect(redirects).toContainEqual(
        expect.objectContaining({destination: `/en${landing}`, permanent: true, source: section}),
      );
    }
  });
});
