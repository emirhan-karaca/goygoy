# Değişiklik günlüğü

Bu proje [Anlamsal Sürümleme](https://semver.org/lang/tr/) kurallarını izler. Sürüm notları ve indirilebilir dosyalar [GitHub sürümlerinde](https://github.com/emirhan-karaca/goygoy/releases) yer alır.

## [1.3.0] — 2026-12-15

### Eklenenler

- **Kişilik ve ödül kartları** — Kişisel özetlerde “Ödül dolabın”, ikili ve grup özetlerinde “İkili ödüller” / “Grup ödülleri” kartları: Çift Mesaj CEO’su, Kaos Bakanı, Emoji Ekonomisti, Meme Lord, Gece Kuşu, Sohbet Katili; grup sohbetlerinde ayrıca MVP ve Hayalet. Kartlar PNG olarak dışa aktarılabilir ve gizli görünümde adları/kelimeleri saklar.
- **Arşivde arama** — Tam kelime, yer tutan tırnaklı ifadeler, `*` önekleri, birden çok terim, tarih aralığı ve gönderen filtresi; Türkçe karakter/aksan katlama ve en yeni önce sıralama. Çevrimdışı TXT/ZIP dosyalarında, Node köprüsünde ve Android’in Go bağlantı kitaplığında yerel olarak çalışır; sonuçlar sayfalanır ve eşleşmeler vurgulanır.
- **Daha zengin kelime analizi** — Kelime bulutu, iki/üç kelimelik ifadeler ve log-odds tabanlı imza kelimeleri; detaylı özete kelime, ifade ve imza bölümleri eklendi.
- **Örnek hikâye** — Demo 23 karta çıkarıldı; yeni ifade, kelime bulutu, imza ve ödül kartları ile arama penceresi örnek verilerle gösterilir. Kullanım kılavuzu ve README yeni özelliklerle güncellendi.

## [1.2.0] — 2026-12-15

İlk herkese açık sürüm.

### Eklenenler

- **Çevrimdışı HTML (`Goygoy.html`)** — Tek dosyada çalışan, ağ bağlantısı kurmayan yıl özeti. TXT ve ZIP aktarımı, tarih ve gönderen filtreleri, animasyonlu kartlar, etkileşimli detay grafikleri, dört poster teması ve 1080 × 1920 PNG dışa aktarma.
- **Android uygulaması (`Goygoy-Android.apk`)** — Android 8.0+ ve ARM64 için. WhatsApp paylaşım menüsünden sohbet alma, bağlı cihaz eşleştirmesiyle toplu sohbet seçimi, cihaz üzerinde Go ile özetleme, PNG kaydetme ve paylaşma.
- **Yerel WhatsApp Web bağlantısı** — Bilgisayarda QR kod ile eşleşme, sohbet seçimi, VCF rehber eşleştirmesi ve sohbet başına seçilen başlangıç gününde duran geçmiş istekleri.
- **Favori kartları** — En sık kullanılan kelimeler, emojiler, erişilebilen GIF ve çıkartmalar; profil fotoğrafları ve beş farklı müzik düzenlemesi.
- **Gizli görünüm** — Adları, fotoğrafları, kelimeleri ve medya önizlemelerini tek dokunuşla gizleme; özete dönüldüğünde seçimi koruma.
- **Açık kaynak belgeleri** — Apache 2.0 lisansı, üçüncü taraf bildirimleri, güvenlik politikası, katkı rehberi ve kullanım kılavuzu.

### Düzeltmeler

- Sohbet seçimindeki sabit sınırlar (60 sohbet, 90 MB toplam aktarım, ilk 20 sohbette geçmiş) kaldırıldı; büyük aktarımlar parçalar hâlinde işleniyor.
- Rehberdeki kayıtlı adlar numaranın önüne geçirildi; eksik adlar için VCF eşleştirmesi eklendi.
- Android bağlantı kitaplığı GIF ve çıkartma önizlemelerini gerçek boyutlarına göre denetliyor ve geçici önbelleği 32 MiB içinde tutuyor.
- Sohbet bazlı geçmiş durdurma, profil fotoğrafı eşleştirmesi ve GIF sıralaması düzeltildi.

### Notlar

- Android APK’sı yerel geliştirme anahtarıyla imzalanmış bir önizlemedir; mağaza dağıtımı için hazırlanmadı. Paket, içerdiği `libsignal` nedeniyle GPLv3 koşullarıyla dağıtılır; kaynak paketi her sürümle birlikte yayımlanır.
- Kullanılabilir geçmiş, profil fotoğrafları ve medya WhatsApp’ın sağladığı içerikle sınırlıdır.

[1.3.0]: https://github.com/emirhan-karaca/goygoy/releases/tag/v1.3.0
[1.2.0]: https://github.com/emirhan-karaca/goygoy/releases/tag/v1.2.0
