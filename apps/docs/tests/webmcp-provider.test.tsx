// @vitest-environment jsdom
import type {Root} from "react-dom/client";

import {act, StrictMode} from "react";
import {createRoot} from "react-dom/client";
import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";

import {WebMCPProvider} from "@/components/ai/webmcp-provider";

vi.mock("@/components/ai/docs-agent-tools", () => ({
  docsToolDefinitions: [
    {description: "Search the docs", execute: () => null, name: "search_docs", parameters: {}},
    {description: "Get a component", execute: () => null, name: "get_component", parameters: {}},
  ],
}));

type Tool = {name: string};

/** Chrome's `document.modelContext`: no unregisterTool, a tool is removed by aborting its signal. */
function chromeModelContext() {
  const tools = new Map<string, Tool>();

  return {
    registerTool(tool: Tool, options?: {signal?: AbortSignal}) {
      if (tools.has(tool.name)) throw new Error(`Duplicate tool name: ${tool.name}`);
      tools.set(tool.name, tool);
      options?.signal?.addEventListener("abort", () => tools.delete(tool.name), {once: true});
    },
    tools,
  };
}

/** A polyfill on `navigator.modelContext` that ignores the signal and removes tools by name. */
function polyfillModelContext() {
  const tools = new Map<string, Tool>();

  return {
    registerTool(tool: Tool) {
      if (tools.has(tool.name)) throw new Error(`Duplicate tool name: ${tool.name}`);
      tools.set(tool.name, tool);
    },
    tools,
    unregisterTool(name: string) {
      tools.delete(name);
    },
  };
}

const setModelContext = (target: Document | Navigator, value: unknown) =>
  Object.defineProperty(target, "modelContext", {configurable: true, value});

describe("WebMCPProvider", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean}).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    setModelContext(document, undefined);
    setModelContext(navigator, undefined);
    vi.restoreAllMocks();
  });

  it("registers the docs tools on document.modelContext, where Chrome exposes WebMCP", () => {
    const modelContext = chromeModelContext();

    setModelContext(document, modelContext);
    act(() => root.render(<WebMCPProvider />));

    expect([...modelContext.tools.keys()]).toEqual(["search_docs", "get_component"]);
  });

  it("removes the tools on unmount by aborting their signal", () => {
    const modelContext = chromeModelContext();

    setModelContext(document, modelContext);
    act(() => root.render(<WebMCPProvider />));
    expect(modelContext.tools.size).toBe(2);

    act(() => root.render(<></>));

    expect(modelContext.tools.size).toBe(0);
  });

  it("registers each tool once under StrictMode's mount, unmount and remount", () => {
    // On navigator, so this checks the signal alone: without it nothing removes the first
    // registration, and the remount fails with duplicate tool names.
    const modelContext = chromeModelContext();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    setModelContext(navigator, modelContext);
    act(() =>
      root.render(
        <StrictMode>
          <WebMCPProvider />
        </StrictMode>,
      ),
    );

    expect([...modelContext.tools.keys()]).toEqual(["search_docs", "get_component"]);
    expect(warn).not.toHaveBeenCalled();
  });

  it("still uses navigator.modelContext, and unregisters by name for polyfills", () => {
    const modelContext = polyfillModelContext();

    setModelContext(navigator, modelContext);
    act(() => root.render(<WebMCPProvider />));
    expect(modelContext.tools.size).toBe(2);

    act(() => root.render(<></>));

    expect(modelContext.tools.size).toBe(0);
  });
});
