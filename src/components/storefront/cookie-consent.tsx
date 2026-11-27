"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";

import {
  CONSENT_EVENT,
  parseConsent,
  readConsentRaw,
  subscribeConsent,
  writeConsent,
} from "@/lib/consent";

type View = "hidden" | "banner" | "preferences";

const SERVER_SNAPSHOT = "__server__";

function useStoredConsent() {
  const raw = useSyncExternalStore(
    subscribeConsent,
    readConsentRaw,
    () => SERVER_SNAPSHOT,
  );
  // Hidrasyondan önce karar verilemez: sunucu HTML'inde bant basılmaz, böylece
  // daha önce onay vermiş ziyaretçide yanıp sönme olmaz.
  return { hydrated: raw !== SERVER_SNAPSHOT, consent: parseConsent(raw) };
}

export function CookieConsent() {
  const { hydrated, consent } = useStoredConsent();
  const [view, setView] = useState<View>("hidden");
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  // Cookie yoksa ilk ziyarette bant gösterilir. Hidrasyon sonrası okunduğu
  // için sunucu/istemci çıktısı eşleşir, yanıp sönme olmaz.

  useEffect(() => {
    function handleOpen() {
      const current = parseConsent(readConsentRaw());
      setAnalytics(current?.analytics ?? false);
      setMarketing(current?.marketing ?? false);
      setView("preferences");
    }

    window.addEventListener(CONSENT_EVENT, handleOpen);
    return () => window.removeEventListener(CONSENT_EVENT, handleOpen);
  }, []);

  useEffect(() => {
    if (view === "hidden") return;
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setView("hidden");
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [view]);

  function choose(nextAnalytics: boolean, nextMarketing: boolean) {
    writeConsent({ analytics: nextAnalytics, marketing: nextMarketing });
    setAnalytics(nextAnalytics);
    setMarketing(nextMarketing);
    setView("hidden");
  }

  const activeView: View =
    view !== "hidden" ? view : !hydrated || consent ? "hidden" : "banner";
  if (activeView === "hidden") return null;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby="cookie-consent-title"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background shadow-[0_-4px_24px_rgba(0,0,0,0.08)] print:hidden"
    >
      <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6">
        <h2
          id="cookie-consent-title"
          className="font-heading text-sm font-medium tracking-wide"
        >
          Çerez Tercihleri
        </h2>

        {activeView === "banner" ? (
          <>
            <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-muted-foreground">
              Zorunlu çerezler sitenin çalışması için kullanılır. Analitik ve
              pazarlama çerezleri yalnızca onayınızla etkinleşir. Detaylar için{" "}
              <Link
                href="/cerez-politikasi"
                className="underline underline-offset-4 hover:text-foreground"
              >
                Çerez Politikası
              </Link>
              &apos;nı inceleyebilirsiniz.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => choose(true, true)}
                className="h-9 rounded-md bg-primary px-5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
              >
                Tümünü Kabul Et
              </button>
              <button
                type="button"
                onClick={() => choose(false, false)}
                className="h-9 rounded-md border border-border px-5 text-xs font-medium transition-colors hover:bg-muted"
              >
                Reddet
              </button>
              <button
                type="button"
                onClick={() => setView("preferences")}
                className="h-9 rounded-md px-4 text-xs font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
              >
                Tercihleri Yönet
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="mt-3 max-w-2xl space-y-3">
              <ConsentRow
                title="Zorunlu Çerezler"
                description="Oturum, sepet ve güvenlik için gereklidir; kapatılamaz."
                checked
                disabled
              />
              <ConsentRow
                title="Analitik Çerezler"
                description="Site kullanımını anonim olarak ölçmemize yardımcı olur."
                checked={analytics}
                onChange={setAnalytics}
              />
              <ConsentRow
                title="Pazarlama Çerezleri"
                description="Kampanya ve reklamların ilgi alanınıza göre gösterilmesi içindir."
                checked={marketing}
                onChange={setMarketing}
              />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => choose(analytics, marketing)}
                className="h-9 rounded-md bg-primary px-5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
              >
                Tercihleri Kaydet
              </button>
              <button
                type="button"
                onClick={() => choose(true, true)}
                className="h-9 rounded-md border border-border px-5 text-xs font-medium transition-colors hover:bg-muted"
              >
                Tümünü Kabul Et
              </button>
              <button
                type="button"
                onClick={() => choose(false, false)}
                className="h-9 rounded-md px-4 text-xs font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
              >
                Reddet
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function ConsentRow({
  title,
  description,
  checked,
  onChange,
  disabled,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange?: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label
      className={`flex items-start justify-between gap-4 rounded-md border border-border p-3 ${disabled ? "bg-muted/40" : "cursor-pointer"}`}
    >
      <span className="min-w-0">
        <span className="block text-xs font-medium">{title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
          {description}
        </span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange?.(event.target.checked)}
        className="mt-1 size-4 shrink-0 accent-accent"
      />
    </label>
  );
}
