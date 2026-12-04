import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import chalk from 'chalk';
import { Client, Collection, GatewayIntentBits, Partials } from 'discord.js';
import dotenv from 'dotenv';
import { pool } from './database/db.js';
import { checkHermesConnection } from './widgets/hermes.js';

// ES module ortamında __dirname karşılığı
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '.env') });

const C = chalk.red(':) ');

// Proxy 
let restAgent = undefined;
let wsAgent = undefined;

if (process.env.PROXY_ENABLED === 'true') {
    const { SocksProxyAgent } = await import('socks-proxy-agent');
    const { Agent } = await import('undici');
    const { socksConnector } = await import('fetch-socks');
    
    const proxyHost = (process.env.PROXY_HOST || '127.0.0.1').trim();
    const proxyPort = Number(process.env.PROXY_PORT) || 1080;
    const proxyUrl = `socks5h://${proxyHost}:${proxyPort}`;

    wsAgent = new SocksProxyAgent(proxyUrl);
    restAgent = new Agent({ connect: socksConnector({ type: 5, host: proxyHost, port: proxyPort }) });
    console.log(`${C} Proxy aktif; istekler ${proxyUrl} tünelinden geçicek`);
}

const Chara = new Client({
    intents: Object.values(GatewayIntentBits),
    partials: Object.values(Partials),
    rest: { agent: restAgent },
    ws: { agent: wsAgent }
});

Chara.commands = new Collection();

// Commands (Dinamik import ile güncellendi)
const commandsPath = path.join(__dirname, 'commands');
const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('js'));
console.log(chalk.blue(`Komutlar yükleniyor... \n ${commandFiles.length} adet komut yüklenicek `));

for (const file of commandFiles) {
    const filePath = path.join(commandsPath, file);
    const command = await import(`file://${filePath}`);
    
    if ('data' in command && 'execute' in command) {
        Chara.commands.set(command.data.name, command);
        console.log(`/${command.data.name} Yüklendi`);
    } else {
       console.log(chalk.red(`[UYARI] ${filePath} dosyasındaki komutta eksik "data" veya "execute" özelliği var.`));
    }
}

// Events (Dinamik import ile güncellendi)
const eventsPath = path.join(__dirname, 'events');
const eventFiles = fs.readdirSync(eventsPath).filter(file => file.endsWith('js'));

for (const file of eventFiles) {
    const filePath = path.join(eventsPath, file);
    const eventModule = await import(`file://${filePath}`);
    const event = eventModule.default || eventModule;

    if (event.once) {
        Chara.once(event.name, (...args) => event.execute(...args));
    } else {
        Chara.on(event.name, (...args) => event.execute(...args));
    }
}

// Tasks (Dinamik import ile güncellendi)
const tasksPath = path.join(__dirname, 'tasks');
if (fs.existsSync(tasksPath)) {
    const taskFiles = fs.readdirSync(tasksPath).filter(file => file.endsWith('.js'));
    console.log(chalk.blue(`Görevler (tasks) yükleniyor... \n ${taskFiles.length} adet görev yüklenecek`));

    for (const file of taskFiles) {
        const filePath = path.join(tasksPath, file);
        const taskModule = await import(`file://${filePath}`);
        const task = taskModule.default || taskModule;

        if (typeof task.run === 'function') {
            await task.run(Chara);
            console.log(`${C} Task yüklendi: ${task.name || file}`);
        } else {
            console.log(chalk.red(`[UYARI] ${filePath} dosyasında "run" fonksiyonu bulunamadı.`));
        }
    }
}

// Başlangıçta aktif etkinlik durumunu kontrol et ve terminale yazdır
try {
    const eventCheck = await pool.query(
        `SELECT guild_id, etkinlik_carpan FROM discord.settings WHERE etkinlik_aktif = TRUE;`
    );
    if (eventCheck.rows.length > 0) {
        console.log(`${C} Aktif etkinlik: ${chalk.green('VAR')} (${eventCheck.rows.length} sunucuda aktif)`);
    } else {
        console.log(`${C} Aktif etkinlik: ${chalk.yellow('YOK')}`);
    }
} catch (err) {
    console.error(chalk.red(':( Aktif etkinlik kontrol hatası:'), err.message);
}

// Hermes ilk başlangıç debug kontrolü
await checkHermesConnection();

Chara.login(process.env.DISCORD_TOKEN);