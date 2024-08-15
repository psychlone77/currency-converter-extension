chrome.runtime.onInstalled.addListener(() => {
    chrome.storage.sync.set({ targetCurrency: "LKR" }, () => {
        console.log("Default currency is set to LKR");
    });
    fetchExchangeRates();
    chrome.storage.local.set({ initialCurrency: "USD" });
    chrome.storage.local.set({ initialCurrencyPrefix: "" });
    chrome.storage.local.set({ extensionEnabled: true });
});

async function fetchExchangeRates() {
    const { cdnResponse } = await chrome.storage.sync.get("cdnResponse");
    console.log("CDN response", cdnResponse);
    if (cdnResponse && cdnResponse.rates) {
        console.log("Using cached exchange rates", cdnResponse);
        return cdnResponse.rates;
    } else {
        const response = await fetch("https://cdn.moneyconvert.net/api/latest.json");
        const data = await response.json();
        console.log("Fetched exchange rates", data);
        chrome.storage.sync.set({ cdnResponse: data });
        return data.rates;
    }
}

async function getExchangeRate(targetCurrency, initialCurrency) {
    const rates = await fetchExchangeRates();
    const initialRate = rates[initialCurrency] || 1;
    const targetRate = rates[targetCurrency] || 1;
    return targetRate / initialRate;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'getExchangeRate') {
        getExchangeRate(message.targetCurrency, message.initialCurrency).then((rate) => sendResponse(rate));
        return true;
    }
    sendResponse("Hello from background.js");
});
