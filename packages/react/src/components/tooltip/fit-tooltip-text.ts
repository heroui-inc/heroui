/** Fit a text tooltip to its longest wrapped line, including the usual paragraph and arrow. */
export function fitTooltipText(tooltip: HTMLElement | null) {
  if (!tooltip) return;

  const doc = tooltip.ownerDocument;
  const range = doc.createRange();
  const view = doc.defaultView;

  if (!view || !range.getClientRects) return;

  const fit = () => {
    tooltip.style.removeProperty("--tooltip-text-width");

    // Exclude the positioned arrow. For a plain paragraph, measure its inline
    // contents rather than its full-width block box.
    const nodes = Array.from(tooltip.childNodes).filter((node) =>
      node.nodeType === Node.TEXT_NODE
        ? node.textContent?.trim()
        : !(node instanceof Element && node.matches('[data-slot="tooltip-arrow"]')),
    );
    const first = nodes.at(0);
    const last = nodes.at(-1);

    if (!first || !last) return;
    if (
      first === last &&
      first instanceof Element &&
      first.matches("p, div") &&
      !first.attributes.length
    ) {
      range.selectNodeContents(first);
    } else {
      range.setStartBefore(first);
      range.setEndAfter(last);
    }
    if (range.getClientRects().length < 2) return;
    const style = view.getComputedStyle(tooltip);
    const width = parseFloat(style.width);
    // Range rectangles include the overlay's enter transform. CSS widths do not.
    const scale = tooltip.getBoundingClientRect().width / width;
    const inset = [
      style.paddingLeft,
      style.paddingRight,
      style.borderLeftWidth,
      style.borderRightWidth,
    ].reduce((sum, value) => sum + parseFloat(value), 0);
    const fitted = Math.ceil(range.getBoundingClientRect().width / scale + inset);

    if (fitted < width) tooltip.style.setProperty("--tooltip-text-width", `${fitted}px`);
  };

  fit();
  const resize = new ResizeObserver(fit);
  const mutations = new MutationObserver(fit);

  resize.observe(tooltip);
  mutations.observe(tooltip, {characterData: true, childList: true, subtree: true});
  view.addEventListener("resize", fit);
  doc.fonts?.addEventListener("loadingdone", fit);

  return () => {
    resize.disconnect();
    mutations.disconnect();
    view.removeEventListener("resize", fit);
    doc.fonts?.removeEventListener("loadingdone", fit);
    tooltip.style.removeProperty("--tooltip-text-width");
  };
}
