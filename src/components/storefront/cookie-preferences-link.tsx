"use client";

import { openConsentBanner } from "@/lib/consent";

export function CookiePreferencesLink({ className }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={openConsentBanner}
      className={className ?? "underline-offset-4 transition-colors hover:underline"}
    >
      Çerez Tercihleri
    </button>
  );
}
