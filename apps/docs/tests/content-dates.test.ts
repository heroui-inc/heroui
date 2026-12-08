import {execFileSync} from "node:child_process";
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

import {afterAll, beforeAll, describe, expect, it, vi} from "vitest";

import {
  getFrontmatterDate,
  getGitLastModifiedDates,
  getLatestDateUnder,
  parseGitLog,
} from "@/lib/content-dates";

const RS = "\u001e";

function commit(cwd: string, file: string, isoDate: string): void {
  mkdirSync(join(cwd, file, ".."), {recursive: true});
  writeFileSync(join(cwd, file), `${file} ${isoDate}\n`);

  const env = {...process.env, GIT_AUTHOR_DATE: isoDate, GIT_COMMITTER_DATE: isoDate};
  const identity = ["-c", "user.name=Docs Test", "-c", "user.email=docs@example.com"];

  execFileSync("git", ["add", "."], {cwd, env});
  execFileSync("git", [...identity, "commit", "-qm", `edit ${file}`], {cwd, env});
}

describe("Content dates", () => {
  describe("parseGitLog", () => {
    const output = [
      "",
      "c3 2026-03-01T00:00:00Z\n\ncontent/docs/en/a.mdx\n",
      "c2 2026-02-01T00:00:00Z\n\ncontent/docs/en/a.mdx\ncontent/docs/en/b.mdx\n",
      "c1 2026-01-01T00:00:00Z\n\ncontent/docs/en/a.mdx\ncontent/docs/en/b.mdx\ncontent/docs/en/c.mdx\n",
    ].join(RS);

    it("keeps the latest commit date of each file", () => {
      expect(parseGitLog(output)).toEqual(
        new Map([
          ["content/docs/en/a.mdx", new Date("2026-03-01T00:00:00Z")],
          ["content/docs/en/b.mdx", new Date("2026-02-01T00:00:00Z")],
          ["content/docs/en/c.mdx", new Date("2026-01-01T00:00:00Z")],
        ]),
      );
    });

    it("ignores the grafted boundary commits of a shallow clone", () => {
      const dates = parseGitLog(output, new Set(["c1"]));

      expect(dates.get("content/docs/en/b.mdx")).toEqual(new Date("2026-02-01T00:00:00Z"));
      expect(dates.has("content/docs/en/c.mdx")).toBe(false);
    });
  });

  describe("getGitLastModifiedDates", () => {
    let root: string;
    let fullClone: string;

    beforeAll(() => {
      root = mkdtempSync(join(tmpdir(), "docs-content-dates-"));
      fullClone = join(root, "full");
      mkdirSync(join(fullClone, "apps/docs"), {recursive: true});
      execFileSync("git", ["init", "-q"], {cwd: fullClone});

      commit(fullClone, "apps/docs/content/old.mdx", "2025-01-01T00:00:00Z");
      commit(fullClone, "apps/docs/src/app/[lang]/(home)/about/page.tsx", "2025-06-01T00:00:00Z");
      commit(fullClone, "apps/docs/content/new.mdx", "2026-01-01T00:00:00Z");
      commit(fullClone, "README.md", "2026-02-01T00:00:00Z");
    });

    afterAll(() => {
      rmSync(root, {force: true, recursive: true});
    });

    it("reads commit dates relative to the app directory", () => {
      const dates = getGitLastModifiedDates(
        ["content", "src/app/[lang]/(home)/about"],
        join(fullClone, "apps/docs"),
      );

      expect(dates).toEqual(
        new Map([
          ["content/new.mdx", new Date("2026-01-01T00:00:00Z")],
          ["src/app/[lang]/(home)/about/page.tsx", new Date("2025-06-01T00:00:00Z")],
          ["content/old.mdx", new Date("2025-01-01T00:00:00Z")],
        ]),
      );
      expect(getLatestDateUnder(dates, "src/app/[lang]/(home)/about")).toEqual(
        new Date("2025-06-01T00:00:00Z"),
      );
    });

    it("omits files whose last change is beyond the depth of a shallow clone", () => {
      const shallowClone = join(root, "shallow");

      execFileSync("git", ["clone", "-q", "--depth=3", `file://${fullClone}`, shallowClone]);

      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const dates = getGitLastModifiedDates(["content"], join(shallowClone, "apps/docs"));

      expect(dates).toEqual(new Map([["content/new.mdx", new Date("2026-01-01T00:00:00Z")]]));
      expect(warn).toHaveBeenCalledWith(expect.stringContaining("VERCEL_DEEP_CLONE"));
      warn.mockRestore();
    });

    it("returns no dates outside a git repository", () => {
      expect(getGitLastModifiedDates(["content"], tmpdir()).size).toBe(0);
    });
  });

  describe("getFrontmatterDate", () => {
    it("reads an explicit modification date", () => {
      expect(getFrontmatterDate("---\ntitle: Button\nlastModified: 2026-04-02\n---\n")).toEqual(
        new Date("2026-04-02"),
      );
    });

    it("returns undefined without a valid date", () => {
      expect(getFrontmatterDate("---\ntitle: Button\n---\n")).toBeUndefined();
      expect(getFrontmatterDate("---\nupdated: soon\n---\n")).toBeUndefined();
      expect(getFrontmatterDate("# No frontmatter")).toBeUndefined();
    });
  });
});
