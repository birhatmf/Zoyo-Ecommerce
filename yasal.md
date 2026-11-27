# pinkhometr.com.tr — E-Ticaret Yasal Uyumluluk ve Uygulama Checklist'i

Bu doküman, `pinkhometr.com.tr` web sitesinin **6563 sayılı ETK**, **6502 sayılı TKHK (Mesafeli Sözleşmeler Yönetmeliği)**, **6698 sayılı KVKK**, **ETBİS / İYS** ve **Sanal POS** gerekliliklerine tam uyumlu hale getirilmesi için hazırlanmış teknik ve içerik uygulama listesidir.

---

## 1. Mevcut Durum ve Tespit Edilen Kritik Eksikler

| Alan | Mevcut Durum | Yapılması Gereken |
| :--- | :--- | :--- |
| **Marka / Telif Bilgisi** | Footer'da `© 2026 Zoyo Mobilya. Tüm hakları saklıdır.` yazıyor. | Resmi şirket unvanı ve **Pink Home** marka adı ile değiştirilmeli. |
| **Şirket Künyesi (ETK)** | Footer iletişim alanında adres kısmı boş (`-`), e-posta olarak `hilalaricioglu@gmail.com` kullanılıyor. | Tam Ticari Unvan, MERSİS No, Vergi Dairesi/No, açık fiziksel adres, KEP adresi ve kurumsal e-posta (`info@pinkhometr.com.tr`) eklenmeli. |
| **Ödeme Bilgisi Çelişkisi** | SSS bölümünde *"Sitemizde online ödeme alınmaz, havale/EFT ile ödeme yapılır."* yazıyor. | Online ödeme / Sanal POS açılacaksa metin güncellenmeli; ödeme kuruluşu, Visa/Mastercard/Troy ve 3D Secure logoları footer'a eklenmeli. |
| **Eksik Yasal Sayfalar** | Footer'da yalnızca 4 link mevcut (`KVKK`, `Gizlilik`, `Mesafeli Satış`, `Teslimat ve İade`). | **Ön Bilgilendirme Formu**, **Çerez Politikası**, **Kullanım Koşulları / Üyelik Sözleşmesi** ve **KVKK İlgili Kişi Başvuru Formu** eklenmeli. |
| **Çerez (Cookie) Yönetimi** | Aktif bir çerez onay/tercih banner'ı yok. | Zorunlu olmayan çerezler (GA4, Meta Pixel vb.) için **Kabul Et / Reddet / Tercihleri Yönet** seçenekli CMP mekanizması kurulmalı. |
| **Özel Üretim İstisnası** | Sitede *"Ölçüye özel üretim yapıyoruz"* ifadesi yer alıyor. | Mesafeli Sözleşmeler Yönetmeliği Md. 15/1-b uyarınca **ölçüye/isteğe özel üretim ürünlerde cayma hakkı bulunmadığı**, standart ürünlerde 14 gün cayma hakkı olduğu açıkça ayrılmalı. |
| **ETBİS Karekodu** | Footer'da ETBİS doğrulama alanı yok. | ETBİS kaydı tamamlanıp resmi doğrulama QR kodu/linki footer'a eklenmeli. |

---

## 2. Agent İçin Gerekli Şirket Bilgileri (Uygulama Öncesi Doldurulacak)

Agent, tüm yasal sayfalarda ve footer/iletişim bileşenlerinde aşağıdaki değişkenleri merkezi bir config dosyasından (örn. `legalConfig.ts` veya `.env`) çekmelidir:

- **Ticari Unvan:** `[ŞİRKET TAM UNVANI]`
- **Marka Adı:** `Pink Home`
- **MERSİS No:** `[MERSİS NO]`
- **Vergi Dairesi / No:** `[VERGİ DAİRESİ - VERGİ NO]`
- **Açık Adres:** `[TAM FİZİKSEL ADRES]`
- **Telefon / WhatsApp:** `[TELEFON NO]`
- **Kurumsal E-posta:** `info@pinkhometr.com.tr`
- **KVKK / KEP Adresi:** `[KEP ADRESİ]` / `kvkk@pinkhometr.com.tr`
- **Ödeme Altyapısı:** `[PayTR / iyzico / NkolayPos vb.]`

---

## 3. Uygulama Checklist'i

### A. Acil Site Düzeltmeleri
- [ ] **Footer telif ve marka bilgisini düzelt:** `'© 2026 Zoyo Mobilya'` metnini resmi şirket unvanı ve `Pink Home` ile değiştir.
- [ ] **Footer ve İletişim sayfasına tam şirket künyesini ekle:** Ticari unvan, MERSİS no, vergi dairesi/no, açık adres (boş `'-'` düzeltilecek), KEP adresi ve telefon bilgisini ana sayfadan doğrudan erişilebilir hale getir.
- [ ] **Kurumsal e-posta adresine geç:** `hilalaricioglu@gmail.com` yerine `info@pinkhometr.com.tr` (ve KVKK başvuruları için `kvkk@pinkhometr.com.tr` veya KEP) kullan.
- [ ] **SSS ödeme maddesini ve fiyat etiketlerini güncelle:** Online ödeme açılacaksa `'online ödeme alınmaz'` metnini düzelt; tüm ürün fiyatlarında KDV dahil ibaresini ve nakliye/kurulum bilgisini netleştir.

### B. Zorunlu Yasal Sayfalar
- [ ] **Ön Bilgilendirme Formu sayfası ve dinamik şablonu oluştur:** Satıcı/alıcı bilgileri, ürün temel özellikleri, KDV dahil toplam tutar, kargo/teslimat süresi ve cayma hakkı özetini içersin.
- [ ] **Mesafeli Satış Sözleşmesi metnini mobilya ve özel üretime göre revize et:** Standart ürünlerde 14 gün cayma hakkı; ölçüye/isteğe özel üretim ürünlerde (Mesafeli Sözleşmeler Yönetmeliği Md. 15/1-b) cayma hakkı istisnası açıkça ayrılsın.
- [ ] **Teslimat, İptal ve İade Koşulları sayfasını netleştir:** Üretim/termin süresi, nakliye, kat çıkarma/kurulum şartları, hasarlı teslimat tutanağı prosedürü ve iade kargo/ücret iadesi (14 gün) süreci detaylandırılsın.
- [ ] **Kullanım Koşulları ve (varsa) Üyelik Sözleşmesi ekle:** Site kullanım kuralları, fikri mülkiyet hakları ve hesap oluşturma şartları footer'a eklensin.
- [ ] **Gizlilik ve Ödeme Güvenliği Politikasını güncelle:** SSL şifreleme, 3D Secure, kart bilgilerinin site sunucularında saklanmadığı ve ödeme kuruluşu altyapısı bilgisi yer alsın.

### C. Checkout ve Form Akışı (Kod Geliştirme)
- [ ] **Checkout ekranına zorunlu yasal onay kutularını ekle:** Ön Bilgilendirme Formu + Mesafeli Satış Sözleşmesi onay kutuları **önceden işaretlenmemiş** (`checked={false}`) olmalı ve tıklandığında ilgili dinamik sözleşme modal/detay olarak açılabilmelidir.
- [ ] **Sözleşme onay loglaması ve kalıcı veri saklayıcısı (e-posta) kur:** Onay zamanı (timestamp), IP adresi, kullanıcı/sipariş ID ve sözleşme versiyonunu veritabanında **en az 3 yıl** sakla; sipariş tamamlandığında doldurulmuş sözleşmeyi PDF/HTML olarak müşteriye e-posta ile gönder.
- [ ] **İletişim, teklif ve üyelik formlarına KVKK ve İYS kutuları ekle:** Her formda KVKK Aydınlatma Metni linki bulunsun; pazarlama/kampanya SMS, e-posta ve WhatsApp gönderimleri için ayrı, opsiyonel ve önceden işaretlenmemiş ticari elektronik ileti onay kutusu yer alsın.
- [ ] **İndirimli ürün fiyat geçmişini kontrol et:** Üstü çizili indirimli fiyatların (`-%30` vb.) mevzuat gereği son 30 gün içinde uygulanan en düşük fiyata göre hesaplandığını doğrula.

### D. KVKK ve Çerez Yönetimi
- [ ] **KVKK Aydınlatma Metni ve Açık Rıza Metnini ayır:** Veri sorumlusu kimliği, işlenen veri kategorileri, hukuki sebepler, 3. taraf aktarımları (kargo, sanal POS, sunucu/yurt dışı aktarımı varsa ilgili hukuki dayanak) ve KVKK Md. 11 hakları eksiksiz yazılsın.
- [ ] **KVKK İlgili Kişi Başvuru Formu ekle:** İndirilebilir PDF veya online başvuru sayfası oluştur; yazılı başvuru adresi, KEP ve e-posta kanallarını belirt.
- [ ] **Çerez Politikası sayfası ve Çerez Yönetim Banner'ı (CMP) ekle:** Zorunlu / Analitik / Pazarlama çerez kategorileri tanımlansın; kullanıcı açık rızası olmadan Google Analytics, Meta Pixel vb. takip scriptleri kesinlikle tetiklenmesin; footer'da her zaman erişilebilir `'Çerez Tercihleri'` linki bulunsun.

### E. Resmi Kayıtlar ve Sanal POS Hazırlığı
- [ ] **ETBİS kaydını tamamla ve karekodu footer'a yerleştir:** Ticaret Bakanlığı ETBİS üzerinden site kaydını yap ve resmi doğrulama linki/QR kodunu footer bileşenine ekle.
- [ ] **Ticari ileti gönderilecekse İYS kaydını ve entegrasyonunu yap:** `iys.org.tr` üzerinden hizmet sağlayıcı kaydını oluştur, form onaylarını İYS API veya paneli ile senkronize et.
- [ ] **Footer'a ödeme ve güvenlik logolarını ekle:** Ödeme kuruluşu logosu, Visa, Mastercard, Troy, 3D Secure logolarını ekle ve tüm sitede zorunlu HTTPS/SSL yönlendirmesini doğrula.

---

> **Not:** Bu checklist teknik ve mevzuat uyumluluğu için yol haritası niteliğindedir. Yasal sözleşme ve KVKK metinlerinin yayına alınmadan önce şirket bilgilerinize özel olarak bir hukukçu/avukat tarafından son kez kontrol edilmesi önerilir.
