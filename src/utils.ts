export interface CurrencyOptions {
  exchangeRate: number;
  targetCurrencyPrefix: string;
  initialCurrencyPrefix: string;
  currencyRegex: RegExp;
}

const originalValues = new Map<Node, string>();

export function escapeRegExp(stringToGoIntoTheRegex: string): string {
  return stringToGoIntoTheRegex.replace(/[-\/\\^$*+?.()|[\]{}]/g, "\\$&");
}

function isExcluded(node: Node): boolean {
  if (node.nodeType !== Node.ELEMENT_NODE) return false;
  const element = node as HTMLElement;
  const excludedTags = [
    "STYLE",
    "SCRIPT",
    "NOSCRIPT",
    "IFRAME",
    "OBJECT",
    "INPUT",
    "TEXTAREA",
    "SVG",
    "EMBED",
  ];
  return excludedTags.includes(element.tagName);
}

function formatCurrencyText(match: string, currencyOptions: CurrencyOptions): string {
  const valueStr = match.replace(currencyOptions.initialCurrencyPrefix, "").replace(/[^0-9.]/g, "");
  const value = parseFloat(valueStr);
  if (isNaN(value)) return match;

  const convertedValue = (value * currencyOptions.exchangeRate).toFixed(2);
  const formattedValue = parseFloat(convertedValue).toLocaleString("en-US", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });
  return `🞸${currencyOptions.targetCurrencyPrefix} ${formattedValue} `;
}

export function replaceTextContent(
  node: Node,
  currencyOptions: CurrencyOptions,
  count: number = 0,
): void {
  if (count > 1000) {
    return;
  }

  if (node.nodeType === Node.ELEMENT_NODE || node.nodeType === Node.DOCUMENT_NODE) {
    if (isExcluded(node)) {
      return;
    }
    node.childNodes.forEach((child) => {
      replaceTextContent(child, currencyOptions, count + 1);
    });
  }

  if (node.nodeType === Node.TEXT_NODE && node.nodeValue) {
    const newValue = node.nodeValue.replace(currencyOptions.currencyRegex, (match) => {
      if (!originalValues.has(node)) {
        originalValues.set(node, match);
      }
      return formatCurrencyText(match, currencyOptions);
    });
    node.nodeValue = newValue;
  }
}

export function revertChanges(): void {
  console.log("Reverting changes");
  originalValues.forEach((text, node) => {
    if (node.nodeValue) {
      // Adjusted regex to be more permissive than [A-Z]{3} to handle symbols
      node.nodeValue = node.nodeValue.replace(/🞸.*? [0-9]+(?:,[0-9]{1,3})*\.?[0-9]*/, text);
    }
  });
  originalValues.clear();
}
