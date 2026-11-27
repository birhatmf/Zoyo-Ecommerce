"use client";

import { useEffect, useState } from "react";

type LegalModalProps = {
  slug: string;
  label: string;
  /** Sözleşme metninin başında gösterilecek canlı sipariş özeti. */
  summary?: React.ReactNode;
};

export function LegalModal({ slug, label, summary }: LegalModalProps) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(label);
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || html !== null) return;
    let active = true;

    fetch(`/api/legal/${encodeURIComponent(slug)}`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Yüklenemedi");
        return response.json() as Promise<{ title: string; html: string }>;
      })
      .then((data) => {
        if (!active) return;
        setTitle(data.title);
        setHtml(data.html);
      })
      .catch(() => {
        if (active) setError("Metin yüklenemedi. Yeni sekmede açmayı deneyin.");
      });

    return () => {
      active = false;
    };
  }, [open, html, slug]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    // Modal açıkken arka plan kaydırmasını durdur.
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="underline underline-offset-4 hover:text-foreground"
      >
        {label}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-modal-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-hidden rounded-t-lg bg-background shadow-xl sm:rounded-lg">
            <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
              <h2 id="legal-modal-title" className="font-heading text-base font-medium">
                {title}
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="shrink-0 rounded-md border border-border px-3 py-1 text-xs transition-colors hover:bg-muted"
              >
                Kapat
              </button>
            </div>

            <div className="max-h-[70vh] overflow-y-auto px-5 py-4">
              {summary && (
                <div className="mb-5 rounded-md border border-border bg-secondary/50 p-4">
                  <p className="text-xs font-medium tracking-wide uppercase text-muted-foreground">
                    Sipariş Özeti
                  </p>
                  <div className="mt-2 text-sm">{summary}</div>
                </div>
              )}

              {error && <p className="text-sm text-destructive">{error}</p>}
              {!error && html === null && (
                <p className="text-sm text-muted-foreground">Yükleniyor…</p>
              )}
              {html !== null && (
                <div
                  className="cms-content space-y-3 text-sm leading-relaxed text-muted-foreground [&_a]:text-accent [&_a]:underline-offset-4 [&_h2]:font-heading [&_h2]:text-lg [&_h2]:font-medium [&_h2]:text-foreground [&_h3]:font-heading [&_h3]:text-base [&_h3]:font-medium [&_h3]:text-foreground [&_li]:ml-5 [&_ol]:list-decimal [&_ul]:list-disc"
                  dangerouslySetInnerHTML={{ __html: html }}
                />
              )}
            </div>

            <div className="border-t border-border px-5 py-3">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="h-10 w-full rounded-md bg-primary text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
              >
                Okudum, Kapat
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
