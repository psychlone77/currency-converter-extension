import { replaceTextContent, revertChanges, escapeRegExp, type CurrencyOptions } from "./utils";

let globalObserver: MutationObserver | null = null;
let globalTimer: number | null = null;
let globalTimeout: number | undefined = undefined;
let globalMutationCount = 0;
let globalDelay = 0;

chrome.storage.local.get("extensionEnabled").then((data) => {
  if (data.extensionEnabled) {
    startExtension();
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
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

function getCurrencySymbol(currency: string): string {
  return (
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    })
      .formatToParts(1)
      .find((part) => part.type === "currency")?.value || currency
  );
}

function createCurrencyRegex(tempString: string): RegExp {
  return new RegExp(
    `${tempString}\\s?[0-9]+(?:,[0-9]{1,3})*.?[0-9]*|[0-9]+(?:,[0-9]{1,3})*.?[0-9]*\\s?${tempString}`,
    "g",
  );
}

async function getExchangeRate(targetCurrency: string, initialCurrency: string): Promise<number> {
  return await chrome.runtime.sendMessage({
    type: "getExchangeRate",
    targetCurrency,
    initialCurrency,
  });
}

function handleMutations(mutationList: MutationRecord[], currencyOptions: CurrencyOptions) {
  if (globalTimeout) {
    clearTimeout(globalTimeout);
  }

  globalMutationCount += mutationList.length;
  if (globalMutationCount > 10000 && globalObserver) {
    console.log("%cDue to large mutations, observer has been disconnected", "color: red");
    globalObserver.disconnect();
    return;
  }
  if (globalMutationCount > 1000) {
    if (globalTimer) clearInterval(globalTimer);
    globalDelay = 1000;
    console.log("Mutation count exceeded 1000");
  }

  if (globalDelay > 0) {
    globalTimeout = setTimeout(() => iterateMutations(mutationList, currencyOptions), globalDelay);
  } else {
    iterateMutations(mutationList, currencyOptions);
  }
}

function iterateMutations(mutationList: MutationRecord[], currencyOptions: CurrencyOptions) {
  for (const mutation of mutationList) {
    const target = mutation.target as HTMLElement;
    if (target.parentNode && (target.parentNode as HTMLElement).tagName.toLowerCase() === "input") {
      continue;
    }
    replaceTextContent(target, currencyOptions);
  }
}

function setupMutationObserver(currencyOptions: CurrencyOptions) {
  function resetMutationCount() {
    globalMutationCount = 0;
  }

  globalTimer = window.setInterval(resetMutationCount, 1000);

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

async function startExtension() {
  try {
    const { targetCurrency } = await chrome.storage.sync.get("targetCurrency");
    const { initialCurrency } = await chrome.storage.local.get("initialCurrency");
    const { initialCurrencyPrefix } = await chrome.storage.local.get("initialCurrencyPrefix");

    console.log("Starting extension", initialCurrency, targetCurrency);

    if (!targetCurrency || !initialCurrency) return;

    const initialCurrencySymbol = getCurrencySymbol(initialCurrency);
    const exchangeRate = await getExchangeRate(targetCurrency, initialCurrency);

    const tempString = initialCurrencyPrefix
      ? escapeRegExp(initialCurrencyPrefix)
      : escapeRegExp(initialCurrencySymbol);

    const currencyRegex = createCurrencyRegex(tempString);

    const currencyOptions: CurrencyOptions = {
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

function stopExtension() {
  console.log("Extension stopped");
  if (globalObserver) {
    globalObserver.disconnect();
    globalObserver = null;
  }
  if (globalTimer) {
    clearInterval(globalTimer);
    globalTimer = null;
  }
  revertChanges();
}
