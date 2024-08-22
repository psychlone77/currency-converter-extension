// const initialCurrencySymbol = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'SGP'}).formatToParts(1).find(part => part.type === 'currency').value;
// console.log("Initial currency symbol", initialCurrencySymbol);
// const currencyRegex = new RegExp(`\\${initialCurrencySymbol}[0-9]*`, "g"); // Create regex dynamically
// console.log("Currency regex", currencyRegex);
// console.log(parseFloat(7050.7.toFixed(2)).toLocaleString('en-US', {maximumFractionDigits: 2, minimumFractionDigits: 2}));
const text = "The price is S$7,050.70".replace("S$", "").replace(/[^0-9.]/g, "");
console.log(text);
// const givenDate = new Date("2024-08-14T08:03:20.014000+00:00")
// const currentDate = new Date();
// const differenceInMilliseconds = currentDate - givenDate;
// const differenceInHours = differenceInMilliseconds / (1000 * 60 * 60);
// console.log(differenceInHours);