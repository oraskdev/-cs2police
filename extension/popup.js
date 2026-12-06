// Popup: on a Steam Community profile, one click on a reason fills Steam's report form in that tab (the content
// script does it; the user still presses Steam's Submit). Also opens cs2police.com for a full check or report.
// Permissions: activeTab + scripting (only to add the helper to the current Steam tab when you click a reason). It reads the current tab's URL and messages the content script already on that tab.
const RE = /^https:\/\/steamcommunity\.com\/(profiles\/7656119\d{10}|id\/[A-Za-z0-9_-]{2,32})(\/|$|\?|#)/;
const msg = document.getElementById("msg");
const pick = document.getElementById("pick");
const check = document.getElementById("check");
const report = document.getElementById("report");

chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  const tab = tabs[0] || {};
  const url = tab.url || "";
  const m = RE.exec(url);
  if (!m) { msg.textContent = "Open a Steam Community profile, then click the extension again."; return; }

  const profile = "https://steamcommunity.com/" + m[1];
  msg.textContent = "Steam profile detected.";
  pick.classList.remove("hidden");
  check.disabled = false; report.disabled = false;

  // One click: ask the content script on this tab to fill Steam's report form for the chosen reason.
  pick.querySelectorAll("button[data-reason]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const msg = { cs2p: { r: btn.dataset.reason } };
      chrome.tabs.sendMessage(tab.id, msg, () => {
        if (!chrome.runtime.lastError) return window.close();
        // The tab was open before the extension was installed or reloaded, so the helper isn't on it yet:
        // add it to this tab (allowed by activeTab, because the user clicked), then send the reason again.
        chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["steam.js"] }, () => {
          if (chrome.runtime.lastError) { document.getElementById("msg").textContent = "Couldn't reach this tab. Refresh the Steam page and try again."; return; }
          chrome.tabs.sendMessage(tab.id, msg, () => { void chrome.runtime.lastError; window.close(); });
        });
      });
    });
  });

  const open = (path, key) => chrome.tabs.create({ url: "https://cs2police.com" + path + "?" + key + "=" + encodeURIComponent(profile) + "&utm_source=extension&utm_medium=extension" });
  check.addEventListener("click", () => open("/steam-profile-checker", "q"));
  report.addEventListener("click", () => open("/report-cs2-player", "id"));
});
