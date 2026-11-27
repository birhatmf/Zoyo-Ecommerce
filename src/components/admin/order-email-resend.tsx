"use client";

import { useActionState, useState } from "react";

import {
  resendOrderEmailAction,
  type ResendOrderEmailState,
} from "@/app/admin/(panel)/orders/actions";

type EmailTypeOption = {
  value: string;
  label: string;
};

const EMAIL_TYPE_OPTIONS: EmailTypeOption[] = [
  { value: "ORDER_RECEIVED", label: "Sipariş alındı" },
  { value: "PAYMENT_PENDING", label: "Ödeme bilgileri" },
  { value: "PAID", label: "Ödeme alındı" },
  { value: "SHIPPED", label: "Kargoda" },
  { value: "COMPLETED", label: "Teslimat tamamlandı" },
  { value: "CANCELLED", label: "İptal edildi" },
];

export function OrderEmailResend({
  orderId,
  hasEmail,
}: {
  orderId: string;
  hasEmail: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, isPending] = useActionState<
    ResendOrderEmailState,
    FormData
  >(resendOrderEmailAction, {});

  if (!open) {
    return (
      <div className="rounded-md border border-border bg-card p-5">
        <h2 className="text-sm font-medium">E-posta Gönder</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {hasEmail
            ? "Müşteriye sipariş e-postasını elle veya tekrar gönderin."
            : "Müşterinin e-posta adresi kayıtlı değil."}
        </p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          disabled={!hasEmail}
          className="mt-4 h-9 w-full rounded-md bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85 disabled:opacity-50"
        >
          Tekrar Mail Gönder
        </button>
        {state?.error && (
          <p role="alert" className="mt-2 text-xs text-destructive">
            {state.error}
          </p>
        )}
        {state?.sent && (
          <p role="status" className="mt-2 text-xs text-emerald-600">
            {state.sent}
          </p>
        )}
      </div>
    );
  }

  return (
    <form
      action={formAction}
      className="rounded-md border border-border bg-card p-5"
    >
      <input type="hidden" name="orderId" value={orderId} />
      <h2 className="text-sm font-medium">Tekrar Mail Gönder</h2>

      <label className="mt-4 block">
        <span className="mb-1.5 block text-xs text-muted-foreground">
          E-posta türü
        </span>
        <select
          name="type"
          defaultValue="ORDER_RECEIVED"
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-ring"
        >
          {EMAIL_TYPE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      <label className="mt-3 block">
        <span className="mb-1.5 block text-xs text-muted-foreground">
          Özel not (isteğe bağlı)
        </span>
        <textarea
          name="customNote"
          rows={3}
          maxLength={1000}
          placeholder="Müşteriye iletilecek not…"
          className="w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-ring"
        />
      </label>

      <div className="mt-4 flex items-center gap-2">
        <button
          type="submit"
          disabled={isPending}
          className="h-9 flex-1 rounded-md bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85 disabled:opacity-50"
        >
          {isPending ? "Gönderiliyor..." : "Gönder"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="h-9 rounded-md border border-input px-3 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          Vazgeç
        </button>
      </div>

      {state?.error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {state.error}
        </p>
      )}
      {state?.sent && (
        <p role="status" className="mt-2 text-xs text-emerald-600">
          {state.sent}
        </p>
      )}
    </form>
  );
}
