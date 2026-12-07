import "server-only";

import {execFileSync} from "node:child_process";
import {existsSync, readFileSync} from "node:fs";
import {isAbsolute, join} from "node:path";

import {readFrontmatter} from "@/utils/frontmatter";

const COMMIT_MARKER = "\u001e";
const FRONTMATTER_DATE_KEYS = ["lastModified", "lastUpdated", "updatedAt", "updated", "date"];

function git(args: string[], cwd: string): string {
  return execFileSync("git", ["-c", "core.quotePath=false", ...args], {
    cwd,
    encoding: "utf-8",
    // `[lang]` and `(home)` in app paths are literal directory names, not glob patterns.
    env: {...process.env, GIT_LITERAL_PATHSPECS: "1"},
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "ignore"],
    timeout: 30_000,
  });
}

/**
 * Parses `git log --format=%x1e%H %cI --name-only` output into the latest commit date of each
 * path. Commits in `boundary` are the grafted roots of a shallow clone: git reports every file in
 * their tree as changed, so they say nothing about when a file was edited and are skipped.
 */
export function parseGitLog(
  output: string,
  boundary: ReadonlySet<string> = new Set(),
): Map<string, Date> {
  const dates = new Map<string, Date>();

  for (const chunk of output.split(COMMIT_MARKER)) {
    const [header = "", ...files] = chunk.split("\n");
    const [hash = "", committedAt = ""] = header.trim().split(" ");
    const date = new Date(committedAt);

    if (!hash || boundary.has(hash) || Number.isNaN(date.getTime())) continue;

    for (const file of files) {
      const path = file.trim();
      const existing = path ? dates.get(path) : undefined;

      if (path && (!existing || date > existing)) dates.set(path, date);
    }
  }

  return dates;
}

function readShallowBoundary(cwd: string): Set<string> {
  if (git(["rev-parse", "--is-shallow-repository"], cwd).trim() !== "true") return new Set();

  const shallowFile = git(["rev-parse", "--git-path", "shallow"], cwd).trim();
  const path = isAbsolute(shallowFile) ? shallowFile : join(cwd, shallowFile);

  if (!existsSync(path)) return new Set();

  return new Set(
    readFileSync(path, "utf-8")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean),
  );
}

/**
 * Last commit date of every file under `pathspecs`, keyed by its path relative to `cwd`.
 *
 * Builds may run from a shallow clone (Vercel uses `git clone --depth=10` unless the project sets
 * `VERCEL_DEEP_CLONE=true`), where files untouched within that depth have no trustworthy date and
 * are omitted. Without git or a repository the map is empty, so callers must fall back to another
 * date source.
 */
export function getGitLastModifiedDates(
  pathspecs: string[],
  cwd: string = process.cwd(),
): Map<string, Date> {
  try {
    const boundary = readShallowBoundary(cwd);

    if (boundary.size > 0) {
      console.warn(
        "[content-dates] Shallow git clone: files untouched within the cloned history get no " +
          "commit date. On Vercel, set VERCEL_DEEP_CLONE=true to build from the full history.",
      );
    }

    const output = git(
      ["log", "--relative", `--format=${COMMIT_MARKER}%H %cI`, "--name-only", "--", ...pathspecs],
      cwd,
    );

    return parseGitLog(output, boundary);
  } catch {
    return new Map();
  }
}

/** Latest date among `dates` for `path` itself or any file below it. */
export function getLatestDateUnder(
  dates: ReadonlyMap<string, Date>,
  path: string,
): Date | undefined {
  let latest: Date | undefined;

  for (const [file, date] of dates) {
    if ((file === path || file.startsWith(`${path}/`)) && (!latest || date > latest)) {
      latest = date;
    }
  }

  return latest;
}

/** Reads an explicit modification date from MDX frontmatter, if the page declares one. */
export function getFrontmatterDate(content: string): Date | undefined {
  let data: Record<string, unknown>;

  try {
    data = readFrontmatter(content).data;
  } catch {
    return undefined;
  }

  for (const key of FRONTMATTER_DATE_KEYS) {
    const value = data[key];

    if (!(value instanceof Date) && typeof value !== "string" && typeof value !== "number") {
      continue;
    }

    const date = new Date(value);

    if (!Number.isNaN(date.getTime())) return date;
  }

  return undefined;
}

export function readFrontmatterDate(filePath: string): Date | undefined {
  try {
    return getFrontmatterDate(readFileSync(filePath, "utf-8"));
  } catch {
    return undefined;
  }
}
