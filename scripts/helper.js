const originalValues = new Map();

function escapeRegExp(stringToGoIntoTheRegex) {
    return stringToGoIntoTheRegex.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
}

function isExcluded(node) {
    const excludedTags = ["STYLE", "SCRIPT", "NOSCRIPT", "IFRAME", "OBJECT", "INPUT", "TEXTAREA", "SVG", "EMBED"];
    return excludedTags.includes(node.tagName);
}

function formatCurrencyText(match, currencyOptions) {
    const value = parseFloat(match.replace(currencyOptions.initialCurrencyPrefix, "").replace(/[^0-9.]/g, "")); // Extract numeric value
    const convertedValue = (value * currencyOptions.exchangeRate).toFixed(2); // Multiply by exchange rate and format to 2 decimal places
    const formattedValue = parseFloat(convertedValue).toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 }); // Convert to locale string
    return `🞸${currencyOptions.targetCurrencyPrefix} ${formattedValue}`; // Replace with target currency prefix and converted value
}

function replaceTextContent(node, currencyOptions, count) {
    // prevent long recursion which can slow down the browser
    if (count > 1000) {
        return;
    }
    if (node.nodeType == Node.ELEMENT_NODE || node.nodeType == Node.DOCUMENT_NODE) {
        if (isExcluded(node)) {
            return;
        }
        node.childNodes.forEach((child) => replaceTextContent(child, currencyOptions, count + 1));
    }
    if (node.nodeType === Node.TEXT_NODE) {
        node.nodeValue = node.nodeValue.replace(currencyOptions.currencyRegex, (match) => {
            console.log("Match", match, currencyOptions.currencyRegex, currencyOptions.initialCurrencyPrefix);
            if (!originalValues.has(node)) {
                originalValues.set(node, match);
            }
            return formatCurrencyText(match, currencyOptions);
        });
    }
}

function revertChanges() {
    console.log("Reverting changes");
    console.log("Original values", originalValues);
    originalValues.forEach((text, node) => {
        node.nodeValue = node.nodeValue.replace(/🞸[A-Z]{3} [0-9]+(?:,[0-9]{1,3})*.?[0-9]*/, text);
    });
    originalValues.clear();
}
