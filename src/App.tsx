import { useEffect, useState } from "react";
import "./index.css";

interface Currencies {
  [key: string]: string;
}

function App() {
  const [enabled, setEnabled] = useState(true);
  const [currencies, setCurrencies] = useState<Currencies>({});
  const [initialCurrency, setInitialCurrency] = useState("");
  const [targetCurrency, setTargetCurrency] = useState("");
  const [prefix, setPrefix] = useState("");
  const [searchInitial, setSearchInitial] = useState("");
  const [searchTarget, setSearchTarget] = useState("");
  const [showInitialDropdown, setShowInitialDropdown] = useState(false);
  const [showTargetDropdown, setShowTargetDropdown] = useState(false);

  useEffect(() => {
    // Load initial state
    chrome.storage.local.get(
      ["extensionEnabled", "initialCurrency", "initialCurrencyPrefix"],
      (data) => {
        setEnabled((data.extensionEnabled as boolean) ?? true);
        setInitialCurrency((data.initialCurrency as string) || "USD");
        setPrefix((data.initialCurrencyPrefix as string) || "");
      },
    );
    chrome.storage.sync.get(["targetCurrency", "currenciesJSON"], (data) => {
      setTargetCurrency((data.targetCurrency as string) || "LKR");
      if (data.currenciesJSON) {
        setCurrencies(data.currenciesJSON as Currencies);
      }
    });
  }, []);

  const handleToggle = (checked: boolean) => {
    setEnabled(checked);
    chrome.storage.local.set({ extensionEnabled: checked });
  };

  const handleSave = () => {
    chrome.storage.local.set({
      initialCurrency,
      initialCurrencyPrefix: prefix,
      extensionEnabled: enabled,
    });
    chrome.storage.sync.set({
      targetCurrency,
    });
    alert("Settings Saved!");
  };

  const filteredInitial = Object.keys(currencies).filter(
    (c) =>
      c.toLowerCase().includes(searchInitial.toLowerCase()) ||
      currencies[c].toLowerCase().includes(searchInitial.toLowerCase()),
  );

  const filteredTarget = Object.keys(currencies).filter(
    (c) =>
      c.toLowerCase().includes(searchTarget.toLowerCase()) ||
      currencies[c].toLowerCase().includes(searchTarget.toLowerCase()),
  );

  return (
    <div className="w-[400px] min-h-[400px] bg-gradient-to-br from-black via-[#353535] to-black text-white font-semibold p-5 font-urbanist">
      <div className="flex justify-between items-center mb-5">
        <div className="font-tomorrow text-2xl font-bold">ExChangeIt</div>
        <div className="form-check form-switch cursor-pointer flex items-center gap-2">
          <input
            type="checkbox"
            className="toggle toggle-error bg-white checked:bg-[#FF5959] h-5 w-5 rounded focus:ring-0"
            checked={enabled}
            onChange={(e) => handleToggle(e.target.checked)}
          />
          <label>On/Off</label>
        </div>
      </div>

      {/* Initial Currency */}
      <div className="mb-4 relative">
        <label className="block mb-1">Initial Currency:</label>
        <div className="flex bg-white rounded text-black h-9">
          <input
            className="flex-1 px-2 border-none outline-none rounded-l"
            placeholder="Search..."
            value={searchInitial}
            onChange={(e) => {
              setSearchInitial(e.target.value);
              setShowInitialDropdown(true);
            }}
            onFocus={() => setShowInitialDropdown(true)}
          />
          <button
            className="px-2 border-l border-gray-300 hover:bg-[#FF5959] hover:text-white transition rounded-r"
            onClick={() => setShowInitialDropdown(!showInitialDropdown)}
          >
            ▼ {initialCurrency}
          </button>
        </div>
        {showInitialDropdown && (
          <ul className="absolute z-10 bg-white text-black w-full max-h-40 overflow-y-auto mt-1 rounded border shadow-lg left-0">
            {filteredInitial.map((c) => (
              <li
                key={c}
                className="px-4 py-2 hover:bg-gray-100 cursor-pointer flex justify-between"
                onClick={() => {
                  setInitialCurrency(c);
                  setSearchInitial("");
                  setShowInitialDropdown(false);
                }}
              >
                <span>{c}</span>
                <span className="text-gray-500 text-sm">{currencies[c]}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex justify-center mb-4">
        <span className="text-2xl font-bold">↓</span> {/* Arrow */}
      </div>

      {/* Target Currency */}
      <div className="mb-4 relative">
        <label className="block mb-1">Target Currency:</label>
        <div className="flex bg-white rounded text-black h-9">
          <input
            className="flex-1 px-2 border-none outline-none rounded-l"
            placeholder="Search..."
            value={searchTarget}
            onChange={(e) => {
              setSearchTarget(e.target.value);
              setShowTargetDropdown(true);
            }}
            onFocus={() => setShowTargetDropdown(true)}
          />
          <button
            className="px-2 border-l border-gray-300 hover:bg-[#FF5959] hover:text-white transition rounded-r"
            onClick={() => setShowTargetDropdown(!showTargetDropdown)}
          >
            ▼ {targetCurrency}
          </button>
        </div>
        {showTargetDropdown && (
          <ul className="absolute z-10 bg-white text-black w-full max-h-40 overflow-y-auto mt-1 rounded border shadow-lg left-0">
            {filteredTarget.map((c) => (
              <li
                key={c}
                className="px-4 py-2 hover:bg-gray-100 cursor-pointer flex justify-between"
                onClick={() => {
                  setTargetCurrency(c);
                  setSearchTarget("");
                  setShowTargetDropdown(false);
                }}
              >
                <span>{c}</span>
                <span className="text-gray-500 text-sm">{currencies[c]}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Prefix */}
      <div className="mb-6">
        <label className="block mb-1">Initial Currency Prefix:</label>
        <input
          className="w-full h-9 px-2 rounded text-black border-none outline-none"
          placeholder="Enter prefix (e.g. $)"
          value={prefix}
          onChange={(e) => setPrefix(e.target.value)}
        />
      </div>

      {/* Save Button */}
      <div className="flex justify-center">
        <button
          className="bg-[#FF5959] border-4 border-white text-white rounded-full px-6 py-2 font-bold font-tomorrow hover:bg-white hover:text-[#FF5959] hover:scale-105 transition shadow-lg"
          onClick={handleSave}
        >
          Save
        </button>
      </div>
    </div>
  );
}

export default App;
