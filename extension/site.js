// Let CS2Police know which helper is installed.
document.documentElement.dataset.cs2pExt = chrome.runtime.getManifest().version;

async function connectRewards() {
  const status = document.getElementById("cs2p-connect-status");
  if (!status) return;
  try {
    const response = await fetch("/api/name-rewards/connection", { method: "POST", credentials: "same-origin", cache: "no-store" });
    if (!response.ok) throw new Error();
    const { connection } = await response.json();
    const result = await chrome.runtime.sendMessage({ connectRewards: connection });
    if (!result?.ok) throw new Error();
    status.textContent = "Your rewards are connected. Open CS2Police in your Chrome toolbar to see your balance.";
  } catch {
    status.textContent = "Your dashboard could not connect. Refresh this page to try again.";
  }
}

// Steam sign-in returns here in the same top-level tab. No third-party cookies or extra confirmation.
if (location.pathname === "/chrome-extension/connect" && window.top === window) {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", connectRewards, { once: true });
  else void connectRewards();
}
