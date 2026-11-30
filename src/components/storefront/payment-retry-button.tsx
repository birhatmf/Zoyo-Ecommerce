"use client";

import { useState } from "react";

import { AlertCircle } from "lucide-react";

type RetryResponse = {
  paymentUrl: string;
  fields: Record<string, string>;
};

export function PaymentRetryButton({
  orderNumber,
  accessToken,
}: {
  orderNumber: string;
  accessToken: string;
}) {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState("");

  async function retry() {
    setError("");
    setIsPending(true);
    try {
      const response = await fetch("/api/payment/nkolay/retry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber, accessToken }),
      });
      const data = await response.json();

      if (!response.ok) {
        setError(data.error ?? "Ödeme yeniden başlatılamadı.");
        return;
      }

      const form = document.createElement("form");
      form.method = "POST";
      form.action = (data as RetryResponse).paymentUrl;
      form.style.display = "none";
      for (const [name, value] of Object.entries((data as RetryResponse).fields)) {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = name;
        input.value = value;
        form.appendChild(input);
      }
      document.body.appendChild(form);
      form.submit();
    } catch {
      setError("Ödeme yeniden başlatılamadı.");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={retry}
        disabled={isPending}
        className="inline-flex h-11 items-center justify-center rounded-md bg-accent px-8 text-sm font-medium text-accent-foreground transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-50"
      >
        {isPending ? "Yönlendiriliyor..." : "Tekrar Dene"}
      </button>
      {error && (
        <p role="alert" className="mt-3 flex items-start gap-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
