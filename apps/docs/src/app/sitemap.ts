import type {Page} from "@/lib/source";
import type {MetadataRoute} from "next";

import {join, posix} from "node:path";

import {
  getGitLastModifiedDates,
  getLatestDateUnder,
  readFrontmatterDate,
} from "@/lib/content-dates";
import {filterExcludedPages} from "@/lib/llms-utils";
import {LOCALES, absoluteUrl, getSitemapAlternates, localizedPath, stripLocale} from "@/lib/seo";
import {source} from "@/lib/source";

type SitemapEntry = MetadataRoute.Sitemap[number];

const DOCS_CONTENT_DIR = "content/docs";

/** Sources of the pages that are not MDX documents, relative to the app directory. */
const APP_PAGE_SOURCES = {
  "/about": "src/app/[lang]/(home)/about",
  "/contact": "src/app/[lang]/(home)/contact",
  "/privacy": "src/app/[lang]/(home)/privacy",
  "/themes": "src/app/[lang]/themes",
} as const;

/**
 * Locale-agnostic paths mapped to the locales they are published in, each with the date that
 * locale's page last changed. Docs pages come from the Fumadocs loader (they are rendered
 * dynamically, so they are invisible to any sitemap generator that only reads the prerender
 * manifest).
 */
type LocalizedPaths = Map<string, Map<string, Date | undefined>>;

function addPath(paths: LocalizedPaths, path: string, locale: string, lastModified?: Date): void {
  const locales = paths.get(path) ?? new Map<string, Date | undefined>();
  const existing = locales.get(locale);

  paths.set(path, locales);

  if (!locales.has(locale) || (lastModified && (!existing || lastModified > existing))) {
    locales.set(locale, lastModified);
  }
}

function toEntries(paths: LocalizedPaths, defaultLastModified: Date): SitemapEntry[] {
  return [...paths].flatMap(([path, locales]) => {
    const published = [...locales.keys()];

    return [...locales].map(([locale, lastModified]) => ({
      alternates: {languages: getSitemapAlternates(path, published)},
      lastModified: lastModified ?? defaultLastModified,
      url: absoluteUrl(localizedPath(locale, path)),
    }));
  });
}

export default function sitemap(): MetadataRoute.Sitemap {
  const generatedAt = new Date();
  // `lastmod` is the last commit that touched a page's source. Builds from a shallow clone lack
  // the history of older files, which fall back to a frontmatter date and then the build date.
  const gitDates = getGitLastModifiedDates([DOCS_CONTENT_DIR, ...Object.values(APP_PAGE_SOURCES)]);
  const getDocsPageDate = (page: Page): Date | undefined => {
    const file = posix.join(DOCS_CONTENT_DIR, page.path);

    return gitDates.get(file) ?? readFrontmatterDate(join(process.cwd(), file));
  };

  const paths: LocalizedPaths = new Map();
  const trustEntries: SitemapEntry[] = (["/about", "/contact", "/privacy"] as const).map(
    (path) => ({
      lastModified: getLatestDateUnder(gitDates, APP_PAGE_SOURCES[path]) ?? generatedAt,
      url: absoluteUrl(path),
    }),
  );
  const themesDate = getLatestDateUnder(gitDates, APP_PAGE_SOURCES["/themes"]);

  for (const locale of LOCALES) {
    addPath(paths, "/themes", locale, themesDate);

    for (const page of filterExcludedPages(source.getPages(locale))) {
      addPath(paths, stripLocale(page.url), locale, getDocsPageDate(page));
    }
  }

  const localizedEntries = toEntries(paths, generatedAt);

  // Keep one canonical entry per URL. Machine-readable `.mdx`/`llms` routes
  // and the unprefixed native-showcase fallback are intentionally excluded.
  return [
    ...new Map([...trustEntries, ...localizedEntries].map((entry) => [entry.url, entry])).values(),
  ];
}
