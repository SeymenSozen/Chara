`Chara` deposu için tüm mimariyi, kurulum adımlarını, ortam değişkenlerini ve komut tablosunu içeren eksiksiz `README.md` dosyası:

```markdown
# Chara Discord Bot

**Chara**, özel Discord sunucuları için geliştirilmiş; PostgreSQL tabanlı kalıcı veri yönetimi, kış etkinliği & kar fırtınası ekonomisi, çekiliş ve seviye sistemleri, Valorant canlı rank sorgulama ve **Nexus** canlı yayın overlay sunucusuyla kriptografik olarak haberleşen **Hermes** köprüsüne sahip modüler bir Node.js (`discord.js` ES Module) botudur.

---

## Temel Özellikler

* **Kış Etkinliği & Otonom Kar Fırtınası (`tasks/karYagisi.js`):**
  * 08:00 – 02:00 saatleri arasında 30–60 dakikalık rastgele periyotlarla 10–20 dakika süren fırtınalar başlatır.
  * Belirlenen metin kanalında **5 mesaj** gönderen veya ses kanalında **5 dakika** kalan kullanıcılara çarpan destekli **100–200 Jeton** ödülü verir.
  * `TEST_MODE=true` ayarıyla bekleme süreleri atlanarak bot açılışında anında 2 dakikalık test fırtınası tetiklenebilir.
* **Hermes Dış Köprü Entegrasyonu (`widgets/hermes.js`):**
  * İlk çalışmada `auth/hermes_key` ve `auth/hermes_key.pub` (Ed25519) anahtar çiftini otomatik üretir.
  * **Nexus** sunucusuna (`HERMES_HOST:HERMES_PORT`) imzalı HTTPS istekleri göndererek canlı yayın ekranlarında `SNOW_SCHEDULED`, `SNOW_START`, `SNOW_SURVIVOR` ve `SNOW_STOP` olaylarını tetikler.
* **Çekiliş & Haftalık Top 5 Otomasyonu (`tasks/weeklyTop5.js`):**
  * Katılımcı senkronizasyonlu interaktif çekiliş yönetimi ve her Pazar saat 18:00'de haftalık sıralamayı duyuran zamanlayıcı.
* **Seviye (XP) & Valorant MMR Takibi:**
  * Sunucu içi aktiviteye dayalı seviye sistemi ve HenrikDev API üzerinden Valorant hesap eşleştirme (`/kayıt`) ile anlık lig/KP sorgulama (`/rank`).
* **SOCKS5 Tünel Desteği:**
  * Discord REST API ve Gateway WebSocket trafiğini izole bir `socks5h` proxy üzerinden yönlendirebilme.

---

## Dizin Yapısı

```text
Chara/
├── auth/                  # Otomatik üretilen Ed25519 anahtar çifti (gitignored)
├── commands/              # Slash komut modülleri (12 komut)
├── database/              # PostgreSQL bağlantı havuzu ve sorgu katmanı
├── events/                # Discord istemci ve etkileşim olay dinleyicileri
├── tasks/                 # Otonom zamanlayıcı görevleri (karYagisi, weeklyTop5)
├── widgets/               # Hermes Ed25519 köprü istemcisi
├── Chara.js               # Ana giriş noktası ve modül yükleyici
├── .env.example           # Örnek ortam değişkenleri şablonu
├── CHANGELOG.md           # Sürüm geçmişi
└── package.json           # Proje bağımlılıkları

```

---

## Kurulum

### 1. Gereksinimler

* **Node.js** v20 veya üzeri
* **PostgreSQL** v14 veya üzeri

### 2. Depoyu Klonlama ve Bağımlılıkları Yükleme

```bash
git clone [https://github.com/SeymenSozen/Chara.git](https://github.com/SeymenSozen/Chara.git)
cd Chara
npm install

```

### 3. Ortam Değişkenlerini Yapılandırma

```bash
cp .env.example .env

```

`.env` dosyasını kendi bilgilerinize göre düzenleyin:

| Değişken | Varsayılan | Açıklama |
| --- | --- | --- |
| `DISCORD_TOKEN` | — | Discord Developer Portal bot token'ı |
| `PROXY_ENABLED` | `false` | SOCKS5 tünelini etkinleştirir (`true` / `false`) |
| `PROXY_HOST` | `127.0.0.1` | SOCKS5 proxy sunucu adresi |
| `PROXY_PORT` | `1080` | SOCKS5 proxy portu |
| `DB_HOST` | `localhost` | PostgreSQL sunucu adresi |
| `DB_PORT` | `5432` | PostgreSQL portu |
| `DB_NAME` | `chara_db` | Veritabanı adı |
| `DB_USER` | `postgres` | Veritabanı kullanıcı adı |
| `DB_PASSWORD` | — | Veritabanı şifresi |
| `DB_AUTH_MODE` | `password` | Kimlik doğrulama modu (`password` veya `cert`) |
| `HERMES_ACTIVATE` | `true` | Nexus Hermes köprüsünü etkinleştirir |
| `HERMES_HOST` | `localhost` | Nexus sunucusunun IP adresi veya hostname'i |
| `HERMES_PORT` | `33339` | Nexus Hermes köprü portu |
| `VALORANT_API_KEY` | — | HenrikDev Valorant API anahtarı |
| `TEST_MODE` | `false` | `true` ise açılışta kar yağışını anında başlatır |

### 4. Başlatma

```bash
node Chara.js

```

> **Not:** Hermes köprüsü ilk kez **Nexus** sunucusuna bağlandığında, Nexus terminalinde Ed25519 açık anahtar parmak izi için onay istenir. Terminalde **`E`** tuşlayarak onay verdiğinizde eşleşme kalıcı olarak kaydedilir.

---

## Slash Komutları

| Komut | Açıklama |
| --- | --- |
| `/etkinlikoluştur` | Sunucu için kış etkinliği, çarpan ve sığınak kanallarını tanımlar |
| `/etkinlik` | Mevcut etkinlik jetonunu, kişisel çarpanı ve durumu gösterir |
| `/etkinlikdüzenle` | Aktif etkinliğin çarpan ve kanal ayarlarını günceller |
| `/etkinlikbitir` | Aktif kış etkinliğini sonlandırır |
| `/kışduyuru` | Etkinlik duyuru kanalına özel duyuru mesajı gönderir |
| `/çekilişoluştur` | Süreli ve kazanan sayılı yeni bir çekiliş başlatır |
| `/çekilişbitir` | Devam eden çekilişi sonlandırıp kazananları açıklar |
| `/seviyesistemi` | Seviye ve XP kazanım ayarlarını yapılandırır |
| `/seviye` | Kullanıcının mevcut seviyesini ve XP ilerlemesini gösterir |
| `/kayıt` | Valorant hesabını (`İsim#Tag`) veritabanına kaydeder |
| `/rank` | Kayıtlı Valorant hesabının güncel ligini ve KP bilgisini gösterir |
| `/ping` | Botun Discord Gateway ve API gecikme süresini ölçer |

---

## Lisans & Sürüm

Güncel sürüm notları ve mimari değişiklikler için [CHANGELOG.md](CHANGELOG.md) dosyasına göz atabilirsiniz.

```

```