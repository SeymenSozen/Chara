# Changelog

Chara Discord Bot projesindeki tüm önemli değişiklikler bu dosyada belgelenecektir.

Bu proje [Semantic Versioning](https://semver.org/lang/tr/) standardına uymaktadır.

---

## [1.0.0] - 2026-12-04

### Initial Release (Tam Teşekküllü Sunucu Yönetimi, Etkinlik Ekonomisi & Hermes Köprüsü)
**Chara** (Node.js & `discord.js` ES Module mimarisi); yüksek ölçekli topluluk etkileşimi, PostgreSQL tabanlı kalıcı veri yönetimi, Valorant MMR/rank takibi ve **Nexus** canlı yayın overlay sunucusuyla kriptografik olarak haberleşen **Hermes** köprüsüyle ilk kararlı sürümü (`1.0.0`) ile yayınlandı.

### Added

#### 1. Çekirdek Mimari & Ağ Güvenliği (`Chara.js`)
- **Modüler ES Module Yükleyici:** `commands/`, `events/` ve `tasks/` dizinlerindeki tüm modülleri başlangıçta otomatik tarayan, doğrulayan ve Discord API ile senkronize eden dinamik yükleme motoru kuruldu.
- **SOCKS5 Tünel & Proxy Desteği (`PROXY_ENABLED`):** Discord REST API (`undici` + `fetch-socks`) ve Gateway WebSocket (`socks-proxy-agent`) trafiğini izole bir `socks5h` tüneli üzerinden yönlendirebilen yerleşik proxy altyapısı eklendi.
- **PostgreSQL Bağlantı Havuzu (`database/db.js`):** Şifre (`password`) ve SSL istemci sertifikası (`cert`) kimlik doğrulama modlarını destekleyen güvenli veritabanı havuzu yapılandırıldı.

#### 2. Slash Komut Sistemi (12 Aktif Komut)
- **Kış Etkinliği & Jeton Ekonomisi:**
  - `/etkinlikoluştur`: Sunucu bazlı global çarpan, duyuru kanalı, metin ve ses sığınak kanallarıyla kış etkinliği başlatma.
  - `/etkinlik`: Kullanıcının mevcut etkinlik jetonunu, kişisel çarpanını ve sıralama durumunu görüntüleme.
  - `/etkinlikdüzenle`: Aktif etkinliğin çarpan ve kanal ayarlarını anlık güncelleme.
  - `/etkinlikbitir`: Etkinliği sonlandırma ve dönemi kapatma.
  - `/kışduyuru`: Etkinlik duyuru kanalına özel duyuru gönderme.
- **Çekiliş Yönetim Sistemi:**
  - `/çekilişoluştur`: Süreli, kazanan sayılı ve katılımcı senkronizasyonlu interaktif çekiliş başlatma.
  - `/çekilişbitir`: Devam eden çekilişi erken sonlandırma ve kazananları otomatik belirleme.
- **Seviye & XP Sistemi:**
  - `/seviyesistemi`: Sunucu genelinde XP kazanımını açma/kapatma ve seviye duyuru kanalını yapılandırma.
  - `/seviye`: Kullanıcının mevcut seviyesini, toplam XP miktarını ve bir sonraki seviyeye kalan ilerlemesini gösterme.
- **Valorant Hesap & Rank Entegrasyonu:**
  - `/kayıt`: Kullanıcının `İsim#Tag` formatındaki Valorant hesabını veritabanına bağlama.
  - `/rank`: HenrikDev API üzerinden kayıtlı hesabın güncel ligini, KP puanını ve son maç değişimini sorgulama.
- **Sistem & Tanılama:**
  - `/ping`: Bot gecikmesini (Gateway & API ping) ölçme.

#### 3. Otonom Zamanlayıcılar & Arka Plan Görevleri (`tasks/`)
- **Dinamik Kar Yağışı & Fırtına Motoru (`tasks/karYagisi.js`):**
  - Aktif saat aralığında (08:00 – 02:00) 30, 40, 50 veya 60 dakikalık rastgele periyotlarla 10–20 dakika süren kar fırtınaları başlatır.
  - **Çift Kanallı Sığınak Görevleri:** Fırtına süresince belirlenen metin kanalında **5 mesaj** gönderen veya ses kanalında **5 dakika** kalan kullanıcılara çarpan destekli `100–200 Jeton` ödülü dağıtır.
  - **Geliştirici Test Modu (`TEST_MODE=true`):** Zamanlayıcı bekleme sürelerini atlayarak bot açıldığı anda 2 dakikalık test fırtınası başlatan doğrulama modu eklendi.
- **Haftalık Top 5 Ödül Döngüsü (`tasks/weeklyTop5.js`):**
  - Her hafta belirlenen gün ve saatte (Pazar 18:00) haftalık sıralamayı hesaplayıp duyuran otonom görev eklendi.

#### 4. Hermes Dış Köprü İstemcisi (`widgets/hermes.js`)
- **Ed25519 Kriptografik İmzalama:** İlk çalışmada `auth/hermes_key` ve `auth/hermes_key.pub` anahtar çiftini otomatik üretir ve **Nexus** sunucusuna (`HERMES_HOST:HERMES_PORT`) gönderilen her isteği zaman damgası ile imzalar.
- **Canlı Yayın Overlay Tetikleyicileri:**
  - `checkHermesConnection`: Bot açılışında Nexus köprüsünün erişilebilirliğini doğrulayan tanılama kontrolü.
  - `SNOW_SCHEDULED`, `SNOW_START`, `SNOW_SURVIVOR` ve `SNOW_STOP` olaylarını gerçek zamanlı olarak canlı yayın ekranlarına aktarır.

### Security & Configuration
- `.env.example` şablonu ve `.gitignore` kuralları ile gizli anahtarlar (`.env`), kriptografik kimlik dosyaları (`auth/`) ve bağımlılık klasörleri (`node_modules/`) sürüm kontrolünden izole edildi.