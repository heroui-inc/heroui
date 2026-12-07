import {getDocsSectionLandingPath} from "@/lib/docs-landing";
import {absoluteUrl, localizedPath} from "@/lib/seo";

export interface BreadcrumbItem {
  name: string;
  url: string;
}

/** Returns the docs page rendered at `slug` in `lang`, or `undefined` when none exists. */
export type DocsPageLookup = (slug: string[], lang: string) => {title: string} | undefined;

function humanizeSegment(segment: string): string {
  return segment.charAt(0).toUpperCase() + segment.slice(1).replace(/-/g, " ");
}

/** Whether `pagePath` sits in the section that `landingPath` opens (`/docs/react/...`). */
function isInLandingSection(pagePath: string, landingPath: string): boolean {
  const section = landingPath.slice(0, landingPath.lastIndexOf("/"));

  return pagePath === section || pagePath.startsWith(`${section}/`);
}

/**
 * Builds the BreadcrumbList items for a docs page. Every item links to a URL that renders with a
 * 200: section paths without a page of their own (`/docs`, `/docs/react`) point at the page they
 * redirect to, and paths that are neither a page nor a known section are left out. A redirecting
 * section is also left out when its landing page belongs to another section, so Native pages do
 * not link "Docs" to the React docs. Consecutive crumbs that land on the same URL collapse into
 * one, keeping the most specific name.
 */
export function getDocsBreadcrumbItems(
  lang: string,
  slug: string[],
  getPage: DocsPageLookup,
): BreadcrumbItem[] {
  // `/` is the heroui.com landing page (served by the website app) in every locale; the locale
  // roots (`/cn`) only redirect into the docs.
  const items: BreadcrumbItem[] = [{name: "Home", url: absoluteUrl("/")}];
  const crumbs = [
    {name: "Docs", slug: [] as string[]},
    ...slug.map((segment, index) => ({
      name: humanizeSegment(segment),
      slug: slug.slice(0, index + 1),
    })),
  ];

  const pagePath = ["/docs", ...slug].join("/");

  for (const crumb of crumbs) {
    const path = ["/docs", ...crumb.slug].join("/");
    const page = crumb.slug.length > 0 ? getPage(crumb.slug, lang) : undefined;
    const landingPath = page ? path : getDocsSectionLandingPath(path);

    if (!landingPath || (!page && !isInLandingSection(pagePath, landingPath))) continue;

    const item = {
      name: page?.title ?? crumb.name,
      url: absoluteUrl(localizedPath(lang, landingPath)),
    };
    const previous = items.at(-1);

    if (previous?.url === item.url) {
      items[items.length - 1] = item;
    } else {
      items.push(item);
    }
  }

  return items;
}
