// Load the user's preferred currency from storage
chrome.storage.sync.get("cdnResponse", async ({ cdnResponse }) => {
    const currencyCodes = cdnResponse ? Object.keys(cdnResponse.rates) : ["USD"];
    const { currenciesJSON } = await chrome.storage.sync.get("currenciesJSON");
    console.log("Currency names", currenciesJSON);
    function populateDropdown(dropdownId, searchId, buttonId, items) {
        const dropdown = document.getElementById(dropdownId);
        const searchInput = document.getElementById(searchId);
        const button = document.getElementById(buttonId);

        // Populate dropdown with items
        items.forEach((item) => {
            const li = document.createElement("li");
            li.className = "dropdown-item";
            li.href = "#";
            li.role = "option";
            li.innerHTML = `${item} <span class="currency-name">${
                currenciesJSON[item] || "Unknown"
            }</span>`;
            li.setAttribute("data-value", item);
            dropdown?.appendChild(li);
        });

        // Filter items based on search input
        searchInput?.addEventListener("input", function () {
            const searchValue = searchInput.value.toLowerCase();
            const dropdownItems = dropdown.getElementsByClassName("dropdown-item");
            Array.from(dropdownItems).forEach((item) => {
                const itemText = item.textContent.toLowerCase();
                item.style.display = itemText.includes(searchValue) ? "" : "none";
            });
            dropdown.classList.add("show");
        });

        // Set search input value to selected item
        dropdown?.addEventListener("click", function (event) {
            if (event.target.classList.contains("dropdown-item")) {
                searchInput.value = event.target.getAttribute("data-value");
                dropdown.classList.remove("show");
            }
        });

        // Toggle dropdown visibility
        button?.addEventListener("click", function () {
            dropdown.classList.toggle("show");
        });

        // Hide dropdown when clicking outside
        document.addEventListener("click", function (event) {
            if (
                !dropdown?.contains(event.target) &&
                !button?.contains(event.target) &&
                !searchInput?.contains(event.target)
            ) {
                dropdown?.classList.remove("show");
            }
        });
    }

    populateDropdown(
        "target-currency-dropdown",
        "target-currency-search",
        "target-currency-button",
        currencyCodes
    );
    populateDropdown(
        "initial-currency-dropdown",
        "initial-currency-search",
        "initial-currency-button",
        currencyCodes
    );
});

chrome.storage.sync.get("targetCurrency", ({ targetCurrency }) => {
    document.getElementById("target-currency-search").value = targetCurrency;
});

chrome.storage.local.get("initialCurrency", ({ initialCurrency }) => {
    document.getElementById("initial-currency-search").value = initialCurrency;
});

chrome.storage.local.get("initialCurrencyPrefix", ({ initialCurrencyPrefix }) => {
    document.getElementById("initial-currency-prefix").value = initialCurrencyPrefix;
});

chrome.storage.local.get("extensionEnabled", ({ extensionEnabled }) => {
    document.getElementById("switch").checked = extensionEnabled;
});

document.getElementById("switch")?.addEventListener("change", async (event) => {
    console.log("Switch", event.target.checked);
    if (event.target.checked) {
        await chrome.storage.local.set({ extensionEnabled: true });
    } else {
        await chrome.storage.local.set({ extensionEnabled: false });
    }
});

// Save the user's preferred currency to storage
// document.getElementById("button-save")?.addEventListener("click", async() => {
//     const targetCurrency = document.getElementById("target-currency-search").value;
//     const initialCurrency = document.getElementById("initial-currency-search").value;
//     const initialCurrencyPrefix = document.getElementById("initial-currency-prefix").value;
//     await chrome.storage.sync.set({ targetCurrency });
//     await chrome.storage.local.set({ initialCurrency });
//     await chrome.storage.local.set({ initialCurrencyPrefix });
//     chrome.tabs.reload();
// });

document.addEventListener("DOMContentLoaded", function () {
    const form = document.querySelector(".popup-wrapper");

    form.addEventListener(
        "submit",
        async function (event) {
            console.log("Form submitted");
            if (!form.checkValidity()) {
                event.preventDefault();
                event.stopPropagation();
            } else {
                console.log("Form valid");
                const targetCurrency = document.getElementById("target-currency-search").value;
                const initialCurrency = document.getElementById("initial-currency-search").value;
                const initialCurrencyPrefix =
                    document.getElementById("initial-currency-prefix").value;
                await chrome.storage.sync.set({ targetCurrency });
                await chrome.storage.local.set({ initialCurrency });
                await chrome.storage.local.set({ initialCurrencyPrefix });
                chrome.tabs.reload();
            }
        },
        false
    );
});
