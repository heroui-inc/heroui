import {readFile, readdir} from "node:fs/promises";
import {join} from "node:path";

import {describe, expect, it} from "vitest";

import {siteConfig} from "@/config/site";

async function getMdxFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, {withFileTypes: true});

  return (
    await Promise.all(
      entries.map(async (entry) => {
        const path = join(directory, entry.name);

        if (entry.isDirectory()) return getMdxFiles(path);

        return entry.name.endsWith(".mdx") ? [path] : [];
      }),
    )
  ).flat();
}

describe("Docs links", () => {
  it.each(["en", "cn"])(
    "keeps the %s design links in sync with component resources",
    async (lang) => {
      const docs = join(process.cwd(), "content/docs", lang);
      const sidebar = await readFile(join(docs, "react/getting-started/meta.json"), "utf-8");
      const react = await readFile(join(docs, "react/getting-started/index.mdx"), "utf-8");
      const native = await readFile(join(docs, "native/getting-started/index.mdx"), "utf-8");

      for (const url of [siteConfig.capeCommunityLibrary, siteConfig.figmaCommunityFile]) {
        for (const content of [sidebar, react, native]) {
          expect(content).toContain(`](${url})`);
        }
      }
    },
  );

  it("does not publish route-group names in getting-started links", async () => {
    const files = await getMdxFiles(join(process.cwd(), "content/docs"));
    const content = await Promise.all(files.map((file) => readFile(file, "utf-8")));

    expect(content.join("\n")).not.toMatch(/\/docs\/(?:react|native)\/getting-started\/handbook\//);
  });
});
