import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { get_event_status, get_event_stats, get_event_leaderboard } from '../database/events.js';

export const data = new SlashCommandBuilder()
    .setName('etkinlik')
    .setDescription('Aktif etkinlikteki token miktarını ve sıralamanı gösterir.')
    .addUserOption(option =>
        option
            .setName('kullanici')
            .setDescription('İstatistiklerine bakmak istediğin kullanıcı')
            .setRequired(false)
    );

export async function execute(interaction) {
    await interaction.deferReply();

    const targetUser = interaction.options.getUser('kullanici') || interaction.user;
    const guildId = interaction.guild.id;

    const [status, stats, topUsers] = await Promise.all([
        get_event_status(guildId),
        get_event_stats(guildId, targetUser.id),
        get_event_leaderboard(guildId, 5)
    ]);

    const totalMultiplier = (stats.userMultiplier * status.globalMultiplier).toFixed(2);

    const leaderboardText = topUsers.length > 0
        ? topUsers
            .map((row, i) => `**${i + 1}.** <@${row.member_id}> — \`${row.tokens}\` Token`)
            .join('\n')
        : '_Henüz kimse token toplamadı._';

    const embed = new EmbedBuilder()
        .setColor(status.active ? '#00FFFF' : '#95A5A6')
        .setAuthor({
            name: `${targetUser.username} • Etkinlik İstatistikleri`,
            iconURL: targetUser.displayAvatarURL({ dynamic: true })
        })
        .addFields(
            {
                name: '📡 Etkinlik Durumu',
                value: status.active ? '🟢 **Aktif**' : '🔴 **Kapalı**',
                inline: true
            },
            {
                name: '❄️ Token',
                value: `\`${stats.tokens}\``,
                inline: true
            },
            {
                name: '⚡ Çarpan',
                value: `\`${totalMultiplier}x\``,
                inline: true
            },
            {
                name: '🏆 Sıralama',
                value: stats.tokens > 0 ? `\`#${stats.rank}\`` : '`Sıralamada değil`',
                inline: true
            },
            {
                name: '📊 Sunucu İlk 5',
                value: leaderboardText,
                inline: false
            }
        )
        .setThumbnail(targetUser.displayAvatarURL({ dynamic: true, size: 256 }))
        .setTimestamp()
        .setFooter({
            text: `${interaction.guild.name} • Etkinlik Sistemi`,
            iconURL: interaction.guild.iconURL({ dynamic: true })
        });

    await interaction.editReply({ embeds: [embed] });
}