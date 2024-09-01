// popup.js

// Load the user's preferred currency from storage
chrome.storage.sync.get("cdnResponse", ({ cdnResponse }) => {
    const currencies = cdnResponse ? Object.keys(cdnResponse.rates) : ["USD"];
    function populateCurrencyDropdown(selectElementId, currencies) {
        const selectElement = document.getElementById(selectElementId);
        currencies.forEach((currency) => {
            const option = document.createElement("option");
            option.value = currency;
            option.textContent = currency;
            selectElement.appendChild(option);
        });
    }

    populateCurrencyDropdown("initial-currency", currencies);
    populateCurrencyDropdown("target-currency", currencies);
});

chrome.storage.sync.get("targetCurrency", ({ targetCurrency }) => {
    document.getElementById("target-currency").value = targetCurrency;
});

chrome.storage.local.get("initialCurrency", ({ initialCurrency }) => {
    document.getElementById("initial-currency").value = initialCurrency;
});

chrome.storage.local.get("initialCurrencyPrefix", ({ initialCurrencyPrefix }) => {
    document.getElementById("initial-currency-prefix").value = initialCurrencyPrefix;
});

chrome.storage.local.get("extensionEnabled", ({ extensionEnabled }) => {
    document.getElementById("switch").checked = extensionEnabled;
});

document.getElementById("switch")?.addEventListener("change", async(event) => {
    console.log("Switch", event.target.checked);
    if (event.target.checked) {
        await chrome.storage.local.set({ extensionEnabled: true });
    } else {
        await chrome.storage.local.set({ extensionEnabled: false });
    }
});

// Save the user's preferred currency to storage
document.getElementById("button-save")?.addEventListener("click", async() => {
    const targetCurrency = document.getElementById("target-currency").value;
    const initialCurrency = document.getElementById("initial-currency").value;
    const initialCurrencyPrefix = document.getElementById("initial-currency-prefix").value;
    await chrome.storage.sync.set({ targetCurrency });
    await chrome.storage.local.set({ initialCurrency });
    await chrome.storage.local.set({ initialCurrencyPrefix });
    chrome.tabs.reload();
});

let search = document.getElementById("tc-input")