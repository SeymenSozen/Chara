import fs from 'fs';
import path from 'path';
import https from 'https';
import crypto from 'crypto';
import chalk from 'chalk';

const C = chalk.magenta('[Hermes] ');
const D = chalk.yellow('[Hermes-Debug] ');

function getHermesConfig() {
    return {
        activate: (process.env.HERMES_ACTIVATE || 'false').toLowerCase() === 'true',
        host: (process.env.HERMES_HOST || 'localhost').trim(),
        port: Number(process.env.HERMES_PORT) || 33339
    };
}

const AUTH_DIR = path.join(process.cwd(), 'auth');
const PRIV_KEY_PATH = path.join(AUTH_DIR, 'hermes_key');
const PUB_KEY_PATH = path.join(AUTH_DIR, 'hermes_key.pub');

const insecureAgent = new https.Agent({ rejectUnauthorized: false });

function loadOrCreateKeyPair() {
    if (!fs.existsSync(AUTH_DIR)) {
        fs.mkdirSync(AUTH_DIR, { recursive: true, mode: 0o700 });
    }

    if (fs.existsSync(PRIV_KEY_PATH) && fs.existsSync(PUB_KEY_PATH)) {
        return {
            privateKey: fs.readFileSync(PRIV_KEY_PATH, 'utf8'),
            publicKey: fs.readFileSync(PUB_KEY_PATH, 'utf8')
        };
    }

    const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519', {
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
    });

    fs.writeFileSync(PRIV_KEY_PATH, privateKey, { encoding: 'utf8', mode: 0o600 });
    fs.writeFileSync(PUB_KEY_PATH, publicKey, { encoding: 'utf8', mode: 0o644 });

    const fp = crypto.createHash('sha256').update(publicKey).digest('hex').slice(0, 16);
    console.log(`${C}Yeni Ed25519 anahtar çifti oluşturuldu -> auth/hermes_key (SHA256:${fp})`);

    return { privateKey, publicKey };
}

function requestHermes(endpoint, payload = {}, method = 'POST') {
    const cfg = getHermesConfig();

    if (!cfg.activate) {
        console.log(`${D}HERMES_ACTIVATE=false olduğu için istek atlanıyor (${endpoint}).`);
        return Promise.resolve({ ok: false, disabled: true });
    }

    return new Promise((resolve) => {
        try {
            const { privateKey, publicKey } = loadOrCreateKeyPair();
            const fullPath = `/api/hermes${endpoint}`;
            const bodyStr = method !== 'GET' && Object.keys(payload).length > 0 ? JSON.stringify(payload) : '';
            const timestamp = String(Date.now());

            const signTarget = `${timestamp}.${method.toUpperCase()}.${fullPath}.${bodyStr}`;
            const signatureB64 = crypto
                .sign(null, Buffer.from(signTarget, 'utf8'), privateKey)
                .toString('base64');
            const pubkeyB64 = Buffer.from(publicKey, 'utf8').toString('base64');

            const req = https.request(
                {
                    hostname: cfg.host,
                    port: cfg.port,
                    path: fullPath,
                    method: method.toUpperCase(),
                    agent: insecureAgent,
                    headers: {
                        'Content-Type': 'application/json',
                        'Content-Length': Buffer.byteLength(bodyStr),
                        'X-Hermes-Pubkey': pubkeyB64,
                        'X-Hermes-Timestamp': timestamp,
                        'X-Hermes-Signature': signatureB64
                    },
                    timeout: 65000
                },
                (res) => {
                    let rawData = '';
                    res.on('data', (chunk) => (rawData += chunk));
                    res.on('end', () => {
                        try {
                            const parsed = JSON.parse(rawData);
                            if (res.statusCode >= 200 && res.statusCode < 300) {
                                resolve({ ok: true, status: res.statusCode, data: parsed });
                            } else {
                                console.warn(`${C}Uyarı (${endpoint} -> HTTP ${res.statusCode}): ${parsed?.error || rawData}`);
                                resolve({ ok: false, status: res.statusCode, error: parsed?.error });
                            }
                        } catch (_) {
                            resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode });
                        }
                    });
                }
            );

            req.on('timeout', () => {
                req.destroy();
                console.warn(`${C}Zaman aşımı (${endpoint}) - Nexus (${cfg.host}:${cfg.port}) yanıt vermiyor.`);
                resolve({ ok: false, reason: 'TIMEOUT' });
            });

            req.on('error', (err) => {
                const reason = err.code || err.message || err.errors?.[0]?.code || err.errors?.[0]?.message || 'Bilinmeyen ağ hatası';
                console.warn(`${C}Bağlantı hatası (${endpoint} -> ${cfg.host}:${cfg.port}): ${reason}`);
                resolve({ ok: false, reason });
            });

            if (bodyStr) req.write(bodyStr);
            req.end();
        } catch (err) {
            console.error(`${C}İstek hatası:`, err.message);
            resolve({ ok: false, reason: err.message });
        }
    });
}

export async function checkHermesConnection() {
    const cfg = getHermesConfig();
    console.log(`${D}Hermes aranıyor -> Aktif: ${cfg.activate} | Hedef: https://${cfg.host}:${cfg.port}/api/hermes/status`);

    if (!cfg.activate) {
        console.log(`${D}Sonuç: HERMES DEVRE DIŞI (.env içinde HERMES_ACTIVATE=true yapın)`);
        return false;
    }

    const res = await requestHermes('/status', {}, 'GET');
    if (res.ok) {
        console.log(`${D}${chalk.green('HOST BULUNDU VE BAĞLANDI!')} -> ${cfg.host}:${cfg.port} (Köprü: ${res.data?.bridge || 'Hermes'})`);
        return true;
    } else {
        console.log(`${D}${chalk.red('HOST BULUNAMADI / BAĞLANTI BAŞARISIZ!')} -> ${cfg.host}:${cfg.port} (Sebep: ${res.reason || 'HTTP ' + res.status})`);
        return false;
    }
}

export async function notifySnowStart(durationSec = 60, intensity = 'normal') {
    const res = await requestHermes('/snow/start', { duration: durationSec, intensity }, 'POST');
    if (res.ok) {
        console.log(`${C}Nexus WS tetiklendi -> SNOW_START (${durationSec} sn)`);
    }
    return res.ok;
}

export async function notifySnowStop() {
    const res = await requestHermes('/snow/stop', {}, 'POST');
    if (res.ok) {
        console.log(`${C}Nexus WS tetiklendi -> SNOW_STOP`);
    }
    return res.ok;
}

export async function notifySnowSurvivor({ username, multiplier = 1.0, tickets = 1 }) {
    return requestHermes('/snow/survivor', {
        username,
        platform: 'Discord',
        multiplier,
        tickets
    }, 'POST');
}

export async function notifySnowSchedule({ nextStartAt, waitMinutes, nextTimeText }) {
    const res = await requestHermes('/snow/schedule', {
        nextStartAt,
        waitMinutes,
        nextTimeText
    }, 'POST');
    if (res.ok) {
        console.log(`${C}Nexus WS tetiklendi -> SNOW_SCHEDULED (Saat ${nextTimeText})`);
    }
    return res.ok;
}
