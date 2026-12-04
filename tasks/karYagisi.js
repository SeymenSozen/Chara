import { EmbedBuilder } from 'discord.js';
import chalk from 'chalk';
import { get_all_active_event_guilds, get_event_status, add_event_tokens } from '../database/events.js';
import { checkHermesConnection, notifySnowStart, notifySnowStop, notifySnowSurvivor, notifySnowSchedule } from '../widgets/hermes.js';

const C = chalk.cyan('[KarYağışı] ');

const INTERVAL_CHOICES_MINUTES = [30, 40, 50, 60];
const MIN_DURATION_MINUTES = 10;
const MAX_DURATION_MINUTES = 20;
const MIN_TOKEN_REWARD = 100;
const MAX_TOKEN_REWARD = 200;

const REQUIRED_TEXT_MESSAGES = 5;
const REQUIRED_VOICE_SECONDS = 300;

const activeSnowfalls = new Map();
const nextSnowfallTimers = new Map();

function isTestMode() {
    return (process.env.TEST_MODE || 'false').toLowerCase() === 'true';
}

function getRandomIntervalMs() {
    const mins = INTERVAL_CHOICES_MINUTES[Math.floor(Math.random() * INTERVAL_CHOICES_MINUTES.length)];
    return mins * 60 * 1000;
}

function getRandomDurationMs() {
    const mins = Math.floor(Math.random() * (MAX_DURATION_MINUTES - MIN_DURATION_MINUTES + 1)) + MIN_DURATION_MINUTES;
    return mins * 60 * 1000;
}

function getRandomTokenReward(globalMultiplier = 1.0) {
    const base = Math.floor(Math.random() * (MAX_TOKEN_REWARD - MIN_TOKEN_REWARD + 1)) + MIN_TOKEN_REWARD;
    return Math.round(base * globalMultiplier);
}

function isWithinActiveHours() {
    if (isTestMode()) return true;
    const istanbulHour = Number(
        new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Europe/Istanbul',
            hour: '2-digit',
            hour12: false
        }).format(new Date())
    );
    return istanbulHour >= 8 || istanbulHour < 2;
}

export function getSnowfallState(guildId) {
    return activeSnowfalls.get(guildId) || { active: false };
}

async function rewardShelterTask(client, guildId, user, channelId, type) {
    const storm = activeSnowfalls.get(guildId);
    if (!storm || !storm.active || user.bot) return;

    const targetSet = type === 'text' ? storm.shelteredTextUsers : storm.shelteredVoiceUsers;
    if (targetSet.has(user.id)) return;

    targetSet.add(user.id);

    try {
        const earnedTokens = getRandomTokenReward(storm.globalMultiplier);
        const updated = await add_event_tokens(guildId, user.id, earnedTokens);

        notifySnowSurvivor({
            username: user.username,
            multiplier: updated.userMultiplier,
            tickets: updated.tokens
        }).catch(() => {});

        const guild = await client.guilds.fetch(guildId).catch(() => null);
        if (!guild) return;

        const duyuruChannel = await guild.channels.fetch(storm.duyuruChannelId).catch(() => null);
        if (duyuruChannel && duyuruChannel.isTextBased()) {
            const actionText = type === 'text'
                ? `<#${channelId}> kanalında **${REQUIRED_TEXT_MESSAGES} mesaj** atarak sığındı`
                : `<#${channelId}> ses kanalında **5 dakika** kalarak ısındı`;

            await duyuruChannel.send({
                content: `🧣 <@${user.id}> ${actionText} ve **+${earnedTokens} Jeton** kazandı! *(Toplam: \`${updated.tokens}\` Jeton • Çarpan: \`${updated.userMultiplier.toFixed(2)}x\`)*`
            });
        }

        console.log(`${C} ${user.tag} [${type.toUpperCase()}] ödülünü aldı (+${earnedTokens} Token)`);
    } catch (err) {
        targetSet.delete(user.id);
        console.error(`${C} Sığınma ödülü hatası:`, err.message);
    }
}

export async function startSnowfall(client, guildId, customDurationMinutes = null) {
    if (activeSnowfalls.has(guildId)) {
        console.log(`${C} Zaten aktif bir kar yağışı var (Guild: ${guildId}).`);
        return false;
    }

    const status = await get_event_status(guildId);
    if (!status.active) return false;
    if (!status.winterAnnouncementChannelId || (!status.winterTextChannelId && !status.winterVoiceChannelId)) {
        return false;
    }

    const guild = await client.guilds.fetch(guildId).catch(() => null);
    if (!guild) return false;

    const duyuruChannel = await guild.channels.fetch(status.winterAnnouncementChannelId).catch(() => null);
    if (!duyuruChannel || !duyuruChannel.isTextBased()) return false;

    const durationMs = customDurationMinutes
        ? customDurationMinutes * 60 * 1000
        : getRandomDurationMs();
    const durationMinutes = Math.max(1, Math.round(durationMs / 60000));
    const durationSec = Math.round(durationMs / 1000);
    const endsAt = Date.now() + durationMs;

    const stormState = {
        active: true,
        guildId,
        startedAt: Date.now(),
        endsAt,
        durationMinutes,
        globalMultiplier: status.globalMultiplier,
        duyuruChannelId: status.winterAnnouncementChannelId,
        textChannelId: status.winterTextChannelId,
        voiceChannelId: status.winterVoiceChannelId,
        messageCounts: new Map(),
        voiceSeconds: new Map(),
        shelteredTextUsers: new Set(),
        shelteredVoiceUsers: new Set(),
        endTimeout: null
    };

    activeSnowfalls.set(guildId, stormState);

    await notifySnowStart(durationSec, 'normal');

    const safeChannels = [];
    if (status.winterTextChannelId) {
        safeChannels.push(`💬 <#${status.winterTextChannelId}> ➔ **${REQUIRED_TEXT_MESSAGES} mesaj** gönder (**100–200 Jeton**)`);
    }
    if (status.winterVoiceChannelId) {
        safeChannels.push(`🔊 <#${status.winterVoiceChannelId}> ➔ **5 dakika** seste kal (**100–200 Jeton**)`);
    }

    const embed = new EmbedBuilder()
        .setColor('#7DD3FC')
        .setTitle('🌨️ KAR YAĞIŞI VE FIRTINA BAŞLADI!')
        .setDescription(
            `Sunucuda şiddetli kar yağışı başladı! **${durationMinutes} dakika** boyunca sığınak görevlerini tamamlayarak jeton kazan:\n\n` +
            `${safeChannels.join('\n')}\n\n` +
            `⚡ *İkisinden birini veya ikisini birden tamamlayarak ayrı ayrı jeton kazanabilirsin!*`
        )
        .setTimestamp();

    await duyuruChannel.send({
        content: '❄️ **Fırtına Uyarısı! Sığınaklara geçin!**',
        embeds: [embed]
    });
    console.log(`${C} ${guild.name} sunucusunda kar yağışı başladı (${durationMinutes} dk) ve duyuru gönderildi.`);

    stormState.endTimeout = setTimeout(() => {
        endSnowfall(client, guildId).catch(err => console.error(C, err));
    }, durationMs);

    return true;
}

export async function endSnowfall(client, guildId) {
    const storm = activeSnowfalls.get(guildId);
    if (!storm) return false;

    if (storm.endTimeout) clearTimeout(storm.endTimeout);
    const uniqueSheltered = new Set([...storm.shelteredTextUsers, ...storm.shelteredVoiceUsers]).size;
    const duyuruChannelId = storm.duyuruChannelId;

    activeSnowfalls.delete(guildId);

    await notifySnowStop();

    const guild = await client.guilds.fetch(guildId).catch(() => null);
    if (guild && duyuruChannelId) {
        const duyuruChannel = await guild.channels.fetch(duyuruChannelId).catch(() => null);
        if (duyuruChannel && duyuruChannel.isTextBased()) {
            const embed = new EmbedBuilder()
                .setColor('#38BDF8')
                .setTitle('🌤️ KAR YAĞIŞI DİNDİ')
                .setDescription(
                    `Fırtına sona erdi ve hava açtı!\n` +
                    `🧣 Bu yağışta toplam **${uniqueSheltered}** kişi sığınak görevlerini tamamlayıp jeton kazandı.`
                )
                .setTimestamp();

            await duyuruChannel.send({ embeds: [embed] }).catch(() => {});
        }
    }

    console.log(`${C} Kar yağışı sona erdi (Ödül alan: ${uniqueSheltered} kişi).`);
    scheduleNextSnowfall(client, guildId);

    return true;
}

async function scanVoiceShelter(client, guildId, deltaSeconds = 5) {
    const storm = activeSnowfalls.get(guildId);
    if (!storm || !storm.active || !storm.voiceChannelId) return;

    const guild = await client.guilds.fetch(guildId).catch(() => null);
    if (!guild) return;

    const voiceChannel = await guild.channels.fetch(storm.voiceChannelId).catch(() => null);
    if (!voiceChannel || !voiceChannel.isVoiceBased()) return;

    for (const [, member] of voiceChannel.members) {
        if (member.user.bot) continue;
        if (storm.shelteredVoiceUsers.has(member.id)) continue;

        const prevSeconds = storm.voiceSeconds.get(member.id) || 0;
        const nextSeconds = prevSeconds + deltaSeconds;
        storm.voiceSeconds.set(member.id, nextSeconds);

        if (nextSeconds >= REQUIRED_VOICE_SECONDS) {
            await rewardShelterTask(client, guildId, member.user, voiceChannel.id, 'voice');
        }
    }
}

export async function handleSnowfallMessage(message) {
    if (!message.guild || message.author.bot) return;

    const storm = activeSnowfalls.get(message.guild.id);
    if (!storm || !storm.active) return;

    if (storm.textChannelId && message.channel.id === storm.textChannelId) {
        if (storm.shelteredTextUsers.has(message.author.id)) return;

        const prevCount = storm.messageCounts.get(message.author.id) || 0;
        const nextCount = prevCount + 1;
        storm.messageCounts.set(message.author.id, nextCount);

        if (nextCount >= REQUIRED_TEXT_MESSAGES) {
            await rewardShelterTask(message.client, message.guild.id, message.author, message.channel.id, 'text');
        }
    }
}

export function scheduleNextSnowfall(client, guildId, customWaitMinutes = null) {
    if (nextSnowfallTimers.has(guildId)) {
        clearTimeout(nextSnowfallTimers.get(guildId));
    }

    const waitMs = customWaitMinutes ? customWaitMinutes * 60 * 1000 : getRandomIntervalMs();
    const waitMins = Math.round(waitMs / 60000);
    const nextStartAt = Date.now() + waitMs;
    const nextTime = new Date(nextStartAt).toLocaleTimeString('tr-TR', {
        timeZone: 'Europe/Istanbul',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });

    console.log(`${C} Sonraki kar yağışı ${waitMins} dakika sonra (Saat ${nextTime}) başlayacak (Guild: ${guildId}).`);
    notifySnowSchedule({ nextStartAt, waitMinutes: waitMins, nextTimeText: nextTime }).catch(() => {});

    const timer = setTimeout(async () => {
        nextSnowfallTimers.delete(guildId);

        if (!isWithinActiveHours()) {
            console.log(`${C} Saat 02:00 - 08:00 aralığında olduğu için kar yağışı ertelendi.`);
            scheduleNextSnowfall(client, guildId);
            return;
        }

        const started = await startSnowfall(client, guildId);
        if (!started) {
            scheduleNextSnowfall(client, guildId);
        }
    }, waitMs);

    nextSnowfallTimers.set(guildId, timer);
}

export async function startSnowfallScheduler(client) {
    try {
        await checkHermesConnection();

        const activeGuilds = await get_all_active_event_guilds();
        if (activeGuilds.length === 0) {
            console.log(`${C} Aktif kış etkinliği bulunan sunucu yok, zamanlayıcı beklemede.`);
        }

        const testMode = isTestMode();
        if (testMode) {
            console.log(`${C} ${chalk.bgYellow.black(' TEST MODU AKTİF ')} Kar yağışı beklemeden hemen başlatılıyor...`);
        }

        for (const row of activeGuilds) {
            if (testMode) {
                const started = await startSnowfall(client, row.guild_id, 2);
                if (!started) {
                    scheduleNextSnowfall(client, row.guild_id);
                }
            } else {
                scheduleNextSnowfall(client, row.guild_id);
            }
        }

        setInterval(async () => {
            for (const [guildId] of activeSnowfalls) {
                await scanVoiceShelter(client, guildId, 5);
            }
        }, 5_000);

        console.log(`${C} Kar yağışı zamanlayıcısı aktif (${testMode ? 'MOD: TEST (Anında Başlatma)' : 'Aralık: 30-60 dk | Süre: 10-20 dk'}).`);
    } catch (err) {
        console.error(`${C} Zamanlayıcı başlatma hatası:`, err.message);
    }
}

export const name = 'karYagisi';

export async function run(client) {
    if (client.isReady()) {
        await startSnowfallScheduler(client);
    } else {
        client.once('clientReady', async () => {
            await startSnowfallScheduler(client);
        });
    }
}