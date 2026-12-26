/**
 * Lowest contrast an empty secondary control may have against its backdrop. The look is
 * deliberately quiet, so this guards visibility and is below the 3:1 of WCAG 1.4.11.
 */
export const SECONDARY_FILL_CONTRAST = {dark: 1.6, light: 1.3} as const;

/** Every background the default theme puts a control on. */
export const BACKDROPS = [
  "--background",
  "--surface",
  "--surface-secondary",
  "--surface-tertiary",
  "--overlay",
] as const;

/** Paint colors on top of each other and read back the resulting sRGB pixel. */
const flatten = (...layers: string[]) => {
  const context = document
    .createElement("canvas")
    .getContext("2d", {colorSpace: "srgb", willReadFrequently: true})!;

  for (const layer of layers) {
    context.fillStyle = layer;
    context.fillRect(0, 0, 1, 1);
  }

  return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
};

const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map((channel) => {
    const value = channel / 255;

    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Contrast between a control's own fill, which may be translucent, and its backdrop. */
export const fillContrast = (control: Element, backdrop: Element) => {
  const behind = getComputedStyle(backdrop).backgroundColor;

  const fill = luminance(flatten(behind, getComputedStyle(control).backgroundColor));
  const base = luminance(flatten(behind));

  return (Math.max(fill, base) + 0.05) / (Math.min(fill, base) + 0.05);
};
