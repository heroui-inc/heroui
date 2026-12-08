import type {NextRequest} from "next/server";

import {NextResponse} from "next/server";

import {getHomepageLinkHeader} from "@/lib/agent-discovery";
import {acceptsMarkdown, isDocsPath} from "@/lib/agent-markdown";
import {i18n} from "@/lib/i18n";

const MARKDOWN_EXCLUDED_PREFIXES = [
  "/agent-markdown",
  "/_next",
  "/api",
  "/.well-known",
  "/assets",
  "/fonts",
  "/icons",
  "/images",
  "/og",
  "/skills",
];

const MARKDOWN_EXCLUDED_PATHS = new Set([
  "/browserconfig.xml",
  "/favicon.ico",
  "/manifest.webmanifest",
  "/robots.txt",
  "/rss.xml",
  "/sitemap.xml",
]);

const PUBLIC_FILE_PATTERN = /\.[a-z0-9]+$/i;
const MDX_FILE_PATTERN = /\.mdx$/i;
const UNRESOLVED_TEMPLATE_PATTERN = /(?:\{[^/{}]+\}|%7B[^/]+%7D)/i;
const PERMANENT_LOCALIZED_PREFIXES = ["/docs", "/themes"];
const TRUST_PATHS = new Set(["/about", "/contact", "/privacy"]);
const GONE_BUILD_PATHS = new Set(["/en/node_modules/heroui-native/lib", "/en/src/uniwind.d.ts"]);

// Routes that live outside `app/[lang]` and must never receive a locale prefix.
const LOCALE_REDIRECT_EXCLUDED_PREFIXES = [
  ...MARKDOWN_EXCLUDED_PREFIXES,
  "/agents",
  "/install",
  "/native",
  "/react",
  "/docs/native-showcase",
];

const SUPPORTED_LOCALES = new Set<string>(i18n.languages);
const DEFAULT_LOCALE = i18n.defaultLanguage;

function isHomepage(pathname: string): boolean {
  return pathname === "/";
}

function getLocaleFromPath(pathname: string): string | undefined {
  const firstSegment = pathname.split("/").filter(Boolean)[0];

  return firstSegment && SUPPORTED_LOCALES.has(firstSegment) ? firstSegment : undefined;
}

function shouldSkipLocaleRedirect(pathname: string): boolean {
  if (MARKDOWN_EXCLUDED_PATHS.has(pathname)) return true;
  if (LOCALE_REDIRECT_EXCLUDED_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return true;
  if (pathname.startsWith("/llms")) return true;
  // Files with extensions (e.g. .mdx) are handled by next.config.ts rewrites.
  if (PUBLIC_FILE_PATTERN.test(pathname)) return true;

  return false;
}

function shouldSkipMarkdownRewrite(pathname: string): boolean {
  if (MARKDOWN_EXCLUDED_PATHS.has(pathname)) return true;
  if (MARKDOWN_EXCLUDED_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return true;
  if (pathname.startsWith("/llms")) return true;
  if (/^\/(react|native)\/llms/.test(pathname)) return true;
  if (!PUBLIC_FILE_PATTERN.test(pathname)) return false;

  // Docs slugs may contain dots; `.mdx` URLs are served by the static rewrite in next.config.ts.
  return !isDocsPath(pathname) || MDX_FILE_PATTERN.test(pathname);
}

function shouldPermanentlyRedirect(pathname: string): boolean {
  return PERMANENT_LOCALIZED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function addHomepageDiscoveryHeaders(response: NextResponse, pathname: string): NextResponse {
  if (isHomepage(pathname)) {
    response.headers.set("Link", getHomepageLinkHeader());
  }

  return response;
}

export function proxy(request: NextRequest) {
  const {pathname} = request.nextUrl;

  if (GONE_BUILD_PATHS.has(pathname.replace(/\/$/, ""))) {
    return new NextResponse("Gone", {
      headers: {
        "Cache-Control": "public, max-age=0, s-maxage=86400",
        "Content-Type": "text/plain; charset=utf-8",
        "X-Robots-Tag": "noindex, nofollow",
      },
      status: 410,
    });
  }

  if (UNRESOLVED_TEMPLATE_PATTERN.test(pathname)) {
    return new NextResponse("Gone", {
      headers: {
        "Cache-Control": "public, max-age=0, s-maxage=86400",
        "Content-Type": "text/plain; charset=utf-8",
        "X-Robots-Tag": "noindex, nofollow",
      },
      status: 410,
    });
  }

  // Markdown handler runs first so agent requests are served regardless of locale.
  if (
    (request.method === "GET" || request.method === "HEAD") &&
    !shouldSkipMarkdownRewrite(pathname) &&
    acceptsMarkdown(request)
  ) {
    const url = request.nextUrl.clone();

    url.pathname = "/agent-markdown";
    url.search = "";
    url.searchParams.set("path", pathname);

    const requestHeaders = new Headers(request.headers);

    requestHeaders.set("x-heroui-markdown-path", pathname);

    return addHomepageDiscoveryHeaders(
      NextResponse.rewrite(url, {
        request: {
          headers: requestHeaders,
        },
      }),
      pathname,
    );
  }

  // Routes under `app/[lang]` require a locale prefix. When none is provided:
  //   - the homepage (`/`) is internally rewritten to the default locale so the
  //     visible URL stays clean.
  //   - all other localized paths (e.g. `/docs/...`, `/themes`) are
  //     redirected to include the default locale prefix.
  if (!getLocaleFromPath(pathname) && !shouldSkipLocaleRedirect(pathname)) {
    const url = request.nextUrl.clone();

    if (pathname === "/" || TRUST_PATHS.has(pathname)) {
      url.pathname = `/${DEFAULT_LOCALE}${pathname === "/" ? "" : pathname}`;

      return addHomepageDiscoveryHeaders(NextResponse.rewrite(url), pathname);
    }

    url.pathname = `/${DEFAULT_LOCALE}${pathname}`;

    return NextResponse.redirect(url, shouldPermanentlyRedirect(pathname) ? 308 : 307);
  }

  return addHomepageDiscoveryHeaders(NextResponse.next(), pathname);
}

export const config = {
  matcher: [
    // Skips `/_next/`, this app's prefixed assets (`assetPrefix` in next.config.ts), and `/api/`.
    // Also skips locale-prefixed paths (`/en/...`, `/cn/...`): those are prerendered pages, and
    // running the proxy there would put a function in front of every page view and prefetch.
    // The proxy only redirects unprefixed paths, so `/en` and `/cn` themselves still match.
    "/((?!api|_next/static|_next/image|docs-static/_next|favicon.ico|en/|cn/).*)",
    // Markdown content negotiation for localized docs. The header condition keeps the proxy off
    // ordinary page views, so the HTML stays static; `has` values must match the whole header.
    {
      has: [{key: "accept", type: "header", value: ".*text/markdown.*"}],
      source: "/:lang(en|cn)/docs/:path*",
    },
    // GONE_BUILD_PATHS under a locale prefix.
    "/en/node_modules/:path*",
    "/en/src/:path*",
  ],
};
