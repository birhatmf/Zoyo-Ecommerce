"use client";

import { useActionState } from "react";
import Link from "next/link";

import { loginCustomerAction, registerCustomerAction, type CustomerAuthState } from "@/app/(store)/hesabim/actions";

const inputClass = "w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-ring";

export function RegisterForm() {
  const [state, formAction, isPending] = useActionState<CustomerAuthState | undefined, FormData>(
    registerCustomerAction,
    undefined,
  );

  return (
    <form action={formAction} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Ad *" error={state?.fieldErrors?.firstName}>
          <input name="firstName" required autoComplete="given-name" className={inputClass} />
        </Field>
        <Field label="Soyad *" error={state?.fieldErrors?.lastName}>
          <input name="lastName" required autoComplete="family-name" className={inputClass} />
        </Field>
      </div>
      <Field label="E-posta *" error={state?.fieldErrors?.email}>
        <input name="email" type="email" required autoComplete="email" className={inputClass} />
      </Field>
      <Field label="Telefon (opsiyonel)" error={state?.fieldErrors?.phone}>
        <input
          name="phone"
          type="tel"
          inputMode="tel"
          placeholder="05xx xxx xx xx"
          autoComplete="tel"
          className={inputClass}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Şifre *" error={state?.fieldErrors?.password}>
          <input
            name="password"
            type="password"
            required
            minLength={12}
            autoComplete="new-password"
            className={inputClass}
          />
        </Field>
        <Field label="Şifre (tekrar) *" error={state?.fieldErrors?.confirmPassword}>
          <input
            name="confirmPassword"
            type="password"
            required
            minLength={12}
            autoComplete="new-password"
            className={inputClass}
          />
        </Field>
      </div>
      <p className="-mt-1 text-xs text-muted-foreground">
        En az 12 karakter; küçük harf, büyük harf, rakam ve simgeden en az üçünü içermelidir.
      </p>

      <label className="flex cursor-pointer items-start gap-2 text-xs">
        <input
          type="checkbox"
          name="acceptKvkk"
          required
          className="mt-0.5 size-3.5 shrink-0 accent-accent"
        />
        <span className="text-muted-foreground">
          <Link href="/kvkk" target="_blank" className="underline underline-offset-4 hover:text-foreground">
            KVKK aydınlatma metnini
          </Link>{" "}
          okudum ve kabul ediyorum.
        </span>
      </label>
      {state?.fieldErrors?.acceptKvkk && (
        <p className="text-xs text-destructive">{state.fieldErrors.acceptKvkk}</p>
      )}

      {state?.error && (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="h-11 w-full rounded-md bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85 disabled:opacity-50"
      >
        {isPending ? "Hesap oluşturuluyor..." : "Üye Ol"}
      </button>

      <p className="text-center text-sm text-muted-foreground">
        Hesabınız var mı?{" "}
        <Link href="/giris" className="text-foreground underline underline-offset-4">
          Giriş yapın
        </Link>
      </p>
    </form>
  );
}

export function LoginForm({ redirectTo }: { redirectTo?: string }) {
  const [state, formAction, isPending] = useActionState<CustomerAuthState | undefined, FormData>(
    loginCustomerAction,
    undefined,
  );

  return (
    <form action={formAction} className="space-y-4">
      {redirectTo && <input type="hidden" name="redirectTo" value={redirectTo} />}
      <Field label="E-posta *" error={state?.fieldErrors?.email}>
        <input name="email" type="email" required autoComplete="email" className={inputClass} />
      </Field>
      <Field label="Şifre *" error={state?.fieldErrors?.password}>
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className={inputClass}
        />
      </Field>

      {state?.error && (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="h-11 w-full rounded-md bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85 disabled:opacity-50"
      >
        {isPending ? "Giriş yapılıyor..." : "Giriş Yap"}
      </button>

      <p className="text-center text-sm text-muted-foreground">
        Hesabınız yok mu?{" "}
        <Link href="/kayit" className="text-foreground underline underline-offset-4">
          Üye olun
        </Link>
      </p>
    </form>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm text-muted-foreground">{label}</span>
      {children}
      {error && <span className="mt-1.5 block text-xs text-destructive">{error}</span>}
    </label>
  );
}
