let globalObserver = null;
let globalTimer = null;
chrome.storage.local.get("extensionEnabled").then((data) => {
    if (data.extensionEnabled) {
        startExtension();
    }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'extensionToggle') {
        if (message.enabled) {
            startExtension();
            sendResponse("Extension started");
        } else {
            stopExtension();
            sendResponse("Extension stopped");
        }
    }
});

function startExtension() {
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

        const currencyRegex = new RegExp(`${tempString}\\s?[0-9]+(?:,[0-9]{1,3})*.?[0-9]*|[0-9]+(?:,[0-9]{1,3})*.?[0-9]*\\s?${tempString}`, "g"); // Create regex dynamically
        console.log("Currency regex", currencyRegex);
        const currencyOptions = {
            exchangeRate,
            targetCurrencyPrefix: targetCurrency,
            initialCurrencyPrefix,
            currencyRegex,
        };

        replaceTextContent(document.body, currencyOptions, 0);
        let timeout;
        let mutationCount = 0;

        function resetMutationCount() {
            mutationCount = 0;
            console.log("Mutation count reset");
        }

        intervalId = setInterval(resetMutationCount, 1000);
        globalTimer = intervalId;

        let delay = 10;
        const observer = new MutationObserver((mutationList, observer) => {
            clearTimeout(timeout);
            console.log("Mutation", mutationList);
            mutationCount += mutationList.length;
            if (mutationCount > 10000) {
                delay = 1000;
                clearInterval(intervalId);
                console.log("Mutation count exceeded 1000");
            }
            // observer.disconnect();
            timeout = setTimeout(() => {
                for (const mutation of mutationList) {
                    if (mutation.target.parentNode && mutation.target.parentNode.tagName.toLowerCase() === "input") {
                        continue; // Skip input fields
                    }
                    replaceTextContent(mutation.target, currencyOptions, 0);
                }
            }, delay);
        });
        globalObserver = observer;
        observer.observe(document.body, {
            subtree: true,
            childList: true,
            attributes: true,
        });
    });
}

function stopExtension() {
    console.log("Extension stopped");
    globalObserver.disconnect();
    clearInterval(globalTimer);
    revertChanges();
}