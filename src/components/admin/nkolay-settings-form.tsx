"use client";

import { useActionState, useState } from "react";

import {
  saveNkolaySettingsAction,
  type NkolaySettingsState,
} from "@/app/admin/(panel)/settings/legal/payment-actions";
import type { NkolaySettingsView } from "@/lib/nkolay/config";
import {
  NKOLAY_LIVE_URL,
  NKOLAY_TEST_URL,
  nkolayEnvironmentOf,
} from "@/lib/nkolay/constants";

const inputClass =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-ring";

type Environment = "test" | "live";

export function NkolaySettingsForm({ view }: { view: NkolaySettingsView }) {
  const [state, formAction, isPending] = useActionState<NkolaySettingsState, FormData>(
    saveNkolaySettingsAction,
    {},
  );

  const detected = nkolayEnvironmentOf(view.baseUrl);
  const [environment, setEnvironment] = useState<Environment | "custom">(
    detected ?? (view.baseUrl ? "custom" : "test"),
  );
  const [baseUrl, setBaseUrl] = useState(view.baseUrl || NKOLAY_TEST_URL);

  function chooseEnvironment(next: Environment) {
    setEnvironment(next);
    setBaseUrl(next === "test" ? NKOLAY_TEST_URL : NKOLAY_LIVE_URL);
  }

  return (
    <form action={formAction}>
      {state.error && (
        <p role="alert" className="mb-4 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state.saved && (
        <p role="status" className="mb-4 rounded-md border border-primary/20 bg-primary/5 p-3 text-sm text-primary">
          Ödeme ayarları kaydedildi.
        </p>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-2 text-xs">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${
            view.hasSx && view.hasSecretKey
              ? "border-emerald-600/20 bg-emerald-50 text-emerald-800"
              : "border-amber-600/20 bg-amber-50 text-amber-800"
          }`}
        >
          {view.hasSx && view.hasSecretKey ? "Yapılandırıldı" : "Eksik yapılandırma"}
        </span>
        <span className="text-muted-foreground">
          Kaynak:{" "}
          {view.source === "database"
            ? "panel"
            : view.source === "environment"
              ? "sunucu ayarları (.env)"
              : "tanımlı değil"}
        </span>
      </div>

      <div className="grid gap-4">
        <div>
          <span className="mb-1.5 block text-sm text-muted-foreground">Ortam</span>
          <div className="inline-flex rounded-md border border-border p-1" role="group" aria-label="Ödeme ortamı">
            {(
              [
                { value: "test", label: "Test" },
                { value: "live", label: "Canlı" },
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={environment === option.value}
                onClick={() => chooseEnvironment(option.value)}
                className={`rounded px-4 py-1.5 text-sm transition-colors ${
                  environment === option.value
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          <span className="mt-1 block text-xs text-muted-foreground/80">
            Token&apos;lar ortama özeldir. Canlı token ile test adresi kullanılırsa
            banka <code>LOGIN04</code> hatası verir ve ödeme sayfası açılmaz.
          </span>
        </div>

        <div>
          <span className="mb-1.5 block text-sm text-muted-foreground">
            Ödeme Sayfası Adresi *
          </span>
          <input
            name="baseUrl"
            value={baseUrl}
            onChange={(event) => {
              setBaseUrl(event.target.value);
              const next = nkolayEnvironmentOf(event.target.value);
              setEnvironment(next ?? "custom");
            }}
            required
            className={inputClass}
          />
          {state.fieldErrors?.baseUrl && (
            <span className="mt-1 block text-xs text-destructive">
              {state.fieldErrors.baseUrl}
            </span>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <SecretField
            name="sx"
            label="Token (sx) *"
            hasValue={view.hasSx}
            masked={view.sxMasked}
            hint="Ödeme ve temel API çağrıları için."
          />
          <SecretField
            name="secretKey"
            label="Merchant Secret Key *"
            hasValue={view.hasSecretKey}
            masked={view.secretKeyMasked}
            hint="Hash üretimi ve callback doğrulaması için."
          />
          <SecretField
            name="sxCancel"
            label="Token — İptal / İade"
            hasValue={view.hasSxCancel}
            masked={view.sxCancelMasked}
            hint="İptal ve iade işlemleri için."
          />
          <SecretField
            name="sxList"
            label="Token — İşlem Listeleme"
            hasValue={view.hasSxList}
            masked={view.sxListMasked}
            hint="İşlem sorgulama için."
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <span className="mb-1.5 block text-sm text-muted-foreground">
              Temsilci Kodu (opsiyonel)
            </span>
            <input
              name="agentCode"
              defaultValue={view.agentCode}
              className={inputClass}
            />
          </div>
          <div>
            <span className="mb-1.5 block text-sm text-muted-foreground">
              Üye İşyeri No (opsiyonel)
            </span>
            <input
              name="merchantCustomerNo"
              defaultValue={view.merchantCustomerNo}
              className={inputClass}
            />
          </div>
        </div>

        <div className="rounded-md border border-border p-4">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              name="cardPaymentEnabled"
              defaultChecked={view.cardPaymentEnabled}
              className="mt-0.5 size-4 accent-accent"
            />
            <span>
              <span className="block text-sm font-medium">
                Kredi/banka kartı ile ödemeyi aç
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Kapalıyken müşterilere yalnızca havale/EFT sunulur; kart ödeme
                adımı ve ödeme sayfasına yönlendirme devre dışı kalır.
              </span>
            </span>
          </label>

          <div className="mt-4 border-t border-border pt-4">
            <label
              htmlFor="installments"
              className="mb-1.5 block text-sm font-medium"
            >
              Sunulacak taksit sayıları
            </label>
            <input
              id="installments"
              name="installments"
              defaultValue={view.installmentsText}
              placeholder="1,3,6,9,12"
              className={inputClass}
            />
            <span className="mt-1 block text-xs text-muted-foreground">
              Virgülle ayırın (1 = tek çekim). Yalnızca burada yazan taksitler
              müşteriye gösterilir.
            </span>
            <div className="mt-2 rounded-md bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
              <strong>Taksit oranları / vade farkı:</strong> Bu oranlar kodda
              tutulmaz. Nkolay üye işyeri panelinizde (Taksit / Komisyon
              ayarları) tanımlanır. Ödeme sayfasında her taksitin tutarı banka
              tarafından hesaplanır. Panelde tüm taksitlere aynı oran
              tanımlıysa müşteri hepsini aynı görür; farklılaştırmak için oran
              tanımlarını Nkolay panelinden güncelleyin.
            </div>
            {state.fieldErrors?.installments && (
              <span className="mt-1 block text-xs text-destructive">
                {state.fieldErrors.installments}
              </span>
            )}
          </div>
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-destructive/20 bg-destructive/5 p-3 text-sm">
          <input type="checkbox" name="clearSecrets" className="mt-0.5 size-4 accent-accent" />
          <span className="text-muted-foreground">
            Kayıtlı token ve secret key değerlerini sil (yeni değer girecekseniz
            bunu işaretleyin; işaretlemezseniz boş alanlar mevcut değeri korur).
          </span>
        </label>
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="mt-6 h-10 rounded-md bg-primary px-8 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85 disabled:opacity-50"
      >
        {isPending ? "Kaydediliyor..." : "Kaydet"}
      </button>
    </form>
  );
}

function SecretField({
  name,
  label,
  hasValue,
  masked,
  hint,
}: {
  name: string;
  label: string;
  hasValue: boolean;
  masked: string;
  hint: string;
}) {
  return (
    <div>
      <span className="mb-1.5 flex items-center gap-2 text-sm text-muted-foreground">
        {label}
        {hasValue && (
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-800">
            kayıtlı: {masked}
          </span>
        )}
      </span>
      <input
        name={name}
        type="password"
        autoComplete="new-password"
        placeholder={hasValue ? "Değiştirmek için yeni değer girin" : "Değer girin"}
        className={inputClass}
      />
      <span className="mt-1 block text-xs text-muted-foreground/80">{hint}</span>
    </div>
  );
}
