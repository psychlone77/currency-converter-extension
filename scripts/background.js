chrome.runtime.onInstalled.addListener(() => {
    chrome.storage.sync.set({ targetCurrency: "LKR" }, () => {
        console.log("Default currency is set to LKR");
    });
    fetchExchangeRates();
    chrome.storage.local.set({ initialCurrency: "USD" });
    chrome.storage.local.set({ initialCurrencyPrefix: "" });
    chrome.storage.local.set({ extensionEnabled: true });
});

async function fetchAndSetExchangeRatesFromAPI() {
    const response = await fetch("https://cdn.moneyconvert.net/api/latest.json");
    const data = await response.json();
    console.log("Fetched exchange rates", data);
    chrome.storage.sync.set({ cdnResponse: data });
    return data.rates;
}

async function fetchExchangeRates() {
    const { cdnResponse } = await chrome.storage.sync.get("cdnResponse");
    console.log("CDN response", cdnResponse, !!cdnResponse, !!cdnResponse.rates);
    if (!!cdnResponse && !!cdnResponse.rates) {
        const timeDifference = new Date() - new Date(cdnResponse.lastupdate);
        const differenceInHours = timeDifference / (1000 * 60 * 60);
        console.log("Difference in hours", differenceInHours);
        if (differenceInHours > 8) {
            console.log("Fetching exchange rates");
            return fetchAndSetExchangeRatesFromAPI();
        } else {
            return cdnResponse.rates;
        }
    }
    return fetchAndSetExchangeRatesFromAPI();
}

async function getExchangeRate(targetCurrency, initialCurrency) {
    const rates = await fetchExchangeRates();
    const initialRate = rates[initialCurrency] || 1;
    const targetRate = rates[targetCurrency] || 1;
    return targetRate / initialRate;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === "getExchangeRate") {
        getExchangeRate(message.targetCurrency, message.initialCurrency).then((rate) =>
            sendResponse(rate)
        );
        return true;
    }
    sendResponse("Hello from background.js");
});
