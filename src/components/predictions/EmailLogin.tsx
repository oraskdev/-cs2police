"use client";
import { useState } from "react";
import type { Locale } from "@/i18n/config";
import type { PredictionText } from "@/i18n/predictions";

export function EmailLogin({
  locale,
  t,
  signin = false,
}: {
  locale: Locale;
  t: PredictionText;
  signin?: boolean;
}) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <details className="mt-4 max-w-md text-sm">
      <summary className="cursor-pointer font-semibold text-blue-2 underline">{t.email}</summary>
      <form
        className="mt-4 space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const code = sent ? new FormData(e.currentTarget).get("code") : undefined;
          setBusy(true);
          setFailed(false);
          try {
            const response = await fetch("/api/auth/email", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ email, locale, code }),
            });
            if (!response.ok) throw new Error();
            if (sent) {
              // Reload so the header also drops its cached anonymous session.
              if (signin) window.location.replace("/cs2-predictions");
              else window.location.reload();
            } else setSent(true);
          } catch {
            setFailed(true);
          } finally {
            setBusy(false);
          }
        }}
      >
        <p className="text-mute">{t.separate}</p>
        <input
          className="input w-full"
          dir="ltr"
          type="email"
          placeholder="name@example.com"
          autoComplete="email"
          aria-label={t.email}
          required
          maxLength={254}
          value={email}
          readOnly={sent || busy}
          onChange={(e) => setEmail(e.target.value)}
        />
        {sent && (
          <label className="block">
            {t.code}
            <input
              className="input mt-2 w-full"
              name="code"
              dir="ltr"
              required
              pattern="[0-9]{8}"
              maxLength={8}
              inputMode="numeric"
              autoComplete="one-time-code"
            />
          </label>
        )}
        <button className="btn btn-primary w-full" disabled={busy}>
          {busy ? "…" : sent ? t.verify : t.send}
        </button>
        {sent && (
          <button
            className="text-blue-2 underline"
            disabled={busy}
            type="button"
            onClick={() => {
              setSent(false);
              setFailed(false);
            }}
          >
            ← {t.send}
          </button>
        )}
        {failed && (
          <p role="alert" className="text-amber-300">
            {t.error}
          </p>
        )}
      </form>
    </details>
  );
}
