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

async function loadRewards() {
  const account = document.getElementById("account");
  const label = document.getElementById("reward");
  const link = document.getElementById("reward-link");
  try {
    const { rewardConnection } = await chrome.storage.local.get("rewardConnection");
    function connect() {
      account.textContent = "Open CS2Police to sign in and see your rewards.";
      link.textContent = "Open my dashboard";
      link.href = "https://cs2police.com/chrome-extension/connect";
    }
    if (!rewardConnection) { connect(); return; }
    const response = await fetch("https://cs2police.com/api/name-rewards", {
      headers: { Authorization: "Bearer " + rewardConnection }, credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(10000),
    });
    if (response.status === 401) {
      await chrome.storage.local.remove("rewardConnection");
      connect();
      return;
    }
    if (!response.ok) throw new Error();
    const data = await response.json();
    account.textContent = data.name;
    const reward = data.reward;
    if (!reward) {
      label.textContent = data.open ? "Earn a skin for 168 verified hours." : "New reward enrollments are paused.";
      return;
    }
    const states = { earning: "Earning skin credit", earned: "Ready to redeem", requested: "Awaiting Steam delivery", delivered: "Skin delivered" };
    label.textContent = states[reward.state];
    const hours = document.getElementById("hours");
    hours.value = reward.hours;
    hours.classList.remove("hidden");
    const usd = (cents) => "$" + (cents / 100).toFixed(2);
    document.getElementById("balance").textContent = reward.state === "delivered"
      ? reward.skin + " · " + usd(reward.steamPriceCents) + " on Steam · " + reward.priceDate.slice(0, 10)
      : reward.hours + "/168 verified hours · " + usd(reward.pendingCents) + " pending · " + usd(reward.availableCents) + " redeemable";
    const observations = { match: "Tag verified", missing: "Tag missing", unknown: "Verification paused" };
    document.getElementById("checked").textContent = observations[reward.observation] + " · " + new Date(reward.checkedAt).toLocaleString();
  } catch {
    account.textContent = "Couldn’t load your rewards. Reopen the popup to retry or visit your dashboard.";
  }
}
void loadRewards();
