import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, MessageFlags } from 'discord.js';
import { pool } from '../database/db.js';

export const data = new SlashCommandBuilder()
    .setName('seviyesistemi')
    .setDescription('Sunucudaki seviye sistemini ve duyurularını yapılandırır.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption(option =>
        option.setName('durum')
            .setDescription('Seviye sistemi aktif mi olsun?')
            .setRequired(false)
            .addChoices(
                { name: 'Aktif (Açık)', value: '1' },
                { name: 'Devre Dışı (Kapalı)', value: '0' }
            ))
    .addStringOption(option =>
        option.setName('duyurular')
            .setDescription('Seviye atlama duyuruları gönderilsin mi?')
            .setRequired(false)
            .addChoices(
                { name: 'Açık', value: '1' },
                { name: 'Kapalı', value: '0' }
            ))
    .addChannelOption(option =>
        option.setName('kanal')
            .setDescription('Seviye atlama duyurularının gönderileceği kanal')
            .setRequired(false));

export async function execute(interaction) {
    if (!interaction.guild) {
        return interaction.reply({
            content: 'Bu komut sadece sunucularda kullanılabilir!',
            flags: MessageFlags.Ephemeral
        });
    }

    const guildId = interaction.guild.id;
    const durumOpt = interaction.options.getString('durum');
    const duyuruOpt = interaction.options.getString('duyurular');
    const duyuruKanali = interaction.options.getChannel('kanal');

    try {
        // Mevcut sunucu ayarlarını çek
        const existingResult = await pool.query(
            `SELECT seviye_sistemi, seviye_duyurulari, seviye_duyuru_kanali
             FROM discord.settings
             WHERE guild_id = $1;`,
            [guildId]
        );

        const current = existingResult.rows[0] ?? {
            seviye_sistemi: 0,
            seviye_duyurulari: 0,
            seviye_duyuru_kanali: null
        };

        // Hiçbir argüman girilmediyse mevcut ayarları göster
        if (durumOpt === null && duyuruOpt === null && !duyuruKanali) {
            if (existingResult.rows.length === 0) {
                await pool.query(
                    `INSERT INTO discord.settings (guild_id, seviye_sistemi, seviye_duyurulari, seviye_duyuru_kanali)
                     VALUES ($1, 0, 0, NULL)
                     ON CONFLICT (guild_id) DO NOTHING;`,
                    [guildId]
                );
            }

            const infoEmbed = new EmbedBuilder()
                .setColor('#2ECC71')
                .setAuthor({
                    name: 'Zoro Seviye Sistemi Durumu',
                    iconURL: interaction.client.user?.displayAvatarURL({ dynamic: true })
                })
                .setTitle('⚙️ Sunucu Seviye Yapılandırması')
                .setDescription('Sunucunun mevcut seviye sistemi ayarları aşağıdadır. Değiştirmek için komutu seçeneklerle kullanabilirsin.')
                .addFields(
                    { name: '📈 Seviye Sistemi', value: current.seviye_sistemi === 1 ? 'Aktif ✅' : 'Kapalı ❌', inline: true },
                    { name: '📢 Duyurular', value: current.seviye_duyurulari === 1 ? 'Açık ✅' : 'Kapalı ❌', inline: true },
                    { name: '📺 Duyuru Kanalı', value: current.seviye_duyuru_kanali ? `<#${current.seviye_duyuru_kanali}>` : 'Ayarlanmamış (Varsayılan)', inline: false }
                )
                .setTimestamp();

            return interaction.reply({ embeds: [infoEmbed], flags: MessageFlags.Ephemeral });
        }

        // Sadece girilen seçenekleri güncelle; girilmeyenlerde mevcut değeri koru
        const seviyeSistemi = durumOpt !== null ? parseInt(durumOpt, 10) : current.seviye_sistemi;
        const seviyeDuyurulari = duyuruOpt !== null ? parseInt(duyuruOpt, 10) : current.seviye_duyurulari;
        const kanalId = duyuruKanali ? duyuruKanali.id : current.seviye_duyuru_kanali;

        const query = `
            INSERT INTO discord.settings (guild_id, seviye_sistemi, seviye_duyurulari, seviye_duyuru_kanali)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (guild_id)
            DO UPDATE SET
                seviye_sistemi = EXCLUDED.seviye_sistemi,
                seviye_duyurulari = EXCLUDED.seviye_duyurulari,
                seviye_duyuru_kanali = EXCLUDED.seviye_duyuru_kanali;
        `;

        await pool.query(query, [guildId, seviyeSistemi, seviyeDuyurulari, kanalId]);

        const embed = new EmbedBuilder()
            .setColor('#2ECC71')
            .setTitle('⚙️ Seviye Sistemi Güncellendi')
            .setDescription('Sunucu seviye ayarları başarıyla kaydedildi!')
            .addFields(
                { name: '📈 Seviye Sistemi', value: seviyeSistemi === 1 ? 'Aktif ✅' : 'Kapalı ❌', inline: true },
                { name: '📢 Duyurular', value: seviyeDuyurulari === 1 ? 'Açık ✅' : 'Kapalı ❌', inline: true },
                { name: '📺 Duyuru Kanalı', value: kanalId ? `<#${kanalId}>` : 'Sistem Kanalı / Varsayılan', inline: false }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });

    } catch (err) {
        console.error('Seviye sistemi ayarlanırken hata:', err);
        await interaction.reply({
            content: 'Ayarlar kaydedilirken bir veritabanı hatası oluştu!',
            flags: MessageFlags.Ephemeral
        });
    }
}