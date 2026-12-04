import { EmbedBuilder } from 'discord.js';
import { pool } from '../database/db.js';

// -1 = Gün filtresi kapalı | 0 = Pazar, 1 = Pazartesi, ..., 6 = Cumartesi
const TARGET_DAY = 0;
const TARGET_HOUR = 18;
const TARGET_MINUTE = 0; // TARGET_DAY = -1 iken 2 -> her 2 dakikada bir atar
const CHECK_INTERVAL_MS = 10 * 1000;

function shouldRunNow(now, lastTriggeredKey) {
    let matches = false;

    if (TARGET_DAY === -1) {
        if (TARGET_MINUTE > 0) {
            // Her TARGET_MINUTE dakikada bir tetikle (ör. 2 -> 0, 2, 4, ...)
            matches = now.getMinutes() % TARGET_MINUTE === 0;
        } else if (TARGET_HOUR > 0) {
            // Her gün belirli saat:dakikada tetikle
            matches = now.getHours() === TARGET_HOUR && now.getMinutes() === TARGET_MINUTE;
        } else {
            // Her saat başında (:00) tetikle
            matches = now.getMinutes() === 0;
        }
    } else {
        // Belirli gün ve saat:dakikada haftalık tetikle
        matches =
            now.getDay() === TARGET_DAY &&
            now.getHours() === TARGET_HOUR &&
            now.getMinutes() === TARGET_MINUTE;
    }

    if (!matches) {
        return { shouldRun: false, runKey: null };
    }

    const runKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}-${now.getHours()}-${now.getMinutes()}`;
    return { shouldRun: lastTriggeredKey !== runKey, runKey };
}

async function sendWeeklyTop5(client) {
    const guildsRes = await pool.query(
        `SELECT guild_id, seviye_duyuru_kanali
         FROM discord.settings
         WHERE seviye_sistemi = 1;`
    );

    for (const row of guildsRes.rows) {
        const guild = client.guilds.cache.get(row.guild_id) || await client.guilds.fetch(row.guild_id).catch(() => null);
        if (!guild) continue;

        let targetChannel = null;
        if (row.seviye_duyuru_kanali) {
            targetChannel = guild.channels.cache.get(row.seviye_duyuru_kanali)
                || await guild.channels.fetch(row.seviye_duyuru_kanali).catch(() => null);
        }
        if (!targetChannel) {
            targetChannel = guild.systemChannel
                || guild.channels.cache.find(ch => ch.isTextBased() && ch.viewable && ch.permissionsFor(guild.members.me)?.has('SendMessages'));
        }
        if (!targetChannel || !targetChannel.isTextBased()) continue;

        const topRes = await pool.query(
            `SELECT member_id, level, xp
             FROM discord.levels
             WHERE guild_id = $1
             ORDER BY level DESC, xp DESC
             LIMIT 5;`,
            [row.guild_id]
        );

        if (topRes.rows.length === 0) continue;

        const medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣'];
        const leaderboardText = topRes.rows
            .map((u, idx) => `${medals[idx] || `**${idx + 1}.**`} <@${u.member_id}> — **Seviye ${u.level ?? 0}** (${u.xp ?? 0} XP)`)
            .join('\n');

        const guildIcon = guild.iconURL({ dynamic: true, size: 256 });

        const embed = new EmbedBuilder()
            .setColor('#F1C40F')
            .setAuthor({
                name: guild.name,
                ...(guildIcon ? { iconURL: guildIcon } : {})
            })
            .setTitle(`🏆 ${guild.name} Haftalık Seviye Sıralaması`)
            .setDescription(leaderboardText)
            .setFooter({ text: `${guild.name} • Haftalık Top 5` })
            .setTimestamp();

        await targetChannel.send({ embeds: [embed] }).catch(err => {
            console.error(`Top 5 gönderilemedi (${guild.id}):`, err.message);
        });
    }
}

export const name = 'weeklyTop5';

export async function run(client) {
    let lastTriggeredKey = null;

    const startScheduler = () => {
        setInterval(async () => {
            const now = new Date();
            const { shouldRun, runKey } = shouldRunNow(now, lastTriggeredKey);
            if (!shouldRun) return;

            lastTriggeredKey = runKey;

            try {
                console.log('[weeklyTop5] Tetiklendi, Top 5 gönderiliyor...');
                await sendWeeklyTop5(client);
            } catch (err) {
                console.error('Haftalık Top 5 görevi hatası:', err);
            }
        }, CHECK_INTERVAL_MS);

        if (TARGET_DAY === -1 && TARGET_MINUTE > 0) {
            console.log(`[weeklyTop5] Zamanlayıcı aktif: Her ${TARGET_MINUTE} dakikada bir çalışacak.`);
        } else if (TARGET_DAY === -1) {
            console.log(`[weeklyTop5] Zamanlayıcı aktif: Günlük ${String(TARGET_HOUR).padStart(2, '0')}:${String(TARGET_MINUTE).padStart(2, '0')} modunda.`);
        } else {
            console.log(`[weeklyTop5] Zamanlayıcı aktif: Gün=${TARGET_DAY}, Saat=${String(TARGET_HOUR).padStart(2, '0')}:${String(TARGET_MINUTE).padStart(2, '0')}.`);
        }
    };

    if (client.isReady()) {
        startScheduler();
    } else {
        client.once('ready', startScheduler);
        client.once('clientReady', startScheduler);
    }
}