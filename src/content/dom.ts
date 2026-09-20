import type { DisplayMode } from "../shared/types";
import {
  formatConvertedAmounts,
  formatTooltipAmounts,
  parsePriceMatch,
} from "./parser";

export interface ConversionConfig {
  exchangeRate: number;
  initialCurrency: string;
  targetCurrency: string;
  displayMode: DisplayMode;
  matchTokens: string[];
  currencyRegex: RegExp;
  splitElementPrices: boolean;
  showHoverTooltip: boolean;
  customTooltip: boolean;
}

type ConversionRecord =
  | {
      type: "text";
      originalNode: Text;
      insertedNodes: Node[];
    }
  | {
      type: "split";
      container: Element;
      originalChildren: Node[];
      wrapperSpan: HTMLSpanElement;
    }
  | {
      type: "slice";
      parent: Element;
      originalNodes: Node[];
      wrapperSpan: HTMLSpanElement;
    };

const EXCLUDED_TAGS = new Set([
  "STYLE",
  "SCRIPT",
  "NOSCRIPT",
  "IFRAME",
  "OBJECT",
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "OPTION",
  "SVG",
  "EMBED",
  "CANVAS",
  "CODE",
  "PRE",
  "KBD",
  "HEAD",
  "TITLE",
  "META",
  "LINK",
]);

const INTERACTIVE_OR_BLOCK_SELECTOR =
  "a, button, input, select, textarea, form, table, ul, ol, h1, h2, h3, h4, h5, h6, [data-exchangeit='1']";

const NON_SPLIT_CONTAINER_TAGS = new Set([
  "HTML",
  "BODY",
  "MAIN",
  "SECTION",
  "ARTICLE",
  "HEADER",
  "FOOTER",
  "NAV",
  "ASIDE",
  "FORM",
  "TABLE",
  "TBODY",
  "THEAD",
  "TR",
  "UL",
  "OL",
]);

const INLINE_SLICE_TAGS = new Set([
  "SPAN",
  "SUP",
  "SUB",
  "SMALL",
  "STRONG",
  "EM",
  "B",
  "I",
  "S",
  "DEL",
  "INS",
]);

const conversionRecords: ConversionRecord[] = [];

function isEditableElement(el: Element): boolean {
  if ((el as HTMLElement).isContentEditable) return true;
  const attr = el.getAttribute("contenteditable");
  return attr !== null && attr.toLowerCase() !== "false";
}

export function isExcludedNode(node: Node): boolean {
  let current: Node | null = node;
  while (current) {
    if (current.nodeType === Node.ELEMENT_NODE) {
      const el = current as Element;
      if (EXCLUDED_TAGS.has(el.tagName)) return true;
      if (el.getAttribute("data-exchangeit") === "1") return true;
      if (isEditableElement(el)) return true;
    }
    current = current.parentNode;
  }
  return false;
}

function createConvertedSpan(
  doc: Document,
  originalText: string,
  convertedText: string,
  parsedAmounts: number[],
  config: ConversionConfig,
  isSplit = false,
  originalNodes?: Node[],
): HTMLSpanElement {
  const span = doc.createElement("span");
  span.setAttribute("data-exchangeit", "1");
  if (isSplit) {
    span.setAttribute("data-exchangeit-split", "1");
  }
  span.setAttribute("data-exchangeit-original", originalText);

  if (config.displayMode === "tooltip") {
    const tooltipText = formatTooltipAmounts(
      parsedAmounts.map((a) => a * config.exchangeRate),
      config.targetCurrency,
    );
    if (config.customTooltip) {
      span.setAttribute("data-exchangeit-tooltip-value", tooltipText);
      span.setAttribute("tabindex", "0");
    } else {
      span.setAttribute("title", tooltipText);
    }
    if (!originalNodes) {
      span.textContent = originalText;
    }
    return span;
  }

  if (config.showHoverTooltip) {
    const tooltipText = formatTooltipAmounts(
      parsedAmounts,
      config.initialCurrency,
    );
    if (config.customTooltip) {
      span.setAttribute("data-exchangeit-tooltip-value", tooltipText);
      span.setAttribute("tabindex", "0");
    } else {
      span.setAttribute("title", tooltipText);
    }
  }
  span.textContent = convertedText;
  return span;
}

const FRACTION_CLASS_HINT =
  /(?:^|[-_\s])(cent|cents|fraction|decimal|subprice|minor|pence|paise)(?:$|[-_\s])/i;

function isFractionalCentsElement(el: Element): boolean {
  if (el.tagName === "SUP") return true;
  if (typeof el.className === "string" && FRACTION_CLASS_HINT.test(el.className)) {
    return true;
  }
  const testId = el.getAttribute("data-testid");
  return Boolean(testId && FRACTION_CLASS_HINT.test(testId));
}

function inferDecimalSeparator(prevText: string): "." | "," | null {
  const trimmed = prevText.trimEnd();
  if (!/\d$/.test(trimmed)) {
    return null;
  }
  const numMatch = trimmed.match(/\d[\d., \u00A0\u2009\u202F]*$/);
  if (!numMatch) {
    return ".";
  }
  const num = numMatch[0].replace(/[ \u00A0\u2009\u202F]/g, "");
  const hasDot = num.includes(".");
  const hasComma = num.includes(",");

  if (hasDot && hasComma) {
    return null;
  }
  if (hasDot) {
    return /^\d{1,3}(?:\.\d{3})+$/.test(num) ? "," : null;
  }
  if (hasComma) {
    if (
      /^\d{1,3}(?:,\d{3})+$/.test(num) ||
      /^\d{1,2}(?:,\d{2})+,\d{3}$/.test(num)
    ) {
      return ".";
    }
    return null;
  }
  return ".";
}

function collectRawVisibleText(node: Node, includeAriaHidden: boolean): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.nodeValue ?? "";
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return "";
  }
  const el = node as Element;
  if (EXCLUDED_TAGS.has(el.tagName)) {
    return "";
  }
  if (!includeAriaHidden && el.getAttribute("aria-hidden") === "true") {
    return "";
  }
  let text = "";
  for (const child of Array.from(el.childNodes)) {
    text += collectRawVisibleText(child, includeAriaHidden);
  }
  return text;
}

function appendNodePriceText(
  node: Node,
  includeAriaHidden: boolean,
  state: { text: string },
): void {
  if (node.nodeType === Node.TEXT_NODE) {
    state.text += node.nodeValue ?? "";
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return;
  }
  const el = node as Element;
  if (EXCLUDED_TAGS.has(el.tagName)) {
    return;
  }
  if (!includeAriaHidden && el.getAttribute("aria-hidden") === "true") {
    return;
  }

  if (isFractionalCentsElement(el)) {
    const inner = collectRawVisibleText(el, includeAriaHidden).trim();
    if (/^\d{2}$/.test(inner)) {
      const sep = inferDecimalSeparator(state.text);
      if (sep) {
        state.text = state.text.trimEnd() + sep + inner;
        return;
      }
    }
  }

  for (const child of Array.from(el.childNodes)) {
    appendNodePriceText(child, includeAriaHidden, state);
  }
}

function collectNodesPriceText(
  nodes: Node[],
  includeAriaHidden: boolean,
): string {
  const state = { text: "" };
  for (const node of nodes) {
    appendNodePriceText(node, includeAriaHidden, state);
  }
  return state.text;
}

function tryConvertSplitElement(
  element: Element,
  config: ConversionConfig,
): boolean {
  if (
    EXCLUDED_TAGS.has(element.tagName) ||
    NON_SPLIT_CONTAINER_TAGS.has(element.tagName)
  ) {
    return false;
  }
  if (element.getAttribute("data-exchangeit") === "1") return false;
  if (isEditableElement(element)) return false;
  if (element.childNodes.length < 2) return false;

  const descendantCount = element.querySelectorAll("*").length;
  if (descendantCount > 8) {
    return false;
  }

  if (element.querySelector(INTERACTIVE_OR_BLOCK_SELECTOR)) {
    return false;
  }

  const includeAriaHidden = element.getAttribute("aria-hidden") === "true";
  const visibleNonEmptyChildren = Array.from(element.childNodes).filter(
    (child) => collectRawVisibleText(child, includeAriaHidden).trim().length > 0,
  );
  if (
    visibleNonEmptyChildren.length === 1 &&
    visibleNonEmptyChildren[0].nodeType === Node.ELEMENT_NODE
  ) {
    return false;
  }

  const rawVisible = collectNodesPriceText(
    Array.from(element.childNodes),
    includeAriaHidden,
  );
  const compact = rawVisible.replace(/\s+/g, "").trim();
  const spaced = rawVisible.replace(/\s+/g, " ").trim();

  if (!compact || compact.length > 32) {
    return false;
  }

  const findFullMatch = (candidate: string): string | null => {
    const regex = new RegExp(config.currencyRegex.source, "g");
    const matches = candidate.match(regex);
    if (!matches || matches.length !== 1) return null;
    return matches[0] === candidate ? matches[0] : null;
  };

  const matchedText = findFullMatch(spaced) ?? findFullMatch(compact);
  if (!matchedText) {
    return false;
  }

  const walker = element.ownerDocument.createTreeWalker(
    element,
    NodeFilter.SHOW_TEXT,
  );
  let nonEmptyTextNodes = 0;
  let currentText = walker.nextNode();
  while (currentText) {
    const val = (currentText.nodeValue ?? "").trim();
    if (val) {
      nonEmptyTextNodes += 1;
      const singleRegex = new RegExp(config.currencyRegex.source, "g");
      const singleMatches = val.match(singleRegex);
      if (
        singleMatches &&
        singleMatches.some((m) => m.length >= matchedText.length)
      ) {
        return false;
      }
    }
    currentText = walker.nextNode();
  }

  if (nonEmptyTextNodes < 2) {
    return false;
  }

  const parsedAmounts = parsePriceMatch(matchedText, config.matchTokens);
  if (!parsedAmounts) {
    return false;
  }

  const convertedText = formatConvertedAmounts(
    parsedAmounts,
    config.exchangeRate,
    config.targetCurrency,
  );
  const originalChildren = Array.from(element.childNodes);
  const wrapperSpan = createConvertedSpan(
    element.ownerDocument,
    spaced || matchedText,
    convertedText,
    parsedAmounts,
    config,
    true,
    config.displayMode === "tooltip" ? originalChildren : undefined,
  );

  if (config.displayMode === "tooltip") {
    wrapperSpan.append(...originalChildren);
  }
  element.replaceChildren(wrapperSpan);
  conversionRecords.push({
    type: "split",
    container: element,
    originalChildren,
    wrapperSpan,
  });
  return true;
}

function isEligibleSliceNode(node: Node, allowAriaHidden: boolean): boolean {
  if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.COMMENT_NODE) {
    return true;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return false;
  }
  const el = node as Element;
  if (!INLINE_SLICE_TAGS.has(el.tagName)) {
    return false;
  }
  if (el.getAttribute("data-exchangeit") === "1" || isEditableElement(el)) {
    return false;
  }
  if (!allowAriaHidden && el.getAttribute("aria-hidden") === "true") {
    return false;
  }
  if (el.querySelector(INTERACTIVE_OR_BLOCK_SELECTOR)) {
    return false;
  }
  return true;
}

function tryConvertAdjacentSplitSiblings(
  element: Element,
  config: ConversionConfig,
): number {
  if (
    EXCLUDED_TAGS.has(element.tagName) ||
    element.getAttribute("data-exchangeit") === "1" ||
    isEditableElement(element) ||
    element.childNodes.length < 2
  ) {
    return 0;
  }

  const allowAriaHidden = element.getAttribute("aria-hidden") === "true";
  const children = Array.from(element.childNodes);
  let convertedCount = 0;
  let i = 0;

  while (i < children.length) {
    const startNode = children[i];
    if (!isEligibleSliceNode(startNode, allowAriaHidden)) {
      i += 1;
      continue;
    }

    const startText =
      startNode.nodeType === Node.COMMENT_NODE
        ? ""
        : (startNode.textContent ?? "").trim();
    const startsWithToken =
      Boolean(startText) &&
      config.matchTokens.some((tok) => startText.startsWith(tok));

    if (!startsWithToken) {
      i += 1;
      continue;
    }

    let bestEnd = -1;
    let bestMatchedText = "";
    let bestSpacedText = "";
    let nonEmptyCount = 0;

    for (let j = i; j < children.length && nonEmptyCount < 5; j += 1) {
      const node = children[j];
      if (!isEligibleSliceNode(node, allowAriaHidden)) {
        break;
      }
      const nodeTrimmed =
        node.nodeType === Node.COMMENT_NODE
          ? ""
          : (node.textContent ?? "").trim();
      if (nodeTrimmed) {
        nonEmptyCount += 1;
      }
      if (nonEmptyCount < 2 || !nodeTrimmed) {
        continue;
      }

      const slice = children.slice(i, j + 1);
      const rawJoined = collectNodesPriceText(slice, allowAriaHidden);
      const spaced = rawJoined.replace(/\s+/g, " ").trim();
      const compact = rawJoined.replace(/\s+/g, "").trim();

      if (compact.length > 32) {
        break;
      }

      const findFull = (candidate: string): string | null => {
        const regex = new RegExp(config.currencyRegex.source, "g");
        const matches = candidate.match(regex);
        if (!matches || matches.length !== 1) return null;
        return matches[0] === candidate ? matches[0] : null;
      };

      const matched = findFull(spaced) ?? findFull(compact);
      if (matched) {
        bestEnd = j;
        bestMatchedText = matched;
        bestSpacedText = spaced;
      }
    }

    if (bestEnd > i && bestMatchedText) {
      const sliceNodes = children.slice(i, bestEnd + 1);
      const parsedAmounts = parsePriceMatch(bestMatchedText, config.matchTokens);
      if (parsedAmounts) {
        const convertedText = formatConvertedAmounts(
          parsedAmounts,
          config.exchangeRate,
          config.targetCurrency,
        );
        const wrapperSpan = createConvertedSpan(
          element.ownerDocument,
          bestSpacedText || bestMatchedText,
          convertedText,
          parsedAmounts,
          config,
          true,
          config.displayMode === "tooltip" ? sliceNodes : undefined,
        );
        element.insertBefore(wrapperSpan, sliceNodes[0]);
        if (config.displayMode === "tooltip") {
          wrapperSpan.append(...sliceNodes);
        } else {
          for (const node of sliceNodes) {
            element.removeChild(node);
          }
        }
        conversionRecords.push({
          type: "slice",
          parent: element,
          originalNodes: sliceNodes,
          wrapperSpan,
        });
        convertedCount += 1;
        i = bestEnd + 1;
        continue;
      }
    }

    i += 1;
  }

  return convertedCount;
}

function tryConvertTextNode(
  textNode: Text,
  config: ConversionConfig,
): boolean {
  const rawValue = textNode.nodeValue;
  if (!rawValue || !textNode.parentNode) return false;

  const regex = new RegExp(config.currencyRegex.source, "g");
  const matches = Array.from(rawValue.matchAll(regex));
  if (matches.length === 0) return false;

  const doc = textNode.ownerDocument;
  const fragment = doc.createDocumentFragment();
  const insertedNodes: Node[] = [];
  let cursor = 0;
  let convertedAny = false;

  for (const match of matches) {
    const matchText = match[0];
    const startIndex = match.index ?? 0;

    if (startIndex > cursor) {
      const beforeNode = doc.createTextNode(rawValue.slice(cursor, startIndex));
      fragment.appendChild(beforeNode);
      insertedNodes.push(beforeNode);
    }

    const parsedAmounts = parsePriceMatch(matchText, config.matchTokens);
    if (parsedAmounts) {
      const converted = formatConvertedAmounts(
        parsedAmounts,
        config.exchangeRate,
        config.targetCurrency,
      );
      const span = createConvertedSpan(
        doc,
        matchText,
        converted,
        parsedAmounts,
        config,
        false,
      );
      fragment.appendChild(span);
      insertedNodes.push(span);
      convertedAny = true;
    } else {
      const fallbackText = doc.createTextNode(matchText);
      fragment.appendChild(fallbackText);
      insertedNodes.push(fallbackText);
    }

    cursor = startIndex + matchText.length;
  }

  if (!convertedAny) {
    return false;
  }

  if (cursor < rawValue.length) {
    const tailNode = doc.createTextNode(rawValue.slice(cursor));
    fragment.appendChild(tailNode);
    insertedNodes.push(tailNode);
  }

  textNode.parentNode.replaceChild(fragment, textNode);
  conversionRecords.push({
    type: "text",
    originalNode: textNode,
    insertedNodes,
  });
  return true;
}

export function convertSubtree(
  root: Node,
  config: ConversionConfig,
  depth = 0,
): number {
  if (depth > 500 || isExcludedNode(root)) {
    return 0;
  }

  if (root.nodeType === Node.TEXT_NODE) {
    return tryConvertTextNode(root as Text, config) ? 1 : 0;
  }

  if (
    root.nodeType === Node.ELEMENT_NODE ||
    root.nodeType === Node.DOCUMENT_NODE
  ) {
    if (
      root.nodeType === Node.ELEMENT_NODE &&
      config.splitElementPrices &&
      tryConvertSplitElement(root as Element, config)
    ) {
      return 1;
    }

    let count = 0;
    if (root.nodeType === Node.ELEMENT_NODE && config.splitElementPrices) {
      count += tryConvertAdjacentSplitSiblings(root as Element, config);
    }

    const children = Array.from(root.childNodes);
    for (const child of children) {
      count += convertSubtree(child, config, depth + 1);
    }
    return count;
  }

  return 0;
}

export function revertAllConversions(): void {
  while (conversionRecords.length > 0) {
    const record = conversionRecords.pop();
    if (!record) continue;

    if (record.type === "split") {
      if (
        record.container.isConnected ||
        record.wrapperSpan.parentNode === record.container
      ) {
        record.container.replaceChildren(...record.originalChildren);
      }
      continue;
    }

    if (record.type === "slice") {
      if (record.wrapperSpan.parentNode === record.parent) {
        for (const original of record.originalNodes) {
          record.parent.insertBefore(original, record.wrapperSpan);
        }
        record.parent.removeChild(record.wrapperSpan);
      }
      continue;
    }

    const firstConnected = record.insertedNodes.find((n) => n.parentNode !== null);
    const parent = firstConnected?.parentNode;
    if (parent && firstConnected) {
      parent.insertBefore(record.originalNode, firstConnected);
    }
    for (const node of record.insertedNodes) {
      if (node.parentNode) {
        node.parentNode.removeChild(node);
      }
    }
  }
}

export function getActiveConversionCount(): number {
  return conversionRecords.length;
}
