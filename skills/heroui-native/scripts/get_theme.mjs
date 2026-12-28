#!/usr/bin/env node
/**
 * Get theme variables and design tokens for HeroUI Native.
 *
 * Usage:
 *   node get_theme.mjs
 *
 * Output:
 *   Theme variables organized by light/dark with oklch color format
 */

const API_BASE = process.env.HEROUI_NATIVE_API_BASE || "https://native-mcp-api.heroui.com";
const APP_PARAM = "app=native-skills";

// Fallback theme reference when API is unavailable
const FALLBACK_THEME = {
  borderRadius: {
    full: 9999,
    lg: 12,
    md: 8,
    sm: 6,
  },
  dark: {
    colors: [
      {
        category: "base",
        name: "--color-background",
        value: "oklch(12% 0.005 285.823)",
      },
      {
        category: "semantic",
        name: "--color-foreground",
        value: "oklch(0.9911 0 0)",
      },
      {
        category: "semantic",
        name: "--color-accent",
        value: "oklch(0.6204 0.195 253.83)",
      },
      {
        category: "status",
        name: "--color-danger",
        value: "oklch(0.594 0.1967 24.63)",
      },
      {
        category: "status",
        name: "--color-success",
        value: "oklch(0.7329 0.1935 150.81)",
      },
      {
        category: "status",
        name: "--color-warning",
        value: "oklch(0.8203 0.1388 76.34)",
      },
    ],
  },
  latestVersion: "beta",
  light: {
    colors: [
      {
        category: "base",
        name: "--color-background",
        value: "oklch(0.9702 0 0)",
      },
      {
        category: "semantic",
        name: "--color-foreground",
        value: "oklch(0.2103 0.0059 285.89)",
      },
      {
        category: "semantic",
        name: "--color-accent",
        value: "oklch(0.6204 0.195 253.83)",
      },
      {
        category: "status",
        name: "--color-danger",
        value: "oklch(0.6532 0.2328 25.74)",
      },
      {
        category: "status",
        name: "--color-success",
        value: "oklch(0.7329 0.1935 150.81)",
      },
      {
        category: "status",
        name: "--color-warning",
        value: "oklch(0.7819 0.1585 72.33)",
      },
    ],
  },
  note: "This is a fallback. For complete theme variables, ensure the API is accessible.",
  opacity: {
    disabled: 0.4,
    hover: 0.8,
    pressed: 0.6,
  },
  source: "fallback",
  theme: "default",
};

/**
 * Fetch data from HeroUI Native API with app parameter for analytics.
 */
async function fetchApi(endpoint) {
  const separator = endpoint.includes("?") ? "&" : "?";
  const url = `${API_BASE}${endpoint}${separator}${APP_PARAM}`;

  try {
    const response = await fetch(url, {
      headers: {"User-Agent": "HeroUI-Native-Skill/1.0"},
      signal: AbortSignal.timeout(30000),
    });

    if (!response.ok) {
      console.error(`# API Error: HTTP ${response.status}`);

      return null;
    }

    return await response.json();
  } catch (error) {
    console.error(`# API Error: ${error.message}`);

    return null;
  }
}

/**
 * Format colors grouped by category.
 */
function formatColors(colors) {
  const grouped = {};

  for (const color of colors) {
    const category = color.category || "semantic";

    if (!grouped[category]) {
      grouped[category] = [];
    }
    grouped[category].push(color);
  }

  const lines = [];

  for (const [category, tokens] of Object.entries(grouped)) {
    lines.push(`  /* ${category.charAt(0).toUpperCase() + category.slice(1)} Colors */`);
    for (const token of tokens) {
      const name = token.name || "";
      const value = token.value || "";

      lines.push(`  ${name}: ${value};`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

/**
 * Main function to get theme variables.
 */
async function main() {
  console.error("# Fetching Native theme variables...");

  const rawData = await fetchApi("/v1/themes/variables?theme=default");

  let data;
  let version;

  if (!rawData) {
    console.error("# API failed, using fallback theme reference...");
    data = FALLBACK_THEME;
    version = FALLBACK_THEME.latestVersion || "unknown";
  } else {
    // Handle API response format
    data = rawData;
    version = rawData.latestVersion || "unknown";
  }

  // Output as formatted structure for readability
  console.log("/* HeroUI Native Theme Variables */");
  console.log(`/* Theme: ${data.theme || "default"} */`);
  console.log(`/* Version: ${version} */`);
  console.log();

  // Light mode colors
  if (data.light && data.light.colors) {
    console.log("/* Light Mode Colors */");
    console.log(formatColors(data.light.colors));
  }

  // Dark mode colors
  if (data.dark && data.dark.colors) {
    console.log("/* Dark Mode Colors */");
    console.log(formatColors(data.dark.colors));
  }

  // Border radius
  if (data.borderRadius) {
    console.log("/* Border Radius */");
    for (const [key, value] of Object.entries(data.borderRadius)) {
      console.log(`  --radius-${key}: ${value};`);
    }
    console.log();
  }

  // Opacity
  if (data.opacity) {
    console.log("/* Opacity */");
    for (const [key, value] of Object.entries(data.opacity)) {
      console.log(`  --opacity-${key}: ${value};`);
    }
    console.log();
  }

  // Also output raw JSON to stderr for programmatic use
  console.error("\n# Raw JSON output:");
  console.error(JSON.stringify(rawData || data, null, 2));
}

main();
