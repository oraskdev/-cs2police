// Runs on cs2police.com only: tells the page that the helper is installed, so the report button can say so.
// It reads nothing from the page and sends nothing anywhere.
document.documentElement.dataset.cs2pExt = chrome.runtime.getManifest().version;
