# Goygoy’a katkı

Sorun bildirirken kullandığın sürümü, işletim sistemini, aktarım yöntemini, beklenen davranışı ve tekrar adımlarını yaz. Test için uydurma adlar ve mesajlarla en küçük örneği oluştur. Gerçek sohbet, VCF, WhatsApp kimliği, telefon numarası, QR kodu veya oturum kaydı paylaşma. Güvenlik sorunları için [özel bildirim yolunu](SECURITY.md) kullan.

## Yerel geliştirme

Node.js 20 veya üzeri ve npm gerekir. Proje kökünde aşağıdaki komutları çalıştır.

```sh
npm ci
npm run check
npm start
```

- `dist/` düzenlenebilir statik uygulamadır. `engine.js` ayrıştırma ve istatistikleri, `import.js` dosya seçimini, `main.js` hikâyeyi ve sesi, `details.js` grafikleri, `save.js` PNG üretimini yönetir.
- `bridge/` bilgisayardaki yerel sunucuyu, Baileys oturumunu ve seçiciyi içerir. `node bridge/server.mjs --no-open` ile tarayıcı açmadan çalıştırabilirsin.
- `android/app/` paylaşım ve WebView katmanını, `android/link/` Go tabanlı bağlı cihaz uygulamasını içerir. [Android geliştirme](android/README.md#kaynaktan-derleme)
- `npm run bundle` betik bütünlük değerlerini yeniden hesaplar ve `Goygoy.html` üretir. Üretilen HTML, APK, oturum dosyaları ve imza anahtarları Git’e eklenmez.

## Kontroller

| Komut | Kapsam |
| --- | --- |
| `npm run check` | Tek dosyalık çıktı, TXT ve ZIP analizi, yerel sunucu, eşleşme ve arayüz senaryoları |
| `npm run test:browser` | Gerçek Chrome’da çevrimdışı çalışma, toplu seçim, gizlilik, hareketler ve PNG çıktısı |
| `npm run check:all` | İki kontrol kümesi birlikte |
| `go test ./...` ve `go vet ./...` | `android/link` içinde yerel senkronizasyon ve özetleme. Go, Node.js, CGO ve bir C derleyicisi gerekir. |

Tarayıcı testleri kurulu Google Chrome’u kullanır. Başka bir Chromium tabanlı tarayıcı için `CHROME_PATH` ortam değişkenine çalıştırılabilir dosyanın tam yolunu ver. Testler yapay verilerle çalışır ve WhatsApp hesabı istemez.

## Değişiklik gönderirken

1. Hata düzeltmesinde sorunu yeniden üreten bir test ekle. Ortak hesaplar değiştiğinde web ve Android sonuçlarını karşılaştır.
2. Arayüz değişikliklerini küçük ekranda, hareket azaltma açıkken ve gizli görünümde dene. Ekran görüntülerinde yalnızca demo verisi kullan.
3. Değişikliğin kullanıcıya etkisini, çalıştırdığın kontrolleri ve doğrulayamadığın noktaları pull request açıklamasında belirt.