import type {StatusChipStatus} from "@/components/status-chip";
import type {Metadata} from "next";

import {readFile} from "node:fs/promises";
import {join} from "node:path";

import {createRelativeLink} from "fumadocs-ui/mdx";
import {notFound} from "next/navigation";
import {Suspense, cache} from "react";

import {PageActions} from "@/components/ai/page-actions";
import {NATIVE_SETUP_PROMPT, REACT_SETUP_PROMPT, buildPagePrompt} from "@/components/ai/prompts";
import {ComponentLinks, ComponentResources} from "@/components/component-links";
import {ComponentPreview, ComponentPreviewFallback} from "@/components/component-preview";
import {
  ComponentsIndex,
  getComponentsIndexPlatform,
  getComponentsIndexToc,
} from "@/components/components-index";
import {TocProCard} from "@/components/docs-shell/toc-pro-card";
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
} from "@/components/fumadocs/layouts/notebook/page";
import {PageNavButtons} from "@/components/fumadocs/layouts/notebook/page/client";
import {LocaleLink} from "@/components/locale-link";
import {PRContributors, fetchPRContributors} from "@/components/pr-contributors";
import StatusChip from "@/components/status-chip";
import {siteConfig} from "@/config/site";
import {getComponentCount, getExampleCount} from "@/demos";
import {getComponentsCatalog} from "@/lib/components-catalog";
import {getDocsBreadcrumbItems} from "@/lib/docs-breadcrumbs";
import {getDocsSeoMetadata} from "@/lib/docs-seo";
import {getBreadcrumbJsonLd, getTechArticleJsonLd} from "@/lib/json-ld";
import {absoluteUrl, getLocalizedAlternates, localizedPath, stripLocale} from "@/lib/seo";
import {source} from "@/lib/source";
import {getMDXComponents} from "@/mdx-components";
import {
  extractGithubFromMDX,
  extractImageFromMDX,
  extractLinksFromMDX,
} from "@/utils/extract-links";
// import { getGithubLastEdit } from "fumadocs-core/server";

const componentStatusIcons = ["preview", "new", "updated"];

const getRawMDXContent = cache(async (pagePath: string): Promise<string> => {
  try {
    // `page.path` already includes the locale prefix when using
    // `parser: "dir"`, so we must not prepend the locale again.
    const filePath = join(process.cwd(), "content/docs", pagePath);

    return await readFile(filePath, "utf-8");
  } catch {
    return "";
  }
});

export default async function Page(props: {params: Promise<{lang: string; slug?: string[]}>}) {
  const params = await props.params;

  const page = source.getPage(params.slug, params.lang);

  if (!page) notFound();

  const MDXContent = page.data.body;
  const isComponentStatusIcon = page.data.icon && componentStatusIcons.includes(page.data.icon);
  const isSetupPage = /\/(react|native)\/getting-started(\/quick-start)?$/.test(page.url);
  const framework = page.url.includes("/docs/native") ? "native" : "react";
  const markdownUrl = `${page.url}.mdx`;
  const prompt = isSetupPage
    ? framework === "native"
      ? NATIVE_SETUP_PROMPT
      : REACT_SETUP_PROMPT
    : buildPagePrompt({
        framework,
        isComponent: page.url.includes("/components/"),
        markdownUrl: absoluteUrl(markdownUrl),
        title: page.data.title,
      });

  // TODO: add github last edit
  // const lastEditTime = await getGithubLastEdit({
  //   owner: "heroui-inc",
  //   repo: "heroui",
  //   path: `apps/docs/content/docs/${page.path}`,
  // });

  // Read raw MDX content for frontmatter extraction
  const rawContent = await getRawMDXContent(page.path);

  // The Cape library covers all React components. Individual pages can opt out in frontmatter.
  const frontmatterLinks = extractLinksFromMDX(rawContent);
  const links = page.url.includes("/docs/react/components/")
    ? {cape: true, ...frontmatterLinks}
    : frontmatterLinks;

  // Extract GitHub info from MDX content
  const githubInfo = extractGithubFromMDX(rawContent);

  // Fetch PR contributors if github info is available
  const contributors = githubInfo?.pull ? await fetchPRContributors(githubInfo.pull) : undefined;

  // The components index builds its sections (and TOC) from the free + Pro catalog.
  const componentsIndexPlatform = getComponentsIndexPlatform(rawContent);
  const toc = componentsIndexPlatform
    ? getComponentsIndexToc(await getComponentsCatalog(componentsIndexPlatform, params.lang))
    : page.data.toc;

  const slugParts = params.slug ?? [];
  const pagePath = `/docs/${slugParts.join("/")}`;
  const pageUrl = absoluteUrl(localizedPath(params.lang, pagePath));
  const seoMetadata = getDocsSeoMetadata(params.lang, pagePath);

  const breadcrumbItems = getDocsBreadcrumbItems(params.lang, slugParts, (slug, lang) => {
    const crumbPage = source.getPage(slug, lang);

    return crumbPage ? {title: crumbPage.data.title} : undefined;
  });

  return (
    <>
      <script
        dangerouslySetInnerHTML={{__html: JSON.stringify(getBreadcrumbJsonLd(breadcrumbItems))}}
        type="application/ld+json"
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            getTechArticleJsonLd({
              description: seoMetadata?.description ?? page.data.description ?? "",
              title: seoMetadata?.title ?? page.data.title,
              url: pageUrl,
            }),
          ),
        }}
      />
      <DocsPage
        full={page.data.full}
        toc={toc}
        // TODO: add github last edit
        // lastUpdate={lastEditTime}
        tableOfContent={{
          footer: (
            <>
              {links ? <ComponentResources links={links} /> : null}
              <TocProCard />
            </>
          ),
          style: "normal",
        }}
      >
        <section className="mb-6 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <DocsTitle className="flex items-center gap-3">
              {page.data.title}
              {!!isComponentStatusIcon && (
                <StatusChip className="w-fit" status={page.data.icon as StatusChipStatus} />
              )}
            </DocsTitle>
            {toc.length > 0 && (
              <div className="flex items-center gap-2">
                <PageActions markdownUrl={markdownUrl} prompt={prompt} />
                <PageNavButtons />
              </div>
            )}
          </div>
          <DocsDescription>{page.data.description}</DocsDescription>
          {!!links && <ComponentLinks className="mt-2 xl:hidden" links={links} />}
        </section>
        <DocsBody>
          <MDXContent
            components={getMDXComponents({
              ComponentCount: () => <>{getComponentCount(params.lang)}</>,
              ComponentPreview: (props) => (
                <Suspense fallback={<ComponentPreviewFallback />}>
                  <ComponentPreview {...props} locale={params.lang} />
                </Suspense>
              ),
              ComponentsIndex: (props) => <ComponentsIndex {...props} locale={params.lang} />,
              ExampleCount: () => <>{getExampleCount(params.lang)}</>,
              PRContributors: () => (
                <PRContributors contributors={contributors} github={githubInfo ?? undefined} />
              ),

              // this allows you to link to other pages with relative file paths
              a: createRelativeLink(source, page, LocaleLink),
            })}
          />
        </DocsBody>
      </DocsPage>
    </>
  );
}

export async function generateMetadata(props: {
  params: Promise<{lang: string; slug?: string[]}>;
}): Promise<Metadata> {
  const params = await props.params;
  const page = source.getPage(params.slug, params.lang);

  if (!page) notFound();

  // Read raw MDX to extract image from frontmatter
  const rawContent = await getRawMDXContent(page.path);
  const frontmatterImage = extractImageFromMDX(rawContent);

  // Determine image URL
  const image = frontmatterImage || ["/og", ...(params.slug ?? []), "image.png"].join("/");

  // Ensure absolute URL for Open Graph
  const imageUrl = image.startsWith("http") ? image : new URL(image, siteConfig.siteUrl).toString();

  // `page.url` already carries the locale prefix (`/en/docs/...`), which is the
  // URL actually served — the unprefixed `/docs/...` form permanently redirects.
  const url = page.url;
  const unlocalizedPath = stripLocale(url);
  const alternates = getLocalizedAlternates({locale: params.lang, path: unlocalizedPath});
  const seoOverride = getDocsSeoMetadata(params.lang, unlocalizedPath);
  const description = seoOverride?.description ?? page.data.description;
  const title = seoOverride?.title ?? page.data.title;

  return {
    alternates,
    description,
    openGraph: {
      description,
      images: imageUrl,
      siteName: siteConfig.name,
      title,
      url,
    },
    title: seoOverride ? {absolute: title} : title,
    twitter: {
      card: "summary_large_image",
      description,
      images: imageUrl,
      site: "@hero_ui",
      title,
    },
  };
}

export async function generateStaticParams() {
  return source
    .generateParams("slug", "lang")
    .filter((param) => param.slug && param.slug.length > 0);
}
