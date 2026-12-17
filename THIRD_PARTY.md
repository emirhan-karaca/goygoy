# Bileşenler ve lisanslar

Goygoy’un özgün kaynak kodu [Apache License 2.0](LICENSE) ile sunulur. [NOTICE](NOTICE) dosyasıyla birlikte dağıtılır. Bağımlılıklar kendi lisanslarını korur.

## Çevrimdışı web sürümü

- [Outfit](https://github.com/Outfitio/Outfit-Fonts) © 2021 The Outfit Project Authors. Latin ve Latin Extended yazı tipleri [SIL Open Font License 1.1](dist/art/outfit-OFL.txt) kapsamındadır.
- Tek dosyalık `Goygoy.html` kendi içinde Apache 2.0, NOTICE ve yazı tipi lisansını taşır. Müzik Web Audio ile cihazda üretilir.

## Yerel WhatsApp Web bağlantısı

Yerel sunucunun doğrudan bağımlılıkları [Baileys](https://github.com/WhiskeySockets/Baileys) ve [node-qrcode](https://github.com/soldair/node-qrcode) MIT lisanslıdır. Tarayıcı testlerinde [Playwright](https://github.com/microsoft/playwright) kullanılır (Apache 2.0). Bunlar npm üzerinden kurulur. Çözümlenen sürümler ve lisans bilgileri [package-lock.json](package-lock.json) içindedir. Bu paketler tek dosyalık çevrimdışı sürüme eklenmez.

## Android

- [Lottie Android](https://github.com/airbnb/lottie-android) 6.7.1 (Airbnb, Apache 2.0) hareketli vektör çıkartmalarından cihazda bir önizleme karesi üretir.
- [AndroidX](https://android.googlesource.com/platform/frameworks/support/) ve [Kotlin](https://github.com/JetBrains/kotlin) bileşenleri Apache 2.0 kapsamındadır. Derleme için kullanılan [Gradle Wrapper](https://github.com/gradle/gradle) da Apache 2.0 lisanslıdır.
- [whatsmeow](https://pkg.go.dev/go.mau.fi/whatsmeow) ve [go.mau.fi/util](https://pkg.go.dev/go.mau.fi/util) Mozilla Public License 2.0 kapsamındadır. [go-sqlite3](https://github.com/mattn/go-sqlite3) MIT lisanslıdır.
- Yerel bağlantı kitaplığı [go.mau.fi/libsignal](https://pkg.go.dev/go.mau.fi/libsignal) v0.2.3 içerir. Birleşik APK [GNU GPL sürüm 3](https://www.gnu.org/licenses/gpl-3.0.html) koşullarıyla dağıtılır. Goygoy’a ait kaynak dosyaları ayrıca Apache 2.0 ile kullanılabilir. [Apache Software Foundation’ın uyumluluk açıklaması](https://www.apache.org/licenses/GPL-compatibility.html) bu ayrımı açıklar.
- Sürümler [go.mod](android/link/go.mod) ve [go.sum](android/link/go.sum) içinde sabitlenir. Gradle’ın `nativeNotices` görevi, Go çalışma zamanı ve pakete bağlanan modüllerin bildirimlerini APK içindeki `assets/THIRD_PARTY_NOTICES.txt` dosyasına yazar. Apache lisansı ve proje bildirimleri de `assets/` altındadır.
- Her yayımlanan APK ile aynı [sürüm sayfasında](https://github.com/emirhan-karaca/goygoy/releases) `Goygoy-Android-source.zip` yer alır. Uygulama kaynaklarını, derleme betiklerini ve o sürümdeki Go bağımlılıklarının kaynaklarını içerir. Aynı sürümü seçip [Android derleme adımlarını](android/README.md#kaynaktan-derleme) izle. İmzalama anahtarları dağıtılmaz.

WhatsApp ve Meta adları ilgili sahiplerine aittir. Goygoy bağımsız bir projedir.
