let exchangeRate = 0;

function replaceTextContent(node, currencyRegex, exchangeRate, targetCurrencyPrefix, initialCurrencyPrefix, count) {
    if (count > 1000) {
        return;
    }
    if (node.nodeType === Node.TEXT_NODE) {
        node.textContent = node.textContent.replace(currencyRegex, (match) => {
            console.log("Match", match, initialCurrencyPrefix);
            const value = parseFloat(match.replace(initialCurrencyPrefix, "").replace(/[^0-9.]/g, "")); // Extract numeric value
            const convertedValue = (value * exchangeRate).toFixed(2); // Multiply by exchange rate and format to 2 decimal places
            const formattedValue = parseFloat(convertedValue).toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 }); // Convert to locale string
            return `🞸${targetCurrencyPrefix} ${formattedValue}`; // Replace with target currency prefix and converted value
        });
    } else {
        node.childNodes.forEach((child) =>
            replaceTextContent(child, currencyRegex, exchangeRate, targetCurrencyPrefix, initialCurrencyPrefix, count + 1)
        );
    }
}

chrome.storage.local.get("extensionEnabled").then((data) => {
    if (data.extensionEnabled) {
        chrome.storage.sync.get("targetCurrency").then(async (data) => {
            const targetCurrency = data.targetCurrency;
            const { initialCurrency } = await chrome.storage.local.get("initialCurrency");
            const { initialCurrencyPrefix } = await chrome.storage.local.get("initialCurrencyPrefix");
            console.log("Initial currency prefix", initialCurrencyPrefix);
            console.log("Initial currency", initialCurrency, initialCurrencyPrefix);
            const options = { style: "currency", currency: initialCurrency };

            const initialCurrencySymbol = new Intl.NumberFormat("en-US", {
                style: "currency",
                currency: initialCurrency,
            })
                .formatToParts(1)
                .find((part) => part.type === "currency").value;

            exchangeRate = await chrome.runtime.sendMessage({
                type: "getExchangeRate",
                targetCurrency,
                initialCurrency,
            });
            console.log("Exchange rate", exchangeRate);
            let currencyRegex = "";
            if (initialCurrencyPrefix) {
                currencyRegex = new RegExp(`${initialCurrencyPrefix}\\s?[0-9]+.?[0-9]*`, "g"); // Create regex dynamically
            } else {
                currencyRegex = new RegExp(`\\${initialCurrencySymbol}\s?[0-9]+.?[0-9]*`, "g"); // Create regex dynamically
            }
            console.log("Currency regex", currencyRegex);
            replaceTextContent(document.body, currencyRegex, exchangeRate, targetCurrency, initialCurrencyPrefix, 0);
            const observer = new MutationObserver((mutationList, observer) => {
                console.log("Mutation", mutationList);
                for (const mutation of mutationList) {
                    if (mutation.target.parentNode && mutation.target.parentNode.tagName.toLowerCase() === 'input') {
                        continue; // Skip input fields
                    }
                    replaceTextContent(mutation.target, currencyRegex, exchangeRate, targetCurrency, initialCurrencyPrefix, 0);
                }
                // replaceTextContent(document.body, currencyRegex, exchangeRate, targetCurrency, initialCurrencyPrefix, 0);
                // observer.disconnect();
            });

            // call `observe()`, passing it the element to observe, and the options object
            observer.observe(document.body, {
                subtree: true,
                childList: true,
                attributes: true,
            });
        });
    }
});
