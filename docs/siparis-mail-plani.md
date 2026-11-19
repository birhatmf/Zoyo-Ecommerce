# Zoyo E-Commerce — Otomatik Sipariş E-postası Planı

Tarih: 2026-11-19 · Uygulama: `/home/birhatmff/Zoyo-Ecommerce` (Next.js 16, Prisma/PostgreSQL, PM2 `ZoyoEcommerce`, port 4070)

## 1. Amaç ve kapsam

Sipariş yaşam döngüsündeki müşteriye giden **işlemsel (transactional)** e-postaları otomatikleştirmek.
Pazarlama/bülten/terk edilmiş sepet maili **kapsam dışı** (ayrı izin ve altyapı konusu).

## 2. Mevcut durum (bulgular)

- Uygulamada mail altyapısı yok; `nodemailer`/`resend` vb. bağımlılık yok.
- `Order.email` alanı var ama checkout'ta **opsiyonel** (`src/validations/order.ts`, form etiketi "E-posta (opsiyonel)").
- Sipariş oluşturma: `src/app/api/orders/route.ts` (transaction içinde `order.create`, sonra `{orderNumber}` dönüyor).
- Durum akışı: `src/lib/order-transitions.ts` → PENDING, APPROVED, PAYMENT_PENDING, PAID, IN_PRODUCTION, READY, SHIPPED, COMPLETED, CANCELLED.
- Admin durum güncellemesi: `src/app/admin/(panel)/orders/actions.ts` → `updateOrderAction` (geçiş kontrolü + audit + not).
- Ödeme: `BankAccount` modeli (banka, hesap sahibi, IBAN, açıklama, aktif) — manuel havale/EFT akışı.
- Ayarlar: `siteSetting` (siteName, email, phone, address, orderPrefix vs.).
- Mail altyapısı hazır: `pinkhometr.com.tr` Resend'de **verified** (DKIM/SPF/DMARC), gelen kutusu Mailflare'da.

## 3. Mimari karar

- **Resend API doğrudan** kullanılır (`fetch`; yeni npm paketi yok). Mailflare API'ye bağımlılık kurulmaz; mail sunucusu çökse bile sipariş maili çıkar.
- Gönderim **`after()`** ile yanıttan sonra yapılır: checkout/admin kaydı mail hatası yüzünden asla başarısız olmaz.
- Gönderim sonucu **`order_emails`** tablosuna yazılır (idempotency + görünürlük).
- Env ile tamamen kapatılabilir: `MAIL_ENABLED=false`.

## 4. Gönderen kimliği ve teslim edilebilirlik

- **From:** `Pink Home <noreply@pinkhometr.com.tr>` (noreply@ hesabı kullanılır)
- **Reply-To:** `info@pinkhometr.com.tr`
- Resend **sending-only** API anahtarı (siteye özel; Mailflare'ın anahtarı kullanılmaz).
- Domain verified olduğu için DKIM `d=pinkhometr.com.tr`, SPF `send.pinkhometr.com.tr` üzerinden geçer.
- Açık takip pikseli **yok** (gizlilik + spam algısı). Ek dosya yok (fatura ileride ayrı iş).
- Konu örnekleri: `Siparişiniz alındı · ZY-2026-000123`, `Siparişiniz kargoda · ZY-2026-000123`.

## 5. Müşteri e-posta kataloğu (ne zaman gönderilir)

| Tetik | E-posta | Gönder? | İçerik |
|---|---|---|---|
| Sipariş oluşturuldu (PENDING) | Siparişiniz alındı | **Evet** | Sipariş no, ürün listesi, ara toplam/toplam, teslimat adresi, müşteri notu, destek iletişimi |
| APPROVED | — | **Hayır** | İç adım; müşteriye yeni bilgi yok |
| PAYMENT_PENDING | Ödeme bilgileri | **Evet** | Aktif `BankAccount` varsa IBAN(lar), hesap sahibi, tutar, açıklamaya sipariş no. Aktif hesap yoksa gönderilmez (telefonla yürüyen akış) |
| PAID | Ödemeniz alındı | **Evet** | Tutar, sipariş no, sonraki adım (üretim) |
| IN_PRODUCTION | — | **Hayır** | Karar: gönderilmez (daha az mail; PAID ve SHIPPED yeterli) |
| READY | — | **Hayır** | Müşteri için aksiyon yok; SHIPPED ile birleşir |
| SHIPPED | Siparişiniz kargoda | **Evet** | `productionNote` doluysa kargo takip no/taşıyıcı; boşsa "takip bilgisi yakında" |
| COMPLETED | Teslimat tamamlandı | **Evet** | Teşekkür + destek/iletişim + (opsiyonel) değerlendirme daveti |
| CANCELLED | Sipariş iptal edildi | **Evet** | İptal nedeni (`adminNote`), ödeme alındıysa iade için iletişim |
| Aynı duruma tekrar kaydetme | — | **Hayır** | `from === to` ise hiçbir şey yapılmaz |
| Geçersiz geçiş (canTransition=false) | — | **Hayır** | Zaten engelli |
| Aynı sipariş + aynı tip ikinci kez | — | **Hayır** | `order_emails (order_id, type)` unique |
| E-posta boş/geçersiz | — | **Hayır** | `SKIPPED` olarak loglanır (zorunlu alan sonrası nadir) |
| `MAIL_ENABLED=false` veya anahtar yok | — | **Hayır** | Dev/staging güvenliği |
| Resend 429/5xx | — | **Tekrar yok (v1)** | `FAILED` log; ileride "yeniden gönder" butonu |
| Bounce/complaint (Resend suppression) | — | **Hayır** | Provider bastırır; logda FAILED görünür |

PAYMENT_PENDING e-postası yalnızca aktif banka hesabı varsa gönderilir; IBAN/hesap sahibi/tutar/sipariş no açıklaması içerir.

### Gönderim zamanlaması
- Sipariş/status commit'i başarılı olduktan **hemen sonra** (`after()`); gece sessizliği yok (işlemsel mail).
- Checkout yanıtı maili beklemez.
- Durum e-postası yalnızca **gerçekten değişen** statüde gider.

## 6. İç ekip bildirimi (opsiyonel, Faz 3)

- Yeni siparişte `info@` (veya `siparis@`) adresine kısa özet: sipariş no, müşteri, telefon, toplam, ürün sayısı.
- Müşteri mailinden bağımsız; `type=ADMIN_NEW_ORDER` ile aynı tabloda dedupe edilir.
- İstenmezse tamamen atlanır.

## 7. Veri modeli

Yeni tablo (Prisma migration):

```prisma
model OrderEmail {
  id         String   @id @default(uuid()) @db.Uuid
  orderId    String   @db.Uuid
  type       String   // ORDER_RECEIVED | PAYMENT_PENDING | PAID | IN_PRODUCTION | SHIPPED | COMPLETED | CANCELLED | ADMIN_NEW_ORDER
  status     String   // SENT | FAILED | SKIPPED
  providerId String?
  error      String?
  attempts   Int      @default(0)
  createdAt  DateTime @default(now())
  sentAt     DateTime?

  order Order @relation(fields: [orderId], references: [id], onDelete: Cascade)

  @@unique([orderId, type])
  @@index([orderId])
  @@map("order_emails")
}
```

- Migration: yerelde `pnpm prisma migrate dev --name order_emails`; prod'da **yedek sonrası** `pnpm prisma migrate deploy`.
- Alternatif (migration istemezsen): log yalnızca dosyaya; ama tekrar gönderim kontrolü ve admin görünürlüğü kaybolur. Önerilen: tablo.

## 8. Dosya planı (uygulama aşamasında)

Eklenecek:
- `src/lib/email/resend.ts` — `sendMail({to,subject,html,text,replyTo})`; 10 sn timeout; env kontrolü; hata fırlatır.
- `src/lib/email/render.ts` — HTML escape, `formatTRY`, ortak layout (header/footer).
- `src/lib/email/order-templates.ts` — her tip için `{subject, html, text}`.
- `src/lib/email/order-notifications.ts` — `notifyOrderCreated(order)`, `notifyOrderStatus(order, newStatus)`; dedupe + log yazımı; tüm hataları yutar/loglar.

Değişecek:
- `src/app/api/orders/route.ts` — transaction `order.create` sonucunu (items dahil) döndür; yanıttan sonra `after(() => notifyOrderCreated(...))`.
- `src/app/admin/(panel)/orders/actions.ts` — DB güncellemesinden sonra `after(() => notifyOrderStatus(orderId, status))` (yalnız status değiştiyse).
- `src/validations/order.ts` + `src/components/storefront/checkout-form.tsx` — e-posta zorunlu, etiket "E-posta".
- `.env.production` + `.env.example` — `MAIL_ENABLED`, `RESEND_API_KEY`, `MAIL_FROM`, `MAIL_REPLY_TO`, `MAIL_INTERNAL_TO` (örnekte boş).
- (Faz 3) Admin sipariş detayında "E-postalar" listesi + "Yeniden gönder" butonu.

## 9. İçerik kuralları

- Kullanıcı kaynaklı alanlar (ad, adres, not) HTML-escape edilir.
- TC kimlik / vergi no e-postaya **konmaz** (PII minimizasyonu); kurumsal fatura için yalnızca firma adı.
- Tutarlar `tr-TR` / `TRY` biçiminde.
- Alt bilgi: firma adı, adres, telefon, e-posta, KVKK/gizlilik bağlantıları + "Bu e-posta siparişinizle ilgili işlemsel bir bilgilendirmedir."
- Konu satırında her zaman sipariş numarası.
- Düz metin alternatifi zorunlu.

## 10. KVKK / hukuk

- Sipariş onayı ve durum bilgisi **sözleşmenin ifası** kapsamında işlemsel maildir; pazarlama izni gerekmez.
- Pazarlama maili gönderilmeyecek; bu yüzden unsubscribe bağlantısı eklenmez (işlemsel mailde kafa karıştırır).
- Alıcı adresi yalnızca sipariş amacıyla kullanılır; üçüncü tarafa pazarlama için verilmez (Resend işleyen sıfatıyla).

## 11. Test planı

1. **Birim:** şablon üretimi, HTML escape, para formatı, status→şablon eşlemesi, "gönderilmez" kuralları.
2. **Entegrasyon:** gerçek Resend anahtarıyla `birhat.mff@gmail.com`'a tek mail; Gmail'de `spf/dkim/dmarc=pass`.
3. **Uçtan uca:** test siparişi → "alındı" maili; admin panelinden sırasıyla PAYMENT_PENDING → PAID → IN_PRODUCTION → SHIPPED → COMPLETED → CANCELLED; her adımda tek mail, tekrar kaydetmede mail yok.
4. **Negatif:** e-posta boş (zorunlu öncesi), `MAIL_ENABLED=false`, geçersiz API anahtarı → sipariş akışı bozulmuyor, log düşüyor.
5. **Yük:** 10 ardışık sipariş → 10 mail, çift mail yok (unique constraint).

## 12. Deploy ve geri alma

1. DB yedeği (`pg_dump`).
2. `prisma migrate deploy` (yalnız yeni tablo).
3. `.env.production`'a mail değişkenleri (600 izin).
4. `pnpm build` (RAM sınırına dikkat; gerekirse `NODE_OPTIONS=--max-old-space-size=2048`).
5. `pm2 restart ZoyoEcommerce` (birkaç saniye kesinti), `pm2 logs` kontrol.
6. Smoke test: test siparişi + status değişimi.
7. Geri alma: `MAIL_ENABLED=false` + restart (kod aynı kalır) veya git revert + build + restart.

## 13. Alınan kararlar

1. Gönderen: **noreply@pinkhometr.com.tr**, Reply-To: info@.
2. PAYMENT_PENDING: **IBAN'lı gönderilecek** (aktif banka hesabı varsa).
3. IN_PRODUCTION: **gönderilmeyecek**.
4. `order_emails` tablosu: **eklenecek** (migration + DB yedeği).
5. İç ekip bildirimi: kapsam dışı bırakıldı (istenirse Faz 3).

## 14. Fazlar

- **Faz 1 (çekirdek):** gönderen/env, Resend istemcisi, şablonlar, sipariş alındı + PAYMENT_PENDING (IBAN) + PAID/SHIPPED/COMPLETED/CANCELLED, e-posta zorunlu, `order_emails` tablosu.
- **Faz 2:** admin e-posta geçmişi (sipariş detayında liste).
- **Faz 3:** iç bildirim, yeniden gönder butonu, hata/retry görünürlüğü.
