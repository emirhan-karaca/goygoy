# Goygoy

WhatsApp sohbetlerinden hareketli bir yıl özeti hazırla. En çok kime yazdığını, sohbetlerin hangi günlerde hızlandığını ve en sık kullandığın kelimeyi keşfet. Bir sohbet seçerek ikinize özel bir hikâye de oluşturabilirsin.

**[Çevrimdışı HTML’i indir](https://github.com/emirhan-karaca/goygoy/releases/latest/download/Goygoy.html)** · **[Android APK’yı indir](https://github.com/emirhan-karaca/goygoy/releases/latest/download/Goygoy-Android.apk)** · [Sürüm notları ve SHA-256](https://github.com/emirhan-karaca/goygoy/releases/latest) · [Kullanım kılavuzu](docs/kullanim.md)

![Goygoy ana ekranı ve örnek yıl özeti](docs/goygoy.png)

## Nasıl başlarım?

| Yöntem | Gerekenler | İlk adım |
| --- | --- | --- |
| **Çevrimdışı** | Güncel Chrome veya Edge | İndirdiğin `Goygoy.html` dosyasını aç. **Demoyu izle** ile örneği dene veya WhatsApp’tan dışa aktardığın TXT ya da ZIP dosyalarını seç. |
| **Android önizlemesi** | Android 8+, ARM64, güncel WebView | [Telefonda kurulum](android/README.md) adımlarını izle. WhatsApp’tan bir sohbeti Goygoy’a paylaş veya bağlı cihaz eşleşmesiyle toplu seçim yap. |
| **Bilgisayarda toplu seçim** | Node.js 20+, internet bağlantısı | Aşağıdaki komutlarla yerel uygulamayı başlat. **WhatsApp ile bağlan** seçeneğine tıkla ve telefondan QR kodunu okut. |

### Bilgisayarda çalıştırma

```sh
git clone https://github.com/emirhan-karaca/goygoy.git
cd goygoy
npm ci
npm start
```

Windows’ta proje klasöründeki `baslat.cmd` dosyasını da çalıştırabilirsin. Tarayıcı otomatik açılır. Varsayılan adres [127.0.0.1:4173](http://127.0.0.1:4173). Bağlantıyı kapatmak için uygulamada **Bağlantıyı kes** seçeneğini kullan, ardından terminalde **Ctrl+C** tuşlarına bas.

## Hikâyende neler var?

<p align="center">
  <img src="docs/sohbetler.png" width="31%" alt="En çok yazılan beş sohbetin örnek sıralaması">
  <img src="docs/saatler.png" width="31%" alt="Gün ve saatlere göre yoğunluk haritası">
  <img src="docs/kelime.png" width="31%" alt="En sık yazılan kelime ve kullanım sayısı">
</p>

_Ekran görüntülerinde uygulamanın örnek verileri kullanıldı._

- **Kişisel istatistikler** — Yıl veya tarih aralığı seç. **Kim yazdı?** alanında kendi adını seçersen gönderdiğin mesajlar, **Herkes** seçeneğinde tüm katılımcıların mesajları sayılır. İkili özette seçtiğin sohbetin iki tarafını da görürsün.
- **Favoriler** — En sık kullandığın kelime, emojiler, erişilebilen GIF ve çıkartmalar kartlarda görünür. Dosyadan görsel önizleme için medyayı içeren ZIP gerekir.
- **Oynatma ve paylaşım** — Kartları kaydır, müziği seç veya detay grafiklerini aç. Göz simgesiyle adları, fotoğrafları, kelimeleri ve medya önizlemelerini gizle. Tek kartı 1080 × 1920 PNG olarak kaydet veya dört poster temasından birini seç.
- **Toplu seçim** — Kişileri ve grupları ara, sırala, filtrelenmiş sonuçları birlikte seç. Kayıtlı isimler eksikse VCF rehber dosyanı yerel olarak eşleştir. Ek geçmiş istekleri her sohbet için seçilen başlangıç gününe ulaşınca durur.

## Gizlilik ve kapsam

Çevrimdışı HTML, dosyaları tarayıcıda işler ve ağ bağlantısı kurmaz. Bağlı cihaz yöntemi WhatsApp ile iletişim kurar. Kendi cihazında çalışan uygulama WhatsApp’ın sunduğu geçmişi **seçimden önce** alabilir. Seçimin hangi sohbetlerin özete gireceğini belirler. Goygoy’un merkezi bir mesaj sunucusu yoktur.

- Yalnızca kendi başlattığın eşleşmeyi onayla. İşin bitince **Bağlantıyı kes** ile oturumu kapat ve WhatsApp’taki **Bağlı cihazlar** listesini kontrol et.
- Sohbet sayısı ve toplam aktarım boyutu için sabit bir kota yoktur. Çevrimdışı aktarımda her TXT için 40 MiB sınırı geçerlidir. Kullanılabilir geçmiş, profil fotoğrafları ve medya WhatsApp’ın sağladığı içerikle sınırlıdır. [Ayrıntılı sınırlar](docs/kullanim.md#aktarım-ve-analiz-sınırları)
- Android APK’sı yerel geliştirme anahtarıyla imzalanmış bir önizlemedir. İndirilen kopyaların bütünlüğünü sürümdeki `SHA256SUMS.txt` ile karşılaştırabilirsin.
- Goygoy bağımsız bir projedir. WhatsApp veya Meta ile resmî bağlantısı yoktur.

## Geliştirme

`npm run bundle` tek dosyalık çevrimdışı sürümü oluşturur. `npm run check` analiz, bağlantı ve arayüz kontrollerini çalıştırır. Chrome kuruluysa `npm run check:all` ile tarayıcı testlerini de çalıştırabilirsin.

[Katkı rehberi](CONTRIBUTING.md) · [Android derleme](android/README.md#kaynaktan-derleme) · [Güvenlik bildirimi](SECURITY.md)

## Lisans

Goygoy’un kendi kaynak kodu [Apache 2.0](LICENSE) lisanslıdır. Android APK’sı, içerdiği libsignal kitaplığı nedeniyle GPLv3 koşullarıyla dağıtılır. [Üçüncü taraf lisansları](THIRD_PARTY.md) ve [Android kaynak paketi](https://github.com/emirhan-karaca/goygoy/releases/latest/download/Goygoy-Android-source.zip) ayrıca sunulur.