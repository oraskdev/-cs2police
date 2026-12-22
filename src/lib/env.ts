/** Central, typed access to environment configuration. Secrets never leave the server. */
function opt(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
}

export const env = {
  get origin(): string {
    return (opt("PUBLIC_ORIGIN") ?? "http://localhost:3000").replace(/\/+$/, "");
  },
  get isProd(): boolean {
    return process.env.NODE_ENV === "production";
  },
  get sessionSecret(): string {
    const v = opt("SESSION_SECRET");
    if (!v || v.length < 32) {
      if (process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build") {
        throw new Error("SESSION_SECRET must be set (32+ chars)");
      }
      return "dev-only-session-secret-not-for-production-use";
    }
    return v;
  },
  get encryptionKey(): string {
    const v = opt("ENCRYPTION_KEY");
    if (!v || v.length < 32) {
      if (process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build") {
        throw new Error("ENCRYPTION_KEY must be set (32+ chars)");
      }
      return "dev-only-encryption-key-not-for-production-use!";
    }
    return v;
  },
  get steamApiKey() { return opt("STEAM_API_KEY"); },
  /** Optional second hostname that only redirects Steam-style profile paths into the report flow (e.g. rpsteamcommunity.com). */
  get shortcutHost() { const v = opt("SHORTCUT_HOST")?.toLowerCase(); return v && /^[a-z0-9.-]{4,80}$/.test(v) ? v : undefined; },
  /** One-time creation of the super-administrator. Ignored once that account exists. */
  get adminBootstrapEmail() { return opt("ADMIN_BOOTSTRAP_EMAIL"); },
  get adminBootstrapPassword() { return process.env.ADMIN_BOOTSTRAP_PASSWORD || undefined; },
  get ownerSteamId() { return opt("OWNER_STEAM_ID"); },
  get nowpaymentsApiKey() { return opt("NOWPAYMENTS_API_KEY"); },
  get nowpaymentsIpnSecret() { return opt("NOWPAYMENTS_IPN_SECRET"); },
  get nowpaymentsSandbox() { return opt("NOWPAYMENTS_SANDBOX") === "1"; },
  get anthropicApiKey() { return opt("ANTHROPIC_API_KEY"); },
  get openaiApiKey() { return opt("OPENAI_API_KEY"); },
  get pandaScoreToken() { return opt("PANDASCORE_API_TOKEN"); },
  get ownerAlertEmail() { return opt("CS2POLICE_ALERT_EMAIL"); },
  get resendApiKey() { return opt("RESEND_API_KEY"); },
  get emailFrom() { return opt("EMAIL_FROM") ?? "CS2Police <notices@cs2police.com>"; },
  /** Web Push (VAPID). The public key is not secret (browsers need it); the private key is. All three must be set. */
  get vapidPublicKey() { const v = opt("VAPID_PUBLIC_KEY"); return v && /^[A-Za-z0-9_-]{80,100}$/.test(v) ? v : undefined; },
  get vapidPrivateKey() { const v = opt("VAPID_PRIVATE_KEY"); return v && /^[A-Za-z0-9_-]{40,50}$/.test(v) ? v : undefined; },
  get vapidSubject() { const v = opt("VAPID_SUBJECT"); return v && /^(mailto:\S+@\S+|https:\/\/\S+)$/.test(v) ? v : undefined; },
  /** Optional dedicated-IP relay for Steam's public inventory endpoint, e.g. https://relay.example.com/inventory */
  get inventoryRelayUrl() { const v = opt("INVENTORY_RELAY_URL"); return v && /^https:\/\/[a-z0-9.-]+\/inventory$/.test(v) ? v : undefined; },
  get inventoryRelayKey() { return opt("INVENTORY_RELAY_KEY"); },
  /** Optional paid inventory source (steamwebapi.com). When set it is used instead of Steam's rate-limited endpoints. */
  get steamWebApiComKey() { return opt("STEAMWEBAPI_KEY"); },
  /** Public SteamID64s (comma separated) that start the leaderboard discovery crawl. */
  get inventorySeeds() { return (opt("INVENTORY_SEEDS") ?? "").split(/[\s,]+/).filter((v) => /^7656119\d{10}$/.test(v)); },
  get faceitApiKey() { return opt("FACEIT_API_KEY"); },
  /** PandaScore REST token for the professional esports schedule (worker only; pages read the cached rows). */
  get pandascoreToken() { return opt("PANDASCORE_API_TOKEN"); },
  /** Optional. Leetify's public API works without a key, at lower rate limits. */
  get leetifyApiKey() { return opt("LEETIFY_API_KEY"); },
  get discordAppId() { return opt("DISCORD_APP_ID"); },
  /** Google Tag Manager container id (public, not a secret). Empty = no Google tag is loaded. */
  get gtmId() { const v = opt("GTM_ID"); return v && /^GTM-[A-Z0-9]{4,12}$/.test(v) ? v : undefined; },
  /** Microsoft Clarity project id (public, not a secret). Empty = Clarity is not loaded. */
  get clarityId() { const v = opt("CLARITY_ID"); return v && /^[a-z0-9]{6,16}$/.test(v) ? v : undefined; },
  get discordPublicKey() { return opt("DISCORD_PUBLIC_KEY"); },
  get discordBotToken() { return opt("DISCORD_BOT_TOKEN"); },
  get telegramBotToken() { return opt("TELEGRAM_BOT_TOKEN"); },
  get googleVerification() { return opt("GOOGLE_SITE_VERIFICATION"); },
  get bingVerification() { return opt("BING_SITE_VERIFICATION"); },
  get indexNowKey() { return opt("INDEXNOW_KEY"); },
  /** Optional Render deploy hook URL (secret): lets the admin publish approved SEO changes without waiting for the next code deploy. */
  get renderDeployHookUrl() { const v = opt("RENDER_DEPLOY_HOOK_URL"); return v && /^https:\/\/api\.render\.com\/deploy\//.test(v) ? v : undefined; },
  /** PandaScore esports data API token (Bearer). */
  get pandascoreApiToken() { return opt("PANDASCORE_API_TOKEN"); },
  /** Google service-account key for the read-only Search Console API: raw JSON or base64 of it. */
  get gscServiceAccountJson() { return opt("GSC_SERVICE_ACCOUNT_JSON"); },
  /** Site URL as registered in Search Console, e.g. https://cs2police.com/ (URL-prefix property). */
  get gscSiteUrl() { const v = opt("GSC_SITE_URL"); return v && /^https?:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(v) ? (v.endsWith("/") ? v : `${v}/`) : undefined; },
  /** Optional explicit Search Console property id, e.g. sc-domain:cs2police.com. Overrides GSC_SITE_URL for API calls. */
  get gscProperty() { const v = opt("GSC_PROPERTY"); return v && /^(sc-domain:[a-z0-9.-]+|https?:\/\/[a-z0-9.-]+(:\d+)?\/)$/i.test(v) ? v : undefined; },
  get databaseConfigured() { return !!opt("DATABASE_URL"); },
  get workerInProcess() { return opt("WORKER_INPROCESS") === "1"; },
  /** Synthetic login for automated tests. Hard-disabled in production. */
  get allowTestLogin() { return opt("ALLOW_TEST_LOGIN") === "1" && opt("PUBLIC_ORIGIN")?.startsWith("http://localhost") === true; },
  get commit() { return opt("RENDER_GIT_COMMIT") ?? opt("GIT_COMMIT") ?? "dev"; },
};

/** Masked integration status for admin screens: never returns secret values. */
export function integrationStatus() {
  const s = (v: string | undefined) => (v ? "configured" : "missing");
  return {
    STEAM_API_KEY: s(env.steamApiKey),
    OWNER_STEAM_ID: s(env.ownerSteamId),
    ADMIN_BOOTSTRAP_EMAIL: s(env.adminBootstrapEmail),
    ADMIN_BOOTSTRAP_PASSWORD: s(env.adminBootstrapPassword),
    NOWPAYMENTS_API_KEY: s(env.nowpaymentsApiKey),
    NOWPAYMENTS_IPN_SECRET: s(env.nowpaymentsIpnSecret),
    ANTHROPIC_API_KEY: s(env.anthropicApiKey),
    OPENAI_API_KEY: s(env.openaiApiKey),
    RESEND_API_KEY: s(env.resendApiKey),
    VAPID_PUBLIC_KEY: s(env.vapidPublicKey),
    VAPID_PRIVATE_KEY: s(env.vapidPrivateKey),
    VAPID_SUBJECT: s(env.vapidSubject),
    FACEIT_API_KEY: s(env.faceitApiKey),
    LEETIFY_API_KEY: s(env.leetifyApiKey),
    DISCORD_BOT_TOKEN: s(env.discordBotToken),
    DISCORD_PUBLIC_KEY: s(env.discordPublicKey),
    TELEGRAM_BOT_TOKEN: s(env.telegramBotToken),
    GOOGLE_SITE_VERIFICATION: s(env.googleVerification),
    BING_SITE_VERIFICATION: s(env.bingVerification),
    INDEXNOW_KEY: s(env.indexNowKey),
    RENDER_DEPLOY_HOOK_URL: s(env.renderDeployHookUrl),
    STEAMWEBAPI_KEY: s(env.steamWebApiComKey),
    PANDASCORE_API_TOKEN: s(env.pandascoreApiToken),
    GSC_SERVICE_ACCOUNT_JSON: s(env.gscServiceAccountJson),
    GSC_SITE_URL: s(env.gscSiteUrl),
    GSC_PROPERTY: s(env.gscProperty),
    DISCORD_APP_ID: s(env.discordAppId),
    CLARITY_ID: s(env.clarityId),
    GTM_ID: s(env.gtmId),
    DATABASE_URL: env.databaseConfigured ? "configured" : "missing",
  } as const;
}
