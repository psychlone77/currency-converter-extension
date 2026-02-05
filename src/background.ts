chrome.runtime.onInstalled.addListener(async () => {
  await chrome.storage.sync.set({ targetCurrency: "LKR" });
  console.log("Default currency is set to LKR");

  await chrome.storage.sync.set({ cdnResponse: null });
  await chrome.storage.sync.set({ currenciesJSON: null });
  fetchCurrenciesJSON();
  fetchExchangeRates();
  await chrome.storage.local.set({ initialCurrency: "USD" });
  await chrome.storage.local.set({ initialCurrencyPrefix: "" });
  await chrome.storage.local.set({ extensionEnabled: true });
});

chrome.storage.onChanged.addListener(async (changes, area) => {
  console.log("Storage change detected:", changes, area);
  if (area === "local" && changes.extensionEnabled) {
    console.log("Extension enabled state changed:", changes.extensionEnabled.newValue);
    const message = {
      type: "extensionToggle",
      enabled: changes.extensionEnabled.newValue,
    };
    try {
      const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      const tab = tabs[0];
      if (tab && tab.id) {
        // Ensure the tab is ready to receive messages
        try {
          const response = await chrome.tabs.sendMessage(tab.id, message);
          console.log("Response from content.js", response);
        } catch (e) {
          console.log("Could not send message to tab (maybe not a content script page):", e);
        }
      } else {
        console.error("No active tab found");
      }
    } catch (error) {
      console.error("Error sending message to tab:", error);
    }
  }
});

async function fetchCurrenciesJSON() {
  try {
    const response = await fetch(
      "https://openexchangerates.org/api/currencies.json?show_alternative=1",
    );
    const data = await response.json();
    console.log("Fetched currencies", data);
    chrome.storage.sync.set({ currenciesJSON: data });
  } catch (e) {
    console.error("Error fetching currencies:", e);
  }
}

async function fetchAndSetExchangeRatesFromAPI() {
  try {
    const response = await fetch("https://cdn.moneyconvert.net/api/latest.json");
    const data = await response.json();
    console.log("Fetched exchange rates", data);
    chrome.storage.sync.set({ cdnResponse: data });
    return data.rates;
  } catch (e) {
    console.error("Error fetching exchange rates:", e);
    return {};
  }
}

async function fetchExchangeRates() {
  const { cdnResponse } = await chrome.storage.sync.get("cdnResponse");
  console.log("CDN response", cdnResponse, !!cdnResponse);
  if (!!cdnResponse && !!cdnResponse?.rates) {
    const timeDifference = new Date().getTime() - new Date(cdnResponse.lastupdate).getTime();
    const differenceInHours = timeDifference / (1000 * 60 * 60);
    console.log("Difference in hours", differenceInHours);
    if (differenceInHours > 1) {
      console.log("Fetching exchange rates");
      return fetchAndSetExchangeRatesFromAPI();
    } else {
      return cdnResponse.rates;
    }
  }
  return fetchAndSetExchangeRatesFromAPI();
}

async function getExchangeRate(targetCurrency: string, initialCurrency: string) {
  const rates = await fetchExchangeRates();
  const initialRate = rates[initialCurrency] || 1;
  const targetRate = rates[targetCurrency] || 1;
  return targetRate / initialRate;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "getExchangeRate") {
    getExchangeRate(message.targetCurrency, message.initialCurrency).then((rate) =>
      sendResponse(rate),
    );
    return true;
  }
  sendResponse("Hello from background.js");
});
