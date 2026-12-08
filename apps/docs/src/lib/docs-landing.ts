/**
 * Docs sections that have no page of their own permanently redirect to a landing page. All paths
 * are locale-agnostic `/docs/...` paths. `next-redirects.ts` builds the redirects from these, and
 * the BreadcrumbList JSON-LD uses them to link straight to the final URL.
 *
 * Kept free of `@/` imports because `next-redirects.ts` loads it outside the app bundle.
 */
export const DOCS_ROOT_LANDING_PATH = "/docs/react/getting-started";

export const DOCS_FRAMEWORK_LANDING_PATHS: Readonly<Record<string, string>> = {
  "/docs/native": "/docs/native/getting-started",
  "/docs/react": "/docs/react/getting-started",
};

export function getDocsSectionLandingPath(path: string): string | undefined {
  return path === "/docs" ? DOCS_ROOT_LANDING_PATH : DOCS_FRAMEWORK_LANDING_PATHS[path];
}
