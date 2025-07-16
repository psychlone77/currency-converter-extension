/**
 * @typedef {Object} CurrencyOptions
 * @property {number} exchangeRate - The exchange rate between the initial and target currencies.
 * @property {string} targetCurrencyPrefix - The prefix or symbol for the target currency.
 * @property {string} initialCurrencyPrefix - The prefix or symbol for the initial currency.
 * @property {RegExp} currencyRegex - The regular expression for matching currency values.
 */

let globalObserver = null;
let globalTimer = null;
let globalTimeout = null;
let globalMutationCount = 0;
let globalDelay = 0;

/**
 * Initializes the extension based on the stored settings.
 */
chrome.storage.local.get("extensionEnabled").then((data) => {
    if (data.extensionEnabled) {
        startExtension();
    }
});

/**
 * Listens for messages to toggle the extension on or off.
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === "extensionToggle") {
        if (message.enabled) {
            startExtension();
            sendResponse("Extension started");
        } else {
            stopExtension();
            sendResponse("Extension stopped");
        }
    }
});

/**
 * Starts the extension by setting up the necessary configurations and observers.
 */
async function startExtension() {
    try {
        const { targetCurrency } = await chrome.storage.sync.get("targetCurrency");
        const { initialCurrency } = await chrome.storage.local.get("initialCurrency");
        const { initialCurrencyPrefix } = await chrome.storage.local.get("initialCurrencyPrefix");

        console.log("Initial currency prefix", initialCurrencyPrefix);
        console.log("Initial currency", initialCurrency, initialCurrencyPrefix);

        const initialCurrencySymbol = getCurrencySymbol(initialCurrency);
        const exchangeRate = await getExchangeRate(targetCurrency, initialCurrency);

        console.log("Exchange rate", exchangeRate);

        const tempString = initialCurrencyPrefix
            ? escapeRegExp(initialCurrencyPrefix)
            : escapeRegExp(initialCurrencySymbol);
        const currencyRegex = createCurrencyRegex(tempString);

        console.log("Currency regex", currencyRegex);

        const currencyOptions = {
            exchangeRate,
            targetCurrencyPrefix: targetCurrency,
            initialCurrencyPrefix,
            currencyRegex,
        };

        replaceTextContent(document.body, currencyOptions);
        setupMutationObserver(currencyOptions);
    } catch (error) {
        console.error("Error starting extension:", error);
    }
}

/**
 * Stops the extension by disconnecting the observer and clearing intervals.
 */
function stopExtension() {
    console.log("Extension stopped");
    if (globalObserver) {
        globalObserver.disconnect();
    }
    if (globalTimer) {
        clearInterval(globalTimer);
    }
    revertChanges();
}

/**
 * Retrieves the currency symbol for a given currency code.
 * @param {string} currency - The currency code.
 * @returns {string} - The currency symbol.
 */
function getCurrencySymbol(currency) {
    return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
    })
        .formatToParts(1)
        .find((part) => part.type === "currency").value;
}

/**
 * Retrieves the exchange rate between the target and initial currencies.
 * @param {string} targetCurrency - The target currency code.
 * @param {string} initialCurrency - The initial currency code.
 * @returns {Promise<number>} - The exchange rate.
 */
async function getExchangeRate(targetCurrency, initialCurrency) {
    return await chrome.runtime.sendMessage({
        type: "getExchangeRate",
        targetCurrency,
        initialCurrency,
    });
}

/**
 * Creates a regular expression to match currency values.
 * @param {string} tempString - The currency prefix or symbol.
 * @returns {RegExp} - The regular expression for matching currency values.
 */
function createCurrencyRegex(tempString) {
    return new RegExp(
        `${tempString}\\s?[0-9]+(?:,[0-9]{1,3})*.?[0-9]*|[0-9]+(?:,[0-9]{1,3})*.?[0-9]*\\s?${tempString}`,
        "g"
    );
}

/**
 * Sets up a mutation observer to monitor changes in the DOM and apply currency conversions.
 * @param {CurrencyOptions} currencyOptions - The options for currency conversion.
 */
function setupMutationObserver(currencyOptions) {

    function resetMutationCount() {
        globalMutationCount = 0;
        console.log("Mutation count reset");
    }

    globalTimer = setInterval(resetMutationCount, 1000);

    const observer = new MutationObserver((mutationList) => {
        handleMutations(mutationList, currencyOptions);
    });

    globalObserver = observer;
    observer.observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
    });
}

/**
 * Handles mutations in the DOM and applies currency conversions.
 * @param {MutationRecord[]} mutationList - The list of mutations.
 * @param {CurrencyOptions} currencyOptions - The options for currency conversion.
 */
function handleMutations(mutationList, currencyOptions) {
    clearTimeout(globalTimeout);
    console.log("Mutation");
    globalMutationCount += mutationList.length;
    if (globalMutationCount > 10000) {
        console.log("%cDue to large mutations, observer has been disconnected", "color: red");
        globalObserver.disconnect();
        return;
    }
    if (globalMutationCount > 1000) {
        clearInterval(globalTimer);
        globalDelay = 1000;
        console.log("Mutation count exceeded 1000");
    }
    if (globalDelay > 0) {
        globalTimeout = setTimeout(iterateMutations(mutationList, currencyOptions), globalDelay);
    } else {
        iterateMutations(mutationList, currencyOptions);
    }
}

function iterateMutations(mutationList, currencyOptions) {
    for (const mutation of mutationList) {
        if (
            mutation.target.parentNode &&
            mutation.target.parentNode.tagName.toLowerCase() === "input"
        ) {
            continue; // Skip input fields
        }
        replaceTextContent(mutation.target, currencyOptions);
    }
}
