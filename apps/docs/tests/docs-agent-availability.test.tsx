// @vitest-environment jsdom
import type {ReactNode} from "react";
import type {Root} from "react-dom/client";

import {act} from "react";
import {hydrateRoot} from "react-dom/client";
import {renderToString} from "react-dom/server";
import {afterEach, describe, expect, it, vi} from "vitest";

import {CustomRootProvider} from "@/app/custom-root-provider";
import {HeroUIDocsAgentTrigger} from "@/components/ai/heroui-docs-agent-trigger";
import {getDictionary} from "@/lib/dictionaries";

vi.mock("fumadocs-ui/provider/next", () => ({
  RootProvider: ({children}: {children: ReactNode}) => children,
}));
vi.mock("@/components/ai/heroui-docs-agent", () => ({
  HeroUIDocsAgent: () => <div data-agent="" />,
}));

describe("Docs agent availability", () => {
  let root: Root | undefined;

  afterEach(() => {
    act(() => root?.unmount());
    root = undefined;
    vi.unstubAllGlobals();
  });

  it.each([
    {available: false, crypto: {}, scenario: "an HTTP preview"},
    {available: false, crypto: {randomUUID: vi.fn()}, scenario: "missing subtle.digest"},
    {available: false, crypto: {subtle: {digest: vi.fn()}}, scenario: "missing randomUUID"},
    {
      available: true,
      crypto: {randomUUID: vi.fn(), subtle: {digest: vi.fn()}},
      scenario: "a supported browser",
    },
  ])(
    "hydrates the docs and gates the widget and trigger on $scenario",
    async ({available, crypto}) => {
      vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
      vi.stubGlobal("crypto", crypto);
      const dict = await getDictionary("en");
      const page = (
        <CustomRootProvider dict={dict} lang="en" proComponents={[]}>
          <h1>Introduction</h1>
          <HeroUIDocsAgentTrigger />
        </CustomRootProvider>
      );
      const container = document.createElement("div");

      container.innerHTML = renderToString(page);
      await act(async () => {
        root = hydrateRoot(container, page);
      });

      expect(container.querySelector("h1")?.textContent).toBe("Introduction");
      expect(!!container.querySelector("[data-agent]")).toBe(available);
      expect(!!container.querySelector('button[aria-label="Ask AI"]')).toBe(available);
    },
  );
});
