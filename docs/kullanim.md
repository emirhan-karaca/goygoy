# Goygoy kullanım kılavuzu

## Android uygulaması

Android 8 ve üzeri ARM64 cihazlar için [kurulum ve derleme kılavuzu](../android/README.md) hazır. Uygulamada **WhatsApp ile bağlan** üzerinden telefon numaranla kod alıp eşleşmeyi onaylayabilir, ardından sohbetleri toplu seçebilirsin. Tek sohbeti WhatsApp’ın **Sohbeti dışa aktar** menüsünden Goygoy’a da gönderebilirsin. Android sürümü bilgisayar veya yerel sunucu gerektirmez.

## WhatsApp Web ile toplu seçim

1. Windows’ta doğrudan `baslat.cmd` dosyasına çift tıkla (bağımlılıkları eksikse kurar, sunucuyu başlatır ve varsayılan tarayıcıyı otomatik açar) veya Node.js 20 ve üzeri kuruluysa proje klasöründe şu komutları çalıştır.

```sh
npm ci
npm start
```

2. Tarayıcıda açılan sayfada **WhatsApp ile bağlan** butonuna tıkla. Varsayılan adres `http://127.0.0.1:4173`. Bu port doluysa terminalde gösterilen adresi kullan. Tarayıcının açılmasını istemiyorsan `node bridge/server.mjs --no-open` komutuyla başlat.
3. Varsayılan **Bu yıl** aralığı 1 Ocak’tan bugüne kadar olan mesajları kapsar. **Son 90 gün** veya **Özel** ile farklı başlangıç ve bitiş tarihleri seçebilirsin.
4. **QR kod ile bağlan** düğmesine bas. Telefonunda **WhatsApp → Bağlı Cihazlar → Cihaz Bağla** adımlarını izleyip kodu okut.
5. Başlangıçta hiçbir sohbet seçili değildir. Ada veya numaraya göre ara, **Kişiler**, **Gruplar** ya da **Seçili** filtresini kullan. Listeyi mesaj sayısına, son mesaj tarihine veya isme göre sıralayabilirsin. **Tümünü seç** o dönemde mesajı olan bütün sohbetleri seçer. Filtre uygulandığında **Sonuçları seç** ve **Sonuçları kaldır** yalnızca eşleşen sohbetlere uygulanır. **Tümünü temizle** filtre dışındakilerle birlikte bütün seçimleri kaldırır.
6. Başlangıç günü her sohbet için ayrı uygulanır. Daha eski mesajlar kaydedilmez. WhatsApp toplu geçmiş paketleri gönderebilir. Bir sohbet sınırı geçtiğinde Goygoy o sohbet için bir önceki paketi istemeyi bırakır. Başlangıç gününün tamamı ve diğer sohbetler işlenmeye devam eder.
   - Eksik geçmişi olan sohbetleri seçip **Eski mesajları iste** düğmesine basabilirsin. İşlemi durdurabilir veya tekrarlayabilirsin.
   - Tarihi geriye alırsan yeni sınır uygulanır. Önceki tarih aralığında hiç mesajı yüklenmemiş bir sohbette başlangıç kaydı yoksa istediğin tarihi seçerek yeniden bağlanman gerekebilir.
7. Seçim sayısını ve mesaj toplamını kontrol et. **… sohbeti aktar** düğmesiyle seçili dönemin istatistiklerini al. Daha önce dosyadan sohbet eklediysen aktarımın bu sohbetlerin yerine geçeceğini onaylayan bir pencere açılır. Ardından **Özetimi oluştur** ile hikâyeni izle. İleri veya geri gitmek için kartı yatay kaydırabilir, kapattığın özete aynı oturumda geri dönebilirsin. İşin bittiğinde **Bağlantıyı kes** diyerek cihaz eşleşmesini kaldır; bu işlem onay ister.

### Rehberde kayıtlı adlar

Kişisel sohbetlerde WhatsApp’ın ilettiği kayıtlı ad önceliklidir. Aynı kişinin farklı WhatsApp kimlikleri eşleştirilebildiğinde sohbetleri birleştirilir. Rehber adı yoksa mevcut sohbet adı, profil adı veya numara görünebilir.

Eksik adlar için telefon rehberini VCF (vCard) olarak dışa aktar. Bağlandıktan sonra **Rehber adları → VCF dosyası seç** ile dosyayı aç. Küçük ekranlarda önce **Tarih ve rehber** bölümünü genişlet. Dosya yalnızca açık sekmede okunur ve köprüye gönderilmez. Bir numara birden fazla farklı adla kayıtlıysa veya WhatsApp telefon numarasını vermediyse eşleştirme yapılmaz. **Kaldır** düğmesiyle dosya eşleşmelerini temizleyebilirsin. Özeti güncellemek için seçimi tekrar aktar.

## Çevrimdışı dosya yükleme

1. `Goygoy.html` dosyasını indirip güncel Chrome veya Edge ile aç. Kurulum gerekmez. Örnek yıl özeti için **Demoyu izle** seçeneğini kullan.
2. WhatsApp’ta istediğin sohbeti aç. Android’de üç nokta menüsünden **Diğer → Sohbeti dışa aktar**, iPhone’da kişi veya grup adından **Sohbeti Dışa Aktar** seçeneğini izle. Metin analizi için medyasız aktarım yeterli. GIF veya çıkartma önizlemesi istiyorsan medya içeren ZIP’i sakla.
3. **Sohbet ekle → Dosya yükle** ile bir veya birden fazla TXT ya da ZIP dosyasını birlikte seç. WhatsApp hesap bilgileri raporu veya şifreli yedek dosyaları bu biçime uygun değildir.
4. İlgili yılı veya **Özel tarih aralığı seç** alanından başlangıç–bitiş tarihlerini belirle. **Kim yazdı?** alanında kendi ismini seçersen sadece o isimle gönderilen mesajlar sayılır. **Herkes** seçiliyken tüm katılımcıların mesajları sayılır.
5. **Özetimi oluştur** ile başlat. Kartın yanlarına dokunarak veya yön tuşlarıyla ilerle. Ortaya dokunarak duraklat. Klavye odağı oynatıcıya girdiğinde otomatik ilerleme duraklar; odaktayken ok tuşlarıyla kart değiştirebilir, boşluk tuşuyla duraklatıp sürdürebilirsin. İstersen hoparlör simgesinden müziği aç.
6. İstediğin herhangi bir kartta üst çubuktaki indirme simgesiyle o kartı 1080 × 1920 Story PNG olarak indirebilirsin (göz maskesi ayarına saygı duyar). Son kartta 4 farklı poster teması (Mor–Lime, Gece Siyahı, Mercan, Nane) seçebilir ve **Kartı indir** ile paylaşılabilir özet PNG’si oluşturabilirsin. Ana özet kartında kişi ve grup adları, profil fotoğrafları ile mesaj metinleri yer almaz. Paylaşım tarayıcı desteğine bağlıdır.
7. **Sohbetleri ve tarihi değiştir** bölümündeki **Tümünü temizle** ile oturumu sıfırla. Tek bir sohbeti kaldırma ve tümünü temizleme işlemleri 8 saniye boyunca **Geri al** düğmesiyle geri alınabilir. Çevrimdışı sürümde sayfayı yenilemek de aynı sonucu verir. Bağlı cihaz oturumunu ayrıca kapat.

## Hikâye ve detaylar

- **Demoyu izle** ile 23 örnek kartı görebilirsin. Kendi hikâyende kart sayısı veriye göre değişir. Örneğin yalnızca bir aktif gün varsa o günün tarihi, en yoğun saatle birlikte gösterilir.
- **İkili özet** için sohbet sıralamasında veya **Detayları gör** bölümünde bir kişi ya da grup seç. Bu hikâyede en sık kullanılan kelimeler ve favori medya o sohbetin tüm katılımcılarını kapsar. Genel hikâyede ise **Kim yazdı?** seçimi geçerlidir.
- **Müzik** hoparlör düğmesiyle açılır. Solda görünen parça adına dokunarak Gece Lo-Fi, Gün Işığı, Neon, Goygoy ve Sakin Akış arasında geçebilirsin. Parçalar tarayıcıda üretilir. Duraklatma hem hikâyeyi hem müziği durdurur.
- **En sık kullanılan kelime** kartında birinci kelimeyi, sayısını ve onu izleyen dört kelimeyi görürsün. Büyük ve küçük harfler Türkçe kurallarıyla birleştirilir. Bağlantılar, rakam içeren ifadeler ve 64 karakteri aşan diziler sıralamaya girmez. Eşitlikte Türkçe alfabetik sıra kullanılır.
- **En sık kullanılan ifadeler** kartı iki ve üç kelimelik kalıpları (n-gram) gösterir. İfadeler her mesajın içinde yan yana geçen kelimelerden sayılır; yalnızca bağlaçlardan oluşan kalıplar listelenmez. **Kelime bulutu** kartında en sık kullanılan kelimeler büyüklükleri sıklıklarına göre ölçeklenerek dizilir; 20 karakterden uzun kelimeler buluta alınmaz.
- **İmza kelimelerin** için **Kim yazdı?** bölümünde kendi adını seç. Seçilen sohbetlerde ve tarih aralığında en az iki kez kullandığın, kelimelerin içinde başkalarına göre daha yüksek paya sahip sözcükler sıralanır. Yaygın bağlaçlar ve karşılaştırma puanı sıfır veya daha düşük olan sözcükler elenir. Yeterli veri yoksa kart gösterilmez. Grup özetlerinde kendi satırın varsa ilk sırada görünür.
- Bağlı cihazda WhatsApp’ın iletildi olarak işaretlediği metinler ve yanıtlardaki alıntılar imza kelimelerine katılmaz. İletilen mesajlar mesaj sayısında ve aramada kalır. Elle yapıştırılan metni WhatsApp kendin yazdığın bir mesaj gibi iletebilir.
- **Ödül dolabın** kartı bu yıl kazandığın unvanları gösterir: Çift Mesaj CEO’su (5 dakika içinde art arda gelen ek mesajlar), Kaos Bakanı (en fazla 2 dakika arayla en az 4 mesajlık hızlı seriler), Emoji Ekonomisti (mesaj başına emoji yoğunluğu), Meme Lord (GIF ve çıkartmalar), Gece Kuşu (22.00–05.59 arası mesaj payı) ve Sohbet Katili (ardından en az 60 dakika sessizlik gelen mesajlar). Eşiği dolduracak verisi olmayan unvanlar gösterilmez.
- **İkili ödüller** ve **Grup ödülleri** kartları aynı unvanları katılımcılara dağıtır. Üç ya da daha fazla kişinin yazdığı grup sohbetlerinde ayrıca **MVP** (en çok mesaj) ve **Hayalet** (en az mesaj) unvanları da verilir. Gizli görünümde katılımcı adları ve kelimeler gizlenir.
- **Medya** kartı en çok paylaşılan GIF’i veya çıkartmayı gösterir. İkisi de varsa düğmelerle aralarında geçiş yapabilirsin. Bağlantı açıkken uygulama aynı medyanın mevcut kopyalarını ve küçük resmini dener. Favori açılamazsa erişilebilen başka bir gönderi **Öne çıkan** başlığı ve kendi kullanım sayısıyla gösterilebilir. Android’de desteklenen vektör çıkartmalarından tek kare alınır. Tek görüntülemelik medya analize girmez.
- ZIP’te Android ve iPhone metinlerinde adı geçen GIF, GIF olarak tanımlanan MP4 ve WebP çıkartmaları arşivdeki dosyalarla eşleştirilir. Farklı adla gönderilmiş aynı içeriğin kullanımları birleştirilir. Yalnızca “Medya dahil edilmedi” yazan satırlardan bir görsel üretilemez.
- WhatsApp Web bağlantısında canlı senkronizasyon kartı geçmişin hangi aşamada olduğunu ve tamamlanıp tamamlanmadığını net biçimde gösterir. Erişilebilir olan kişi ve grup profil fotoğrafları yerel köprü üzerinden bellekte önbelleklenerek hem listede hem kartlarda gösterilir.
- Kartların altındaki **Detayları gör** düğmesi hikâyeyi duraklatır. **Saat**, **Gün** ve **Ay** görünümlerinde sütunlara dokunarak, grafiğin herhangi bir yerine dokunarak, fareyle üzerine gelerek veya klavyeyle odaklanıp ok tuşlarıyla gezerek mesaj sayısını okuyabilirsin. Grafik klavyede tek sekme durağıdır; aralık birden fazla yılı kapsıyorsa ay grafiğinde yılı seçebilirsin.
- **Göz simgesi** adları, profil fotoğraflarını, kelimeleri ve medya önizlemelerini gizler. Özete geri döndüğünde gizlilik seçimin korunur. Tek kart PNG’si o anki gizlilik ayarını izler. GIF için görünen kare kaydedilir. Genel hikâyenin son posteri isim, kelime listesi veya medya içermez.
- Cihazın hareketi azaltma ayarı açıksa animasyonlar devre dışı kalır ve hikâye duraklatılmış başlar.

## Sohbetlerde arama

- Aramayı ana sayfadaki **Ara** düğmesinden, sohbet ekleme ekranındaki **Sohbetlerde ara** bağlantısından, detaylı özetin arama düğmesinden veya bağlı cihaz seçicisindeki **Sohbetlerde ara** düğmesinden açabilirsin. Arama penceresi açık ekranın üzerine katmanlanır; kapattığında (Esc veya çarpı) alttaki ekran ve odak aramayı açtığın düğmede kalır. Sohbet ekleme ekranında sorun çıkaran dosyalar adları ve nedenleriyle kapatılabilir bir listede gösterilir.
- **Tam kelime** aranır: `lease` yazmak `release` kelimesini bulmaz. Birden çok kelime yazarsan hepsini içeren mesajlar listelenir. Kelimeleri bir kalıp olarak aramak için `"iyi geceler"` gibi tırnak içine al; bir kökle başlayan kelimeler için `kahve*` gibi sonuna yıldız koy.
- Büyük/küçük harf ve Türkçe karakter farkları gözetilmez: `CAFE` yazmak `CAFÉ` ve `cafe` ile eşleşir; `SIKILDIM` araması `sıkıldım` kelimesini bulur; `İ`, `I`, `ı` aynı harf sayılır.
- **Başlangıç** ve **Bitiş** tarihleriyle aralığı, **Gönderen** alanıyla tek bir kişiyi süzebilirsin. Sonuçlar en yeniden eskiye sıralanır; eşleşen kelimeler sayfada vurgulanır. Sonuçlar 40’arlık sayfalar halinde yüklenir.
- Çevrimdışı dosyalarda arama, yüklediğin TXT ve ZIP dosyalarından istendiğinde bellekte hazırlanan geçici dizin üzerinde çalışır; iletişim ağı kullanılmaz. Bağlı cihaz oturumunda arama, WhatsApp’ın bu oturuma gönderdiği ve bellekte tutulan sohbetler üzerinde yerel köprüde veya telefonda yapılır. Oturum kapatıldığında bu geçici veriler silinir; arama sorguları ve sonuçları diske yazılmaz. Her iki kaynak da açıkken arama penceresinden kaynak seçebilirsin.

## Analiz yöntemi

- Tek dosyalık HTML sürümünde veriler yalnızca tarayıcı sekme belleğinde kalır ve hiçbir ağ isteği yapılmaz (`connect-src 'none'`).
- Yerel WhatsApp Web köprüsü yalnızca `127.0.0.1` üzerinde çalışır, oturum anahtarlarını, profil fotoğrafı önbelleğini ve mesajları diske yazmaz. Her başlatmada rastgele oturum anahtarı (`X-Goygoy-Token`), `Host` ve `Origin` doğrulaması uygular.
- Yalnızca biçimi tanınan, göndereni olan mesaj kayıtları sayılır. Birden çok satıra yayılmış tek bir mesaj bir kez sayılır. Medya yer tutucuları birer mesaj olabilir. Sohbet fotoğrafları, ses kayıtları ve normal videoların içeriği analiz edilmez. Yerel köprü seçili aralığın istatistiklerini, kelime sıklıklarını, kullanılabilir profil fotoğraflarını ve medya önizlemelerini tarayıcıya iletir.
- En hareketli sohbet seçili tarih aralığında ve gönderici kapsamında en fazla mesaj içeren sohbettir. Grup mesajları alıcılara ayrı ayrı dağıtılmaz.
- Saat ve tarihler yerel saat diliminde / metinde yazdığı gibi alınır. En yoğun saat, o saatteki mesajların toplamına göre belirlenir.
- Büyük sohbet dosyaları (TXT/ZIP) arayüzü dondurmamak için tarayıcı içi geçici bir Web Worker’da ayrıştırılır. Desteklenmeyen ortamlarda otomatik olarak ana iş parçacığına düşer.
- Günlük ortalama yalnızca mesaj olan günleri kapsar. En yoğun ay karşılaştırmasında her yılın ayları ayrı değerlendirilir. Isı haritasında gün, gece yarısından başlayan altışar saatlik dört bölüme ayrılır.
- TXT ve ZIP dosyalarında ikiden fazla farklı göndereni olan sohbetler grup kabul edilir. Yalnızca iki kişinin yazdığı bir grup bu nedenle bire bir sohbet olarak görünebilir. WhatsApp Web aktarımında doğrudan sohbet türü kullanılır.
- En az iki kişinin yazdığı sohbetlerde seçilen aralığın ilk mesajı ve en az bir saatlik sessizlikten sonraki mesajlar başlangıç sayılır. Bir saat dolmadan gönderen değişirse iki kayıt arasındaki dakika farkı yanıt süresine eklenir. Medyan en yakın dakikaya yuvarlanır. Gönderen seçildiğinde yalnızca o kişinin verdiği yanıtlar hesaba katılır.
- En uzun oturumda ardışık mesajlar arasında en fazla on dakika vardır. Seçilen kişi bu oturuma katılmışsa oturumun tamamındaki mesajlar sayılır. Tarih sınırını geçen oturumların yalnızca seçilen kısmı değerlendirilir.
- Kelime sayısı harf veya rakam içeren sözcüklerden hesaplanır. Soru oranı, bağlantılardaki `?` parametrelerini eleyerek gerçek soru işaretli mesajları ve Türkçe soru ekli/kalıplı mesajları (“mı/mi/mu/mü”, “nasılsın”, “neredesin” vb.) tanır. Medya türleri (GIF, çıkartma, sesli mesaj, fotoğraf, video) ayrı ayrı sayılır ve favoriler seçilen tarih aralığındaki tüm sohbetler birleştirildikten sonra belirlenir. Emojilerin toplam kullanımı ve farklı emoji sayısı ayrı gösterilir.
- Çift mesaj, aynı kişinin en fazla 5 dakika arayla art arda gönderdiği ek mesajlardır. Hızlı seri, aynı kişinin en fazla 2 dakika arayla gönderdiği en az 4 mesajlık zincirdir; Kaos Bakanı bu zincirlerdeki toplam mesaj sayısına göre belirlenir. Sohbet Katili için bir mesajın ardından en az 60 dakika sessizlik gelmesi sayılır. Gece mesajları 22.00–05.59 arasındadır. İfadeler her mesajın içindeki ardışık kelimelerden (iki ve üç kelimelik) sayılır; tarih veya gönderen filtresi değiştiğinde tüm bu ölçümler seçilen dilime göre yeniden hesaplanır.

## Aktarım ve analiz sınırları

- Sohbet sayısı, toplam aktarım boyutu ve dosya seçiciyle açılan ZIP boyutu için uygulamada sabit bir kota yoktur. Büyük aktarımlarda kullanılabilir bellek ve işlem süresi belirleyicidir.
- Çevrimdışı içe aktarmada tek bir TXT en fazla 40 MiB olabilir. Standart, parolasız ZIP içindeki her TXT açılmış boyutuna göre ayrı değerlendirilir. Sınırı aşan bir metin atlanır ve sıradaki dosyaya geçilir. ZIP64 desteklenmez. Android’de Goygoy’a başka bir uygulamadan paylaşılan TXT en fazla 40 MiB, ZIP en fazla 256 MiB olabilir; sınırı aşan paylaşımlar WebView’a aktarılmadan reddedilir.
- Görsel önizleme için WhatsApp üzerinden indirilen tek bir medya dosyası en fazla 16 MiB, ZIP’teki bir medya eki en fazla 40 MiB olabilir. Önizleme atlanırsa mesaj yine sayılır.
- WhatsApp bağlantısında bu TXT sınırı yoktur. Yerel köprü mesajları sırayla analiz eder. Arayüz, en fazla 16 sohbetlik gruplarla istatistikleri ve sohbet bilgilerini alır. Köprüye gönderilen tek bir JSON isteği 1 MiB ile sınırlıdır. Bu istek sohbet kimliklerini ve tarihleri içerir.
- Eski mesaj istekleri her sohbet için tur başına 100 mesaj ister. Varsayılan olarak 4 tur denenir. API en fazla 8 tur kabul eder. Yeni geçmiş gelmezse veya istenen tarihe ulaşılırsa daha erken durur.
- Analiz 2009–2099 aralığını ve sohbet başına her yıl en fazla 4.000 farklı gönderen adını destekler. Sohbet başlıkları 100, köprüdeki gönderen adları 120 karakterle sınırlandırılır. TXT ayrıştırıcısı en fazla 160 karakterlik gönderen adlarını tanır.
- Her sohbet ve yıl için bir gönderenin ilk 4.096 farklı emojisi sayılır. 48 UTF-16 birimini aşan diziler atlanır. Sohbet ve emoji sıralamalarında ilk 5 gösterilir. Toplamlar bütün seçimi kapsar.
