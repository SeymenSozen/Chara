import { Events, EmbedBuilder } from 'discord.js';
import { pool } from '../database/db.js';

export const name = Events.GuildCreate;
export const once = false;

export async function execute(guild) {
    try {
        // 1. Sunucu ayarlarını veritabanından güvenli bir şekilde sorgula
        let settingsResult = await pool.query(
            `SELECT seviye_sistemi FROM discord.settings WHERE guild_id = $1;`, 
            [guild.id]
        );

        let seviyeSistemiAktif = false;

        if (settingsResult.rows.length > 0) {
            seviyeSistemiAktif = Number(settingsResult.rows[0].seviye_sistemi) === 1;
        } else {
            // Kayıt yoksa varsayılan olarak kapalı (0) kaydını veritabanına işleyelim
            await pool.query(
                `INSERT INTO discord.settings (guild_id, seviye_sistemi, seviye_duyurulari) 
                 VALUES ($1, 0, 0) ON CONFLICT DO NOTHING;`, 
                [guild.id]
            );
        }

        const durumMetni = seviyeSistemiAktif 
            ? 'Seviye sistemi **Aktif** 🟢' 
            : 'Seviye sistemi **Kapalı** 🔴\n*Açmak için:* `/seviyesistemi` kullanabilirsin.';

        // 2. Mesaj gönderilebilecek en uygun kanalı tespit et
        const textChannels = guild.channels.cache.filter(
            c => c.isTextBased() && c.permissionsFor(guild.members.me)?.has(['ViewChannel', 'SendMessages'])
        );

        let targetChannel = guild.systemChannel && textChannels.has(guild.systemChannel.id)
            ? guild.systemChannel
            : null;

        if (!targetChannel) {
            targetChannel = textChannels.find(c => 
                c.name.includes('genel') || 
                c.name.includes('sohbet') || 
                c.name.includes('chat') || 
                c.name.includes('lobi')
            );
        }

        if (!targetChannel && textChannels.size > 0) {
            targetChannel = textChannels.first();
        }

        if (!targetChannel) {
            console.warn(`[UYARI] ${guild.name} (${guild.id}) sunucusunda mesaj gönderilebilecek uygun bir kanal bulunamadı.`);
            return;
        }

        // 3. Zoro temalı profesyonel karşılama embed'i
        const embed = new EmbedBuilder()
            .setColor('#2ECC71') // Zoro Yeşili
            .setAuthor({
                name: `${guild.name} Sularına Demir Attım!`,
                iconURL: guild.iconURL({ dynamic: true }) || undefined
            })
            .setTitle('⚔️ Kılıç Ustası Zoro Katıldı!')
            .setDescription(
                `Beni bu sunucuya davet ettiğiniz için teşekkürler! Ben **Zoro**, bu geminin dümencisiyim.\n\n` +
                `📊 **Durum:** ${durumMetni}\n\n` +
                `*Ayarları yapılandırmak veya değiştirmek için* \`/seviyesistemi\` *komutunu kullanabilirsiniz.*`
            )
            .setTimestamp()
            .setFooter({ 
                text: `Zoro Bot • Güvenli Seyirler`, 
                iconURL: guild.client.user.displayAvatarURL({ dynamic: true }) 
            });

        await targetChannel.send({ embeds: [embed] });
        console.log(`[BİLGİ] Yeni bir sunucuya eklendi ve selam gönderildi: ${guild.name} (${guild.id})`);

    } catch (err) {
        console.error(`[HATA] guildCreate event yürütülürken hata oluştu (${guild.name}):`, err);
    }
}