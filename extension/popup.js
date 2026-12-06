// Minimal permissions: activeTab only. We read the URL of the tab the user clicked on, nothing else.
const RE = /^https:\/\/steamcommunity\.com\/(profiles\/7656119\d{10}|id\/[A-Za-z0-9_-]{2,32})(\/|$|\?)/;
const msg = document.getElementById("msg");
const check = document.getElementById("check");
const report = document.getElementById("report");

chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  const url = (tabs[0] && tabs[0].url) || "";
  const m = RE.exec(url);
  if (!m) { msg.textContent = "Open a Steam Community profile page, then click the extension again."; return; }
  const profile = "https://steamcommunity.com/" + m[1];
  msg.textContent = "Steam profile detected.";
  check.disabled = false; report.disabled = false;
  const open = (path, key) => chrome.tabs.create({ url: "https://cs2police.com" + path + "?" + key + "=" + encodeURIComponent(profile) + "&utm_source=extension&utm_medium=extension" });
  check.addEventListener("click", () => open("/steam-profile-checker", "q"));
  report.addEventListener("click", () => open("/report-cs2-player", "id"));
});
