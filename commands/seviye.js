import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { get_level, get_required_xp_for_level } from '../database/levels.js';
import { pool } from '../database/db.js';

export const data = new SlashCommandBuilder()
    .setName('seviye')
    .setDescription('Kendi seviyenizi veya etiketlediğiniz kişinin seviye durumunu gösterir.')
    .addUserOption(option => 
        option.setName('kullanici')
            .setDescription('Seviyesine bakılacak kullanıcı')
            .setRequired(false));

export async function execute(interaction) {
    if (!interaction.guild) {
        return interaction.reply({ content: 'Bu komut sadece sunucularda kullanılabilir!', ephemeral: true });
    }

    const guildId = interaction.guild.id;
    const targetUser = interaction.options.getUser('kullanici') || interaction.user;

    try {
        // 1. Sunucuda seviye sistemi açık mı kontrol et
        const settingsQuery = `SELECT seviye_sistemi FROM discord.settings WHERE guild_id = $1;`;
        const settingsResult = await pool.query(settingsQuery, [guildId]);

        if (settingsResult.rows.length > 0 && settingsResult.rows[0].seviye_sistemi === 0) {
            const disabledEmbed = new EmbedBuilder()
                .setColor('#E74C3C') // Uyarı kırmızı/turuncu tonu
                .setAuthor({ name: 'Zoro Seviye Sistemi', iconURL: interaction.client.user.displayAvatarURL({ dynamic: true }) })
                .setTitle('⚠️ Seviye Sistemi Kapalı')
                .setDescription(`Bu sunucuda seviye sistemi şu anda **kapalı** durumdadır. \n\n*Sistemi açmak için yetkililerin* \`/seviyesistemi\` *komutunu kullanması gerekiyor.*`)
                .setTimestamp();

            return interaction.reply({ embeds: [disabledEmbed], ephemeral: true });
        }

        // 2. Seviye sistemi açıksa kullanıcının verilerini çek
        const userData = await get_level(guildId, targetUser.id);
        
        const currentLevel = userData.level;
        const currentXp = userData.xp;
        
        const nextLevel = currentLevel + 1;
        const requiredXp = get_required_xp_for_level(nextLevel);
        const remainingXp = Math.max(0, requiredXp - currentXp);
        
        // İlerleme çubuğu hesaplama (10 birimlik)
        const progress = Math.min(1, currentXp / (requiredXp || 1));
        const filledBars = Math.round(progress * 10);
        const emptyBars = 10 - filledBars;
        const progressBar = '█'.repeat(filledBars) + '░'.repeat(emptyBars);
        const percentage = Math.floor(progress * 100);

        const embed = new EmbedBuilder()
            .setColor('#2ECC71') // Zoro Yeşili
            .setAuthor({ 
                name: `${targetUser.username} - Seviye Bilgisi`, 
                iconURL: targetUser.displayAvatarURL({ dynamic: true }) 
            })
            .addFields(
                { name: '🏆 Seviye', value: `\`${currentLevel}\``, inline: true },
                { name: '✨ Toplam XP', value: `\`${currentXp}\``, inline: true },
                { name: '🎯 Kalan XP', value: `\`${remainingXp} XP\``, inline: true },
                { name: `📈 İlerleme Durumu (%${percentage})`, value: `${progressBar} \`(${currentXp}/${requiredXp} XP)\``, inline: false }
            )
            .setThumbnail(targetUser.displayAvatarURL({ dynamic: true, size: 512 }))
            .setTimestamp()
            .setFooter({ text: `${interaction.guild.name} • Zoro Seviye Sistemi`, iconURL: interaction.guild.iconURL({ dynamic: true }) });

        await interaction.reply({ embeds: [embed] });

    } catch (err) {
        console.error('Seviye komutu hatası:', err);
        await interaction.reply({ content: 'Seviye bilgileri alınırken bir hata oluştu!', ephemeral: true });
    }
}