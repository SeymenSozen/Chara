import { EmbedBuilder } from 'discord.js';
import { pool } from '../database/db.js';

export const name = 'LevelUp';
export const once = false;

export async function execute(levelData) {
    const { message, user, oldLevel, newLevel, data } = levelData;
    const guildId = message.guild.id;

    try {
        // Sunucu ayarlarından duyuru durumunu ve kanalını çekelim
        const settingsQuery = `SELECT seviye_duyurulari, seviye_duyuru_kanali FROM discord.settings WHERE guild_id = $1;`;
        const settingsResult = await pool.query(settingsQuery, [guildId]);

        let duyurularAcik = true;
        let özelKanalId = null;

        if (settingsResult.rows.length > 0) {
            const settings = settingsResult.rows[0];
            if (settings.seviye_duyurulari === 0) duyurularAcik = false;
            özelKanalId = settings.seviye_duyuru_kanali;
        }

        // Eğer duyurular kapalıysa mesaj atma
        if (!duyurularAcik) return;

        // Kanalı belirle: Ayarlanmış özel kanal > Sistem kanalı > Mesajın atıldığı kanal
        const announcementChannelId = özelKanalId || message.guild.systemChannelId || message.channel.id;
        const channel = message.guild.channels.cache.get(announcementChannelId);

        if (!channel) return;

        const embed = new EmbedBuilder()
            .setColor('#2ECC71') // Zoro Yeşili
            .setAuthor({
                name: `${user.username} Seviye Atladı! 🎉`,
                iconURL: user.displayAvatarURL({ dynamic: true })
            })
            .setDescription(`Tebrikler ${user}! Gücüne güç katarak **${newLevel}. Seviyeye** ulaştın! ⚔️`)
            .addFields(
                { name: '🏆 Yeni Seviye', value: `\`${newLevel}\``, inline: true },
                { name: '✨ Toplam XP', value: `\`${data.xp}\``, inline: true }
            )
            .setThumbnail(user.displayAvatarURL({ dynamic: true, size: 512 }))
            .setTimestamp()
            .setFooter({ text: `${message.guild.name} • Zoro Seviye Sistemi`, iconURL: message.guild.iconURL({ dynamic: true }) });

        await channel.send({ embeds: [embed] });

    } catch (err) {
        console.error('LevelUp duyuru hatası:', err);
    }
}