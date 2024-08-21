chrome.storage.local.get("extensionEnabled").then((data) => {
    if (data.extensionEnabled) {
        chrome.storage.sync.get("targetCurrency").then(async (data) => {
            const targetCurrency = data.targetCurrency;
            const { initialCurrency } = await chrome.storage.local.get("initialCurrency");
            const { initialCurrencyPrefix } = await chrome.storage.local.get("initialCurrencyPrefix");
            console.log("Initial currency prefix", initialCurrencyPrefix);
            console.log("Initial currency", initialCurrency, initialCurrencyPrefix);

            const initialCurrencySymbol = new Intl.NumberFormat("en-US", {
                style: "currency",
                currency: initialCurrency,
            })
                .formatToParts(1)
                .find((part) => part.type === "currency").value;
            let exchangeRate = 0;
            exchangeRate = await chrome.runtime.sendMessage({
                type: "getExchangeRate",
                targetCurrency,
                initialCurrency,
            });
            console.log("Exchange rate", exchangeRate);
            let tempString;
            if (initialCurrencyPrefix) {
                tempString = escapeRegExp(initialCurrencyPrefix);
            } else {
                tempString = escapeRegExp(initialCurrencySymbol);
            }
            const currencyRegex = new RegExp(`${tempString}\\s?[0-9]+.?[0-9]*`, "g"); // Create regex dynamically
            console.log("Currency regex", currencyRegex);
            const currencyOptions = {
                exchangeRate,
                "targetCurrencyPrefix": targetCurrency,
                initialCurrencyPrefix,
                currencyRegex,
            };
            replaceTextContent(document.body, currencyOptions, 0);
            let timeout;
            const observer = new MutationObserver((mutationList, observer) => {
                clearTimeout(timeout);
                console.log("Mutation", mutationList);
                observer.disconnect();
                timeout = setTimeout(() => {
                    for (const mutation of mutationList) {
                        if (mutation.target.parentNode && mutation.target.parentNode.tagName.toLowerCase() === 'input') {
                            continue; // Skip input fields
                        }
                        replaceTextContent(mutation.target, currencyOptions, 0);
                    }
                    observer.observe(document.body, {
                        subtree: true,
                        childList: true,
                        attributes: true,
                    });
                }, 100)
            });
            observer.observe(document.body, {
                subtree: true,
                childList: true,
                attributes: true,
            });
        });
    }
});
