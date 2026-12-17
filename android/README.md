# Goygoy Android

Örnek verilerle mobil önizleme · [Sohbet seçimi](preview/sohbet-secimi.png) · [Özet kartı](preview/ozet.png)

Android 8.0 ve üzeri, ARM64 ve güncel Android System WebView gerekir. Önizleme APK’sı yerel geliştirme anahtarıyla imzalanır. Uygulamada hata ayıklama kapalıdır. Bu sürüm mağaza dağıtımı için hazırlanmadı.

## Kurulum

1. [Son sürümden](https://github.com/emirhan-karaca/goygoy/releases/latest) `Goygoy-Android.apk` dosyasını indir. İstersen indirdiğin dosyanın SHA-256 değerini aynı sürümdeki `SHA256SUMS.txt` ile karşılaştır.
2. APK’yı aç. Android isterse kullandığın tarayıcıya veya dosya yöneticisine bu kurulum için izin ver. Kurulumdan sonra izni tekrar kapatabilirsin.
3. Hesap bağlamadan denemek için **Demoyu izle** seçeneğine dokun. Uzun basarak açılan uygulama kısayollarından da demoya, dosya seçimine veya eşleştirmeye ulaşabilirsin.

## Telefonda toplu seçim

1. Goygoy’da **WhatsApp ile bağlan** düğmesine dokun. Geçmişin başlangıcını ve bitişini seç. Numarayı ülke koduyla gir ve **Eşleştirme kodu al** seçeneğini kullan.
2. Kod oluştuğunda **Kodu kopyala ve WhatsApp’ı aç** düğmesine dokun (kodu bildirim çubuğundan da tek dokunuşla kopyalayabilirsin). Eşleştirme ve senkronizasyon boyunca yerel ön plan servisi bağlantıyı arka planda açık tutar. WhatsApp’ta **Bağlı cihazlar → Cihaz bağla → Telefon numarasıyla bağla** adımlarını izleyip kodu yapıştır. İstek **Chrome (Linux)** olarak görünebilir. Yalnızca kendi başlattığın isteği onayla ve kodu kimseyle paylaşma.
3. Goygoy’a geri dön (senkronizasyon arka planda tamamlanırsa bildirim alırsın). Ad veya numara ile ara, kişi ve grup filtrelerini kullan. **Tümünü seç** görünen sonuçlardan tarih aralığında mesaj içerenleri seçer. Filtre dışında kalan seçimler korunur.
4. Gerekirse **Eski mesajları iste** düğmesini kullan. Ek geçmiş istekleri her sohbet için başlangıç gününde durur. WhatsApp ilk eşleştirmede geçmişi kendi paketleriyle gönderir. Uygulama ilk paketlerde başlangıçtan eski mesajları saklamaz. Tarihi sonradan geriye alırsan tekrar geçmiş istemen veya o tarihle yeniden bağlanman gerekebilir.
5. **Sohbeti aktar** düğmesine dokun. **Kim yazdı?** bölümünde kendi adını kontrol et ve özeti aç. GIF, çıkartma ve profil fotoğraflarının yüklenmesi için bağlantıyı açık tut. **Ara** düğmesi, özete seçmediklerin dahil o oturumda eşitlenen sohbetleri tarar. Sonuçları tarih ve gönderenle süzebilirsin.
6. İşin bitince **Toplu seçim → Bağlantıyı kes** ile oturumu kapat. Android uygulamayı sonlandırdıysa WhatsApp’ta **Bağlı cihazlar** listesini kontrol et ve kalmışsa eşleşmeyi kaldır. Goygoy’a aktarılan özeti silmek için **Tümünü temizle** düğmesini kullan.

## Dosyadan çevrimdışı aktarım

WhatsApp’ta bir sohbet açıp **⋮ → Diğer → Sohbeti dışa aktar** yolunu izle. Paylaşım listesinden Goygoy’u seç. Goygoy’a paylaşılan TXT en fazla 40 MiB, ZIP en fazla 256 MiB olabilir; daha büyük paylaşımlar reddedilir. Goygoy’da **Dosya yükle** ile birden çok TXT veya ZIP de açabilirsin. Ayrı gönderilen medya dosyaları atlanır. GIF ve çıkartma analizinde medya içeren ZIP kullan. Aynı sohbetin iki kopyasını ekleme.

## Veri ve kapsam

- Goygoy bağımsız bir uygulamadır. WhatsApp tarafından desteklenen resmî bir istemci değildir. [Whatsmeow](https://pkg.go.dev/go.mau.fi/whatsmeow) ile çalışan bağlı cihaz desteği WhatsApp değişikliklerinden etkilenebilir. WhatsApp’ın gönderdiği geçmiş eksik olabilir.
- Bağlı cihaz onayı, seçim ekranından önce WhatsApp’ın sunduğu sohbet geçmişini uygulamaya açar. Seçim, özete hangi sohbetlerin gireceğini belirler. Oturum anahtarları bellekteki SQLite veritabanında tutulur. Mesaj analizi telefonun içinde yapılır. Ayrı bir Goygoy sunucusu yoktur.
- Uygulama WhatsApp’ın özel veritabanını açmaz. Rehber, SMS ve geniş depolama izni istemez. Rehberdeki ad WhatsApp’tan gelmezse **Tarih ve rehber** bölümünden VCF seçebilirsin.
- Bağlı cihaz modunda sohbet sayısı veya 90 MB aktarım eşiği yoktur. Kullanılabilir telefon belleği ve WhatsApp’ın sağladığı veriler pratik sınırları belirler. Ek geçmiş istekleri tek dokunuşta sohbet başına en fazla dört tur, tur başına 100 mesaj ister. Gerekirse tekrar istenebilir.
- Bir kez görüntülenen medya dışarıda kalır. Bağlı cihazda tek GIF veya çıkartma için indirme sınırı 16 MiB. İndirilemeyen medyada varsa küçük resim kullanılır. Desteklenen Lottie çıkartmalarından cihazda tek kare oluşturulur. Profil fotoğrafları WhatsApp’ın izin verdiği ölçüde görünür.
- Paylaş düğmesi, oluşturulan PNG’yi uygulamanın özel önbelleğinde tutar ve yalnızca seçtiğin uygulamaya geçici okuma izni verir. Bir günden eski kartlar sonraki açılışta temizlenir. İndir düğmesi Android 10 ve üzerinde kartı depolama izni istemeden `Pictures/Goygoy` galerisine kaydeder. Eski sürümlerde dosya seçici açılır. Dosyaya kaydettiğin veya başka uygulamaya gönderdiğin kopyaları Goygoy silemez.
- Bağlı cihaz modunda Go kitaplığı özetleri telefonda hesaplar. Özet için WebView’a istatistikler, arama için eşleşen sonuç sayfası aktarılır. GIF ve çıkartmaların geçici indirme önbelleği en fazla 32 MiB tutar.
- Arşiv araması cihazda yapılır. Sorgular ve sonuçlar diske yazılmaz. Oturum kapandığında arama sonuçları temizlenir.
- Bildirim izni, eşleştirme kısayolunu ve arka plan ilerlemesini görmeni sağlar. Eşleştirme kodu bildirim metninde gösterilmez. Kopyalama işlemi için telefonun kilidini aç.

## Kaynaktan derleme

JDK 17 veya 21, Android SDK 35, NDK 28.2.13676358 ve Go 1.27.5 gerekir. SDK konumunu `ANDROID_HOME` ile belirt. Go komutu PATH içinde olmalı. Alternatif olarak Gradle’a `-PgoBin=...` ile çalıştırılabilir dosyanın tam yolunu ver. Proje kökünden PowerShell’de çalıştır.

```powershell
.\android\gradlew.bat -p android :app:assemblePreview :app:lintPreview
```

Linux ve macOS üzerinde proje kökünden `sh android/gradlew -p android :app:assemblePreview :app:lintPreview` çalıştır. Gradle, Go kitaplığını, lisans metinlerini ve paylaşılan web dosyalarını otomatik hazırlar. Çıktı `android/app/build/outputs/apk/preview/app-preview.apk` konumundadır. Aynı uygulamanın üzerine güncelleme için aynı imza anahtarını kullan.

[Sürüm paketindeki](https://github.com/emirhan-karaca/goygoy/releases) `Goygoy-Android-source.zip` arşivi, Go bağımlılıklarını `android/link/vendor/` altında içerir. Git üzerinden indirdiysen Go modülleri ilk derlemede edinilir. Arşivi yeniden hazırlamak için `android/link` altında `go mod vendor` çalıştır. [Lisans ayrıntıları](../THIRD_PARTY.md)

Yerel bağlantı testleri sentetik sohbetlerle çalışır. SQLite için C derleyicisi gerekir. Testler kişisel bir WhatsApp oturumu açmaz.

```powershell
Set-Location android/link
$env:CGO_ENABLED = "1"
go test ./...
go vet ./...
Set-Location ../..
npm run check
```

WebView ve çıkartma testleri için x86_64 emülatörünü açıp aşağıdaki komutu çalıştır. Telefon paketi varsayılan olarak ARM64 için derlenir.

```powershell
.\android\gradlew.bat -p android "-PtargetAbi=x86_64" :app:connectedDebugAndroidTest
```
