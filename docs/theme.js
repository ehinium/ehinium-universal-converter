// Loaded before the first paint: chrome.storage answers too late to prevent a flash of the other theme.
{
  const theme = localStorage.getItem("euc-theme");
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
}
