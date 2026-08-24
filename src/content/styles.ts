const STYLE_ELEMENT_ID = "exchangeit-styles";

const STYLESHEET_CSS = `
[data-exchangeit="1"] {
  font-variant-numeric: tabular-nums;
  border-bottom: 1px dotted currentColor;
  text-underline-offset: 2px;
}

[data-exchangeit="1"]:has(> div, > p) {
  display: inline-flex;
  align-items: baseline;
}

[data-exchangeit="1"][data-exchangeit-tooltip-value],
[data-exchangeit="1"][title] {
  cursor: help;
}
`.trim();

export function ensureContentStyles(doc: Document = document): void {
  if (doc.getElementById(STYLE_ELEMENT_ID)) {
    return;
  }
  const style = doc.createElement("style");
  style.id = STYLE_ELEMENT_ID;
  style.textContent = STYLESHEET_CSS;
  const target = doc.head || doc.documentElement;
  target?.appendChild(style);
}

export function removeContentStyles(doc: Document = document): void {
  doc.getElementById(STYLE_ELEMENT_ID)?.remove();
}
