# Değişiklik günlüğü

Bu proje [Anlamsal Sürümleme](https://semver.org/lang/tr/) kurallarını izler. Sürüm notları ve indirilebilir dosyalar [GitHub sürümlerinde](https://github.com/emirhan-karaca/goygoy/releases) yer alır.

## [1.3.2] — 2026-12-17

### Düzeltmeler

- **Küçük ekran düzeni:** Hikâye oynatıcısı 320×568 gibi kısa ekranlarda son posterdeki “Detayları gör” ve “Kendi özetini oluştur” düğmelerini, ikili hikâye düğmelerini ve ilk kartın alt satırını kırpmıyor; kart genişliği kullanılabilir yüksekliğe göre ölçekleniyor. Arşiv arama penceresi kısa ve yatay ekranlarda sonuç listesini, “Daha fazla sonuç” düğmesini ve gizlilik notunu görünür tutuyor; kompakt başlık düzeni eklendi. Android’de 320 px başlıkta logo ile “Ara” çakışması ve “Nasıl çalışır?” satır kırılması giderildi; çentik/durum çubuğu güvenli alanları diyaloglara ve yatay hikâyeye uygulandı.
- **Erişilebilirlik ve klavye:** Hikâyede son karta geçerken odak düğmeden kopmuyor; klavye odağı oynatıcıya girdiğinde otomatik ilerleme duraklıyor. Zaman çizelgesi tek sekme durağına indirildi (ok tuşlarıyla gezinme), 20 px etkin yükseklik kazandı ve dokunmatikte yanlışlıkla tıklanmaya karşı devre dışı bırakılıp büyük ileri/geri düğmelerine bırakıldı. Rapor grafiği tek sekme duraklı, ok tuşlarıyla gezilebilir ve dokunmatikte tüm grafik alanından en yakın sütunu seçebiliyor. Isı haritası kartına ekran okuyucular için tablo alternatifi eklendi; tema düğmeleri, rapor başlığı, grafik görünüm düğmeleri ve arşiv örnekleri gibi küçük hedeflerin dokunma alanları büyütüldü. Mobil form alanları iOS’ta otomatik yakınlaştırmayı önlemek için 16 px yapıldı.
- **Güvenli geri alma ve onaylar:** Sohbet kaldırma ve “Tümünü temizle” işlemleri 8 saniyelik “Geri al” bildirimi sunuyor. “Bağlantıyı kes” ve WhatsApp aktarımının mevcut dosya sohbetlerinin yerine geçmesi artık onay penceresi istiyor. İçe aktarma sorunları ilk üçle sınırlanan bitişik metin yerine kapatılabilir, dosya bazlı bir listede gösteriliyor.
- **Bağlam koruma:** Arşiv araması artık raporun, bağlı cihaz seçicisinin veya sohbet ekleme ekranının üzerine katmanlanıyor; kapatıldığında odak aramayı açan düğmeye dönüyor ve alttaki ekran kaybolmuyor.
- **Arama ve performans:** Çevrimdışı arşiv araması katlanmış kelime dizinini işçi içinde bir kez hazırlayıp sorgularda yeniden kullanıyor (60 bin satırlık ölçümde sorgu ~650 ms’den ~10 ms’ye indi); Node köprüsü de mesaj başına token önbelleği tutuyor. Sohbet ekleme ekranındaki özet her filtre değişiminde yeniden hesaplanmıyor. Çok büyük dosyalarda arama sırasında ana iş parçacığı bloklanmıyor.
- **Türkçe ve platform tutarlılığı:** Büyük harfli Türkçe sorular (`TAMAM Mİ`, `NASILSIN`, `SEN MİSİN`) artık JS’de de soru sayılıyor ve Android ile aynı sonucu veriyor. Düz metin olarak yazılan `GIF`, `video`, `fotoğraf` gibi mesajlar köprüde ve Android’de medya sayılmıyor. Android bağlı cihazda anket, etkinlik, buton/lista yanıtı, canlı konum, kartvizit, sipariş gibi mesaj türleri sayılıyor; eski mesaj isteği view-once/desteklenmeyen paketlerde takılmıyor; arşiv aramasında medya yer tutucuları bulunuyor; sohbet listesi seçilen aralıktaki en son tarihi gösteriyor; çok satırlı mesajlar, sistem notları ve 4.000+ gönderen sınırı JS ile eşleşiyor.
- **Güvenlik ve bellek:** Android medya indirmesi göndericinin bildirdiği dosya boyutuna güvenmek yerine indirme sırasında 16 MiB bayt sınırı uyguluyor; paylaşılan TXT 40 MiB, ZIP 256 MiB akış sınırıyla WebView’a aktarılmadan önce denetleniyor. Köprü `/wa-bridge.js` yanıtı yalnızca yerel sayfa origin’ine token veriyor ve çapraz site script isteklerini reddediyor; Node arama sayfalama uç noktası aralık dışı `offset` değerini toplamla sınırlıyor. Medya kaynak önbellekleri ve küçük resim boyutları sınırlandı.
- **PNG dışa aktarma:** Uzun sohbet adı, ifade ve alt başlıklar kart PNG’sinde sessizce kırpılmıyor; punto küçültülerek sığdırılıyor, gerekiyorsa üç noktayla kısaltılıyor. “Ay ay 1 numaran” kartında iki satırlık alt başlıkta ay ızgarası lejantla çakışmıyor.
- **Altyapı:** `npm run verify-release` sürüm, CHANGELOG, README ve çevrimdışı paket tutarlılığını sürüm öncesinde denetliyor; CI Android Go işi Node kurup `go test -race` ve zorunlu JS↔Go eşdeğerlik denetimi çalıştırıyor. Hikâye ve arşivdeki hareket azaltma, odak halkaları, gölge/geçiş ve tipografi ayrıntıları iyileştirildi.

## [1.3.1] — 2026-12-17

### Düzeltmeler

- **Favori çıkartma önizlemesi (Android bağlı cihaz):** Aynı çıkartmanın sonradan gelen kopyaları ve küçük resmi mevcut kayda ekleniyor; son kullanılan çıkartmalar indirme yolu olarak kullanılıyor. Desteklenen Lottie çıkartmaları cihazda bir önizleme karesine dönüştürülüyor. Favori dosya açılamazsa erişilebilen başka bir gönderi “Öne çıkan çıkartma” başlığı ve kendi kullanım sayısıyla gösteriliyor.
- **İmza kelimeleri:** Yalnızca seçilen kişinin kendi yazdığı mesajlardan seçiliyor; kelimenin kişide en az iki kez geçmesi ve kullanım oranının diğerlerinden yüksek olması gerekiyor. Bağlı cihazda iletilen metinler, yanıtlardaki alıntılar, sistem notları, dosya ek adları ve bağlantılar kişisel imzaya girmiyor; iletilen mesajlar mesaj sayısında ve arşiv aramasında kalıyor. Kalabalık gruplarda imzalar sayfalara bölünüyor ve seçilen kişi ilk sırada görünüyor.
- **Tarih aralığı ve ödüller:** Gece yarısına taşan mesaj serileri, çift mesajlar ve uzun sessizlikler seçili günlere göre sayılıyor. Emoji Ekonomisti toplam emoji yerine mesaj başına emoji oranını kullanıyor.
- **Arşiv araması:** Android’de aynı saniyeye denk gelen mesajların sayfalama sırası sabitlendi. Kaynak değiştirildiğinde gönderen listesi düzeliyor; bağlantı kesilince canlı sonuçlar, sorgu ve filtreler temizleniyor.
- **Emülatör testleri:** `-PtargetAbi=x86_64` ile x86_64 test derlemesi eklendi; telefon paketi ARM64 olarak kalıyor. Android uygulaması Lottie Android 6.7.1 bağımlılığını içerir ve üçüncü taraf bildirimleri güncellendi.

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

[1.3.2]: https://github.com/emirhan-karaca/goygoy/releases/tag/v1.3.2
[1.3.1]: https://github.com/emirhan-karaca/goygoy/releases/tag/v1.3.1
[1.3.0]: https://github.com/emirhan-karaca/goygoy/releases/tag/v1.3.0
[1.2.0]: https://github.com/emirhan-karaca/goygoy/releases/tag/v1.2.0
