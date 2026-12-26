/** WCAG 2.2 SC 1.4.11: minimum contrast for the parts that identify a control. */
export const NON_TEXT_CONTRAST = 3;

/** Every background the default theme puts a control on. */
export const BACKDROPS = [
  "--background",
  "--surface",
  "--surface-secondary",
  "--surface-tertiary",
  "--overlay",
] as const;

/** Whether an element draws any visible shadow; Tailwind leaves transparent layers behind. */
export const hasShadow = (element: Element) =>
  /rgb|lab|lch|color/.test(getComputedStyle(element).boxShadow.replaceAll("rgba(0, 0, 0, 0)", ""));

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

/**
 * Contrast between a control's border and the backdrop around it. The border is
 * translucent and paints over the control's own fill, so all three are composited.
 */
export const borderContrast = (control: Element, backdrop: Element) => {
  const {backgroundColor, borderTopColor} = getComputedStyle(control);
  const behind = getComputedStyle(backdrop).backgroundColor;

  const edge = luminance(flatten(behind, backgroundColor, borderTopColor));
  const base = luminance(flatten(behind));

  return (Math.max(edge, base) + 0.05) / (Math.min(edge, base) + 0.05);
};
