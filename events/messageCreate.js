import { Events } from 'discord.js';
import { add_xp } from '../database/levels.js';
import { pool } from '../database/db.js';
import { handleSnowfallMessage } from '../tasks/karYagisi.js';

export const name = Events.MessageCreate;
export const once = false;

export async function execute(message) {
    if (message.author.bot || !message.guild) return;

    const guildId = message.guild.id;
    const userId = message.author.id;

    try {
        const settingsQuery = `
            SELECT seviye_sistemi, etkinlik_aktif
            FROM discord.settings
            WHERE guild_id = $1;
        `;
        const settingsResult = await pool.query(settingsQuery, [guildId]);

        if (settingsResult.rows.length === 0) return;

        const settings = settingsResult.rows[0];
        const seviyeAcik = Number(settings.seviye_sistemi) === 1;
        const etkinlikAcik = Boolean(settings.etkinlik_aktif);

        if (seviyeAcik) {
            const result = await add_xp(guildId, userId, 2);

            if (result.leveledUp) {
                message.client.emit('LevelUp', {
                    message: message,
                    user: message.author,
                    oldLevel: result.oldLevel,
                    newLevel: result.newLevel,
                    data: result.data
                });
            }
        }

        if (etkinlikAcik) {
            await handleSnowfallMessage(message);
        }

    } catch (err) {
        console.error('XP / Etkinlik işleme hatası:', err);
    }
}