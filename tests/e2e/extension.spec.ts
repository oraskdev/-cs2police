import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { steamReportUrl } from "../../src/tools/steam/reportText";

const SCRIPT = readFileSync("extension/steam.js", "utf8");
// A stand-in for a signed-in Steam profile, built like Steam's real report dialog (Dec 2026): "Report Player" opens
// a wizard whose choices are div.action_btn_ctn; each loads the next step (here after a short delay, like Steam's
// AjaxGetReportProfileStep). The final step has a Report button that reveals the text box and the game list.
// Submit records whether anything pressed it.
const PAGE = `<!doctype html><html><body>
<a class="popup_menu_item" href="javascript:void(0)" onclick="document.getElementById('dlg').style.display='block'">Report Player</a>
<div id="dlg" class="newmodal" style="display:none"><div class="report_profile_ctn">
  <div class="report_profile_current_step">
    <div id="step_header">Please tell us why you're reporting this person</div>
    <div id="step_content">
      <div class="action_btn_ctn" onclick="step(15)">They have an inappropriate avatar picture</div>
      <div class="action_btn_ctn" onclick="step(4)">They are spamming, annoying or harassing me</div>
      <div class="action_btn_ctn" onclick="step(12)">They are cheating in a game</div>
    </div>
  </div>
</div></div>
<script>
  window.__steps = [];
  const FINAL = '<a class="action_btn_ctn" id="report_button" href="javascript:ShowReportProfile()">Report this player</a>' +
    '<div class="report_txt_ctn" style="display:none"><textarea id="report_txt_input"></textarea>' +
    '<div class="report_game_ctn"><div class="game_playtime_suggestion" data-appid="570" onclick="sel(this)">Dota 2</div>' +
    '<div class="game_playtime_suggestion" data-appid="730" onclick="sel(this)">Counter-Strike 2</div></div>' +
    '<button id="btn_submit_report" onclick="window.__submitted=true">Submit Report</button></div>';
  const STEPS = {
    12: ['Which game?', '<div class="action_btn_ctn" onclick="step(99)">Dota 2</div><div class="action_btn_ctn" onclick="step(13)">Counter-Strike 2</div>'],
    13: ['Report', FINAL], 4: ['Report', FINAL]
  };
  function step(n) { window.__steps.push(n); setTimeout(() => { document.getElementById('step_header').textContent = STEPS[n][0]; document.getElementById('step_content').innerHTML = STEPS[n][1]; }, 150); }
  function ShowReportProfile() { const b = document.querySelector('.report_txt_ctn'); b.style.display = b.style.display === 'none' ? 'block' : 'none'; }
  function sel(el) { document.querySelectorAll('.game_playtime_suggestion').forEach((g) => g.classList.remove('selected')); el.classList.add('selected'); }
</script></body></html>`;

test.describe("browser extension report helper", () => {
  test("opens the form, picks the reason and fills the text, but never submits", async ({ page }) => {
    await page.route("https://steamcommunity.com/**", (r) => r.fulfill({ contentType: "text/html", body: PAGE }));
    const text = "Counter-Strike 2 report: suspected aim hacking.\nPlayer: Example ★ (SteamID64 76561198000100001)";
    await page.goto(steamReportUrl("76561198000100001", "aim_hacking", text));
    await page.addScriptTag({ content: SCRIPT });
    await expect(page.locator("#dlg")).toBeVisible();
    await expect(page.locator("#report_txt_input")).toHaveValue(text);
    expect(await page.evaluate(() => (window as unknown as { __steps: number[] }).__steps)).toEqual([12, 13]);
    await expect(page.locator('.game_playtime_suggestion[data-appid="730"]')).toHaveClass(/selected/);
    await expect(page.locator("#cs2police-report-helper")).toBeAttached();
    expect(page.url()).not.toContain("cs2p=");
    // Steam's own Submit button is highlighted for the user to press — but the extension never presses it.
    await expect(page.locator("#btn_submit_report")).toHaveCSS("outline-style", "solid");
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => (window as unknown as { __submitted?: boolean }).__submitted)).toBeUndefined();
  });

  test("pressing the helper's Copy button does not close Steam's report form", async ({ page, context }) => {
    // Like Steam: any press outside the dialog closes it, in both capture and bubble phase.
    const closing = PAGE.replace("</body>", `<script>
      for (const t of ["mousedown", "pointerdown", "click"]) for (const cap of [true, false])
        document.addEventListener(t, (e) => { const d = document.getElementById('dlg'); if (d.style.display === 'block' && !d.contains(e.target) && !e.target.closest?.('.popup_menu_item')) d.style.display = 'none'; }, cap);
    </script></body>`);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.route("https://steamcommunity.com/**", (r) => r.fulfill({ contentType: "text/html", body: closing }));
    await page.goto(steamReportUrl("76561198000100001", "aim_hacking", "Counter-Strike 2 report: suspected aim hacking."));
    await page.addScriptTag({ content: SCRIPT });
    await expect(page.locator("#dlg")).toBeVisible();
    await page.locator("#cs2police-report-helper").getByRole("button", { name: "Copy text" }).click();
    await expect(page.locator("#cs2police-report-helper").getByRole("button", { name: "Copied" })).toBeVisible();
    await expect(page.locator("#dlg")).toBeVisible();
    // A real press outside both still closes it, so Steam's own behaviour is untouched.
    await page.mouse.click(5, 5);
    await expect(page.locator("#dlg")).toBeHidden();
  });

  test("does nothing on a profile opened without the hand-off fragment, and ignores a forged payload", async ({ page }) => {
    await page.route("https://steamcommunity.com/**", (r) => r.fulfill({ contentType: "text/html", body: PAGE }));
    await page.goto("https://steamcommunity.com/profiles/76561198000100001");
    await page.addScriptTag({ content: SCRIPT });
    await expect(page.locator("#cs2police-report-helper")).toHaveCount(0);
    await page.goto("https://steamcommunity.com/profiles/76561198000100001#cs2p=" + Buffer.from(JSON.stringify({ r: "<img src=x onerror=alert(1)>", t: "x" })).toString("base64url"));
    await page.addScriptTag({ content: SCRIPT });
    await expect(page.locator("#cs2police-report-helper")).toHaveCount(0);
    await expect(page.locator("#dlg")).toBeHidden();
  });
});

test("demo draft matches the Steam ID, requires confirmation and hands off reviewed notes", async ({ page }) => {
  const id = "76561198000100001";
  await page.route("**/api/lookup", route => route.fulfill({json:{ok:true,steamId:id,profile:{summary:{steamId:id,personaName:"Demo player"}}}}));
  await page.addInitScript(steamId => {
    sessionStorage.setItem("cs2p:private-draft:v1", JSON.stringify({
      id:steamId,reason:"wall_hacking",notes:"Round 4 · tick 1204",fromDemo:true,until:Date.now()+60000,
    }));
  }, id);
  await page.goto("/report-now?restore=1");
  await expect(page.locator("#report-steam-profile")).toHaveValue(id);
  await expect(page.getByRole("button",{name:"Prepare draft"})).toBeDisabled();
  await expect(page.locator('input[value="wall_hacking"]')).toBeChecked();
  await page.getByText("This is the right player").click();
  await page.getByRole("button",{name:"Prepare draft"}).click();
  await expect(page.locator("textarea[readonly]")).toHaveValue(/Round 4 · tick 1204/);
  await page.evaluate(() => { window.open = url => { document.title=String(url); return null; }; });
  await page.getByRole("button",{name:"Fill Steam form with Chrome helper"}).click();
  const href=await page.title();
  expect(href.startsWith("https://steamcommunity.com/profiles/"+id+"#cs2p=")).toBe(true);
  const payload=JSON.parse(Buffer.from(href.split("#cs2p=")[1],"base64url").toString());
  expect(payload.r).toBe("wall_hacking");
  expect(payload.t).toContain("tick 1204");
});
