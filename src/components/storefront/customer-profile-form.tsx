"use client";

import { useActionState } from "react";

import {
  updateCustomerProfileAction,
  type CustomerAuthState,
} from "@/app/(store)/hesabim/actions";

const inputClass =
  "w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-ring";

export function CustomerProfileForm({
  defaultValues,
}: {
  defaultValues: { firstName: string; lastName: string; phone: string };
}) {
  const [state, formAction, isPending] = useActionState<
    CustomerAuthState | undefined,
    FormData
  >(updateCustomerProfileAction, undefined);

  return (
    <form action={formAction} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm text-muted-foreground">Ad</span>
          <input
            name="firstName"
            defaultValue={defaultValues.firstName}
            required
            autoComplete="given-name"
            className={inputClass}
          />
          {state?.fieldErrors?.firstName && (
            <span className="mt-1.5 block text-xs text-destructive">
              {state.fieldErrors.firstName}
            </span>
          )}
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm text-muted-foreground">Soyad</span>
          <input
            name="lastName"
            defaultValue={defaultValues.lastName}
            required
            autoComplete="family-name"
            className={inputClass}
          />
          {state?.fieldErrors?.lastName && (
            <span className="mt-1.5 block text-xs text-destructive">
              {state.fieldErrors.lastName}
            </span>
          )}
        </label>
      </div>
      <label className="block">
        <span className="mb-1.5 block text-sm text-muted-foreground">Telefon</span>
        <input
          name="phone"
          type="tel"
          inputMode="tel"
          defaultValue={defaultValues.phone}
          placeholder="05xx xxx xx xx"
          autoComplete="tel"
          className={inputClass}
        />
        {state?.fieldErrors?.phone && (
          <span className="mt-1.5 block text-xs text-destructive">
            {state.fieldErrors.phone}
          </span>
        )}
      </label>

      {state?.error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="h-10 rounded-md border border-border px-5 text-sm font-medium transition-colors hover:bg-muted disabled:opacity-50"
      >
        {isPending ? "Kaydediliyor..." : "Bilgileri Kaydet"}
      </button>
    </form>
  );
}
