<p align="center">
  <img src="docs/banner.png" alt="Goygoy — WhatsApp sohbetlerini yıl hikâyene dönüştür" width="100%">
</p>

<p align="center">
  <a href="https://github.com/emirhan-karaca/goygoy/releases/latest"><img alt="Son sürüm" src="https://img.shields.io/github/v/release/emirhan-karaca/goygoy?style=flat-square&color=8b5cf6&labelColor=1b1630&label=s%C3%BCr%C3%BCm"></a>
  <a href="LICENSE"><img alt="Lisans: Apache 2.0" src="https://img.shields.io/github/license/emirhan-karaca/goygoy?style=flat-square&color=cbff4c&labelColor=1b1630&label=lisans"></a>
  <a href=".github/workflows/ci.yml"><img alt="Test durumu" src="https://img.shields.io/github/actions/workflow/status/emirhan-karaca/goygoy/ci.yml?branch=main&style=flat-square&labelColor=1b1630&label=testler"></a>
  <img alt="Platform: Web ve Android" src="https://img.shields.io/badge/platform-Web%20%C2%B7%20Android-ff8fbf?style=flat-square&labelColor=1b1630">
  <img alt="Gizlilik: veri cihazda kalır" src="https://img.shields.io/badge/gizlilik-veri%20cihazda%20kal%C4%B1r-8b5cf6?style=flat-square&labelColor=1b1630">
</p>

<p align="center">
  <b>WhatsApp sohbetlerini cihazında işleyip paylaşılabilir bir yıl özetine dönüştür.</b><br>
  En çok kime yazdığın, en yoğun saatlerin, favori kelimelerin, kazandığın unvanlar ve arşivindeki eski mesajlar — hepsi tek bir hikâyede.
</p>

<p align="center">
  <a href="https://github.com/emirhan-karaca/goygoy/releases/latest/download/Goygoy-Android.apk"><img alt="Android APK indir" src="https://img.shields.io/badge/Android_APK-%C4%B0ndir-8b5cf6?style=for-the-badge&logo=android&logoColor=white&labelColor=1b1630"></a>
  <a href="https://github.com/emirhan-karaca/goygoy/releases/latest/download/Goygoy.html"><img alt="Çevrimdışı HTML indir" src="https://img.shields.io/badge/%C3%87evrimd%C4%B1%C5%9F%C4%B1_HTML-%C4%B0ndir-cbff4c?style=for-the-badge&logo=html5&logoColor=1b1630&labelColor=1b1630"></a>
  <a href="https://emirhan-karaca.github.io/goygoy/"><img alt="Canlı demoyu aç" src="https://img.shields.io/badge/Canl%C4%B1_demo-A%C3%A7-ff8fbf?style=for-the-badge&logo=googlechrome&logoColor=1b1630&labelColor=1b1630"></a>
</p>

<p align="center">
  <a href="https://github.com/emirhan-karaca/goygoy/releases/latest">Sürüm notları</a> ·
  <a href="docs/kullanim.md">Kullanım kılavuzu</a> ·
  <a href="android/README.md">Android kurulumu</a> ·
  <a href="CHANGELOG.md">Değişiklik günlüğü</a>
</p>

> **Yeni — v1.3.2:** Küçük ekranlarda hikâye ve arşiv düzeni, klavye odağı, dokunma hedefleri, güvenli geri alma/onaylar, Türkçe büyük harf soru tespiti ve Android bağlı cihaz tutarlılığı düzeltildi; arşiv arama büyük dosyalarda belirgin biçimde hızlandı. Ayrıntılar [sürüm notlarında](https://github.com/emirhan-karaca/goygoy/releases/tag/v1.3.2).

![Goygoy ana ekranı ve örnek yıl özeti](docs/goygoy.png)

## Neler var?

| | Özellik | Ne yapar? |
| :---: | --- | --- |
| 🎞️ | **Yıl hikâyesi** | Mesaj sayından en yoğun güne, sohbet sıralamasından saat haritasına kadar kart kart ilerleyen, müzikli ve animasyonlu bir özet. |
| 💬 | **Kişisel istatistikler** | Yıl veya tarih aralığı seç. **Kim yazdı?** alanında kendi adını seçersen yalnızca senin mesajların, **Herkes** seçeneğinde tüm katılımcıların mesajları sayılır. İkili özette sohbetin iki tarafını da görürsün. |
| 🧩 | **Favoriler** | En sık kullandığın kelimeler, emojiler ve erişilebilen GIF ile çıkartmalar doğrudan kartlarda görünür. Dosyadan görsel önizleme için medyayı içeren ZIP gerekir. |
| ☁️ | **Kelime analizi** | Kelime bulutu, iki ve üç kelimelik sık ifadeler ve sana özel imza kelimeleri. İkili ve grup özetlerinde her katılımcının kendi imza kelimeleri listelenir. |
| 🏆 | **Kişilik ve ödüller** | Çift Mesaj CEO’su, Kaos Bakanı, Emoji Ekonomisti, Meme Lord, Gece Kuşu ve Sohbet Katili. Grup özetlerinde ayrıca MVP ile Hayalet unvanları katılımcılara dağıtılır. |
| 🔎 | **Arşivde arama** | Tam kelime, “tırnaklı ifade”, önek*, tarih aralığı ve gönderen filtresiyle arama; Türkçe karakter ve aksan katlama, en yeni önce sıralama. Çevrimdışı dosyalarda ve bağlı cihaz arşivinde çalışır. |
| 📊 | **Detay grafikleri** | Saat, gün ve ay kırılımını gösteren etkileşimli grafikler; yanıt süresi, sohbet başlatma oranı ve yazışma alışkanlıkları. |
| 🎨 | **Oynatma ve paylaşım** | Kartları kaydır, müziği seç veya duraklat. Göz simgesiyle adları, fotoğrafları, kelimeleri ve medya önizlemelerini gizle. Tek kartı 1080 × 1920 PNG olarak kaydet ya da dört poster temasından birini seç. |
| 👥 | **Toplu seçim** | Kişileri ve grupları ara, sırala, filtreye uyan sonuçları birlikte seç. Kayıtlı isimler eksikse VCF rehber dosyanı yerel olarak eşleştir. Ek geçmiş istekleri her sohbet için seçilen başlangıç gününe ulaşınca durur. |

## Ekran görüntüleri

<p align="center">
  <img src="docs/sohbetler.png" width="31%" alt="En çok yazılan beş sohbetin örnek sıralaması">
  <img src="docs/saatler.png" width="31%" alt="Gün ve saatlere göre yoğunluk haritası">
  <img src="docs/kelime.png" width="31%" alt="En sık yazılan kelime ve kullanım sayısı">
</p>
<p align="center">
  <img src="docs/ifadeler.png" width="31%" alt="En sık kullanılan iki kelimelik ifade ve sıralama">
  <img src="docs/kelime-bulutu.png" width="31%" alt="Sıklığa göre büyüyen kelimelerden kelime bulutu">
  <img src="docs/oduller.png" width="31%" alt="Ödül dolabın: Çift Mesaj CEO’su, Kaos Bakanı, Emoji Ekonomisti, Meme Lord, Gece Kuşu, Sohbet Katili">
</p>
<p align="center"><sub>Web ve çevrimdışı HTML — örnek verilerle kartlar</sub></p>

<p align="center">
  <img src="docs/arama.png" width="62%" alt="Arşivde arama penceresi: kahve* önekiyle dört sonuç, tarih aralığı ve gönderen filtresi">
</p>
<p align="center"><sub>Arşivde arama — tam kelime, “tırnaklı ifade”, önek*, tarih aralığı ve gönderen filtresi</sub></p>

<p align="center">
  <img src="android/preview/sohbet-secimi.png" width="29%" alt="Android toplu sohbet seçimi ekranı">
  &nbsp;
  <img src="android/preview/ozet.png" width="29%" alt="Android özet kartı">
</p>
<p align="center"><sub>Android — toplu sohbet seçimi ve özet kartı</sub></p>

_Ekran görüntülerinde uygulamanın örnek verileri kullanıldı._

## Nasıl başlarım?

| Yöntem | Gerekenler | İlk adım |
| --- | --- | --- |
| **Çevrimdışı** | Güncel Chrome veya Edge | İndirdiğin `Goygoy.html` dosyasını aç. **Demoyu izle** ile örneği dene veya WhatsApp’tan dışa aktardığın TXT ya da ZIP dosyalarını seç; yüklediğin sohbetlerde **Ara** ile arşivde arama yap. |
| **Android önizlemesi** | Android 8.0+, ARM64, güncel WebView | [Telefonda kurulum](android/README.md) adımlarını izle. WhatsApp’tan bir sohbeti Goygoy’a paylaş veya bağlı cihaz eşleşmesiyle toplu seçim yap. |
| **Bilgisayarda toplu seçim** | Node.js 20+, internet bağlantısı | Aşağıdaki komutlarla yerel uygulamayı başlat. **WhatsApp ile bağlan** seçeneğine tıkla ve telefondan QR kodunu okut. |

### Bilgisayarda çalıştırma

```sh
git clone https://github.com/emirhan-karaca/goygoy.git
cd goygoy
npm ci
npm start
```

Windows’ta proje klasöründeki `baslat.cmd` dosyasını da çalıştırabilirsin. Tarayıcı otomatik açılır. Varsayılan adres [127.0.0.1:4173](http://127.0.0.1:4173). Bağlantıyı kapatmak için uygulamada **Bağlantıyı kes** seçeneğini kullan, ardından terminalde **Ctrl+C** tuşlarına bas.

## Gizlilik ve kapsam

Çevrimdışı HTML, dosyaları tarayıcıda işler ve ağ bağlantısı kurmaz. Bağlı cihaz yöntemi WhatsApp ile iletişim kurar. Kendi cihazında çalışan uygulama WhatsApp’ın sunduğu geçmişi **seçimden önce** alabilir. Seçimin hangi sohbetlerin özete gireceğini belirler. Goygoy’un merkezi bir mesaj sunucusu yoktur.

- Yalnızca kendi başlattığın eşleşmeyi onayla. İşin bitince **Bağlantıyı kes** ile oturumu kapat ve WhatsApp’taki **Bağlı cihazlar** listesini kontrol et.
- Sohbet sayısı ve toplam aktarım boyutu için sabit bir kota yoktur. Çevrimdışı aktarımda her TXT için 40 MiB sınırı geçerlidir. Kullanılabilir geçmiş, profil fotoğrafları ve medya WhatsApp’ın sağladığı içerikle sınırlıdır. [Ayrıntılı sınırlar](docs/kullanim.md#aktarım-ve-analiz-sınırları)
- Arşiv araması cihazda yapılır; sorgular ve sonuçlar diske yazılmaz. Çevrimdışı dosyalarda geçici arama dizini pencere kapanınca, bağlı cihaz oturumunda oturum kapatılınca bellekten silinir.
- Android APK’sı yerel geliştirme anahtarıyla imzalanmış bir önizlemedir. İndirilen kopyaların bütünlüğünü sürümdeki `SHA256SUMS.txt` ile karşılaştırabilirsin.
- Goygoy bağımsız bir projedir. WhatsApp veya Meta ile resmî bağlantısı yoktur.

## Geliştirme

`npm run bundle` tek dosyalık çevrimdışı sürümü oluşturur. `npm run check` analiz, bağlantı ve arayüz kontrollerini çalıştırır. Chrome kuruluysa `npm run check:all` ile tarayıcı testlerini de çalıştırabilirsin. Android bağlantı kitaplığı `android/link` altında Go testleriyle doğrulanır.

[Katkı rehberi](CONTRIBUTING.md) · [Android derleme](android/README.md#kaynaktan-derleme) · [Güvenlik bildirimi](SECURITY.md)

## Lisans

Goygoy’un kendi kaynak kodu [Apache 2.0](LICENSE) lisanslıdır. Android APK’sı, içerdiği libsignal kitaplığı nedeniyle GPLv3 koşullarıyla dağıtılır. [Üçüncü taraf lisansları](THIRD_PARTY.md) ve [Android kaynak paketi](https://github.com/emirhan-karaca/goygoy/releases/latest/download/Goygoy-Android-source.zip) ayrıca sunulur.
