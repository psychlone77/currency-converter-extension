const originalValues = new Map();

function escapeRegExp(stringToGoIntoTheRegex) {
    return stringToGoIntoTheRegex.replace(/[-\/\\^$*+?.()|[\]{}]/g, "\\$&");
}

function isExcluded(node) {
    const excludedTags = ["STYLE", "SCRIPT", "NOSCRIPT", "IFRAME", "OBJECT", "INPUT", "TEXTAREA", "SVG", "EMBED"];
    return excludedTags.includes(node.tagName);
}

function isCurrencyElement(node) {
    // Define criteria to identify currency elements (e.g., class names, attributes)
    const currencyKeywords = ["price", "currency", "amount"];
    const regex = new RegExp(currencyKeywords.join("|"), "i");
    return Array.from(node.classList).some(cls => regex.test(cls)) || node.hasAttribute("data-currency");
}

function formatCurrencyText(match, currencyOptions) {
    const value = parseFloat(match.replace(currencyOptions.initialCurrencyPrefix, "").replace(/[^0-9.]/g, "")); // Extract numeric value
    const convertedValue = (value * currencyOptions.exchangeRate).toFixed(2); // Multiply by exchange rate and format to 2 decimal places
    const formattedValue = parseFloat(convertedValue).toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 }); // Convert to locale string
    return `🞸${currencyOptions.targetCurrencyPrefix} ${formattedValue}`; // Replace with target currency prefix and converted value
}

function replaceTextContent(node, currencyOptions, count=0) {
    // Prevent long recursion which can slow down the browser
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
        // Identify currency elements based on class or other criteria
        // if (isCurrencyElement(node)) {
        //     console.log("Currency element found", node);
        //     // Gather text from child elements
        //     let combinedText = "";
        //     node.childNodes.forEach((child) => {
        //         if (child.nodeType === Node.ELEMENT_NODE && child.getAttribute("aria-hidden") !== "true") {
        //             combinedText += child.textContent.trim();
        //         }
        //     });

        //     console.log("Combined text", combinedText);

        //     // Replace combined text if it matches the currency regex
        //     if (combinedText.match(currencyOptions.currencyRegex)) {
        //         // Replace the text content of the parent node
        //         console.log("Replacing text content");
        //         node.innerText = combinedText.replace(currencyOptions.currencyRegex, (match) => {
        //             if (!originalValues.has(node)) {
        //                 originalValues.set(node, match);
        //             }
        //             const convertedText = formatCurrencyText(match, currencyOptions);
        //             console.log("Converted text", convertedText);
        //             // appendConvertedPrice(node, convertedText);
        //             return convertedText; // Keep the original match in the text content
        //         });
        //     }
        // }
    }

    if (node.nodeType === Node.TEXT_NODE) {
        node.nodeValue = node.nodeValue.replace(currencyOptions.currencyRegex, (match) => {
            if (!originalValues.has(node)) {
                originalValues.set(node, match);
            }
            return formatCurrencyText(match, currencyOptions);
        });
        return node.nodeValue;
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
