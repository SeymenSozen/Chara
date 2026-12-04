import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, MessageFlags } from 'discord.js';
import { finish_draw_and_pick_winners } from '../database/draws.js';

export const data = new SlashCommandBuilder()
    .setName('çekilişbitir')
    .setDescription('Aktif çekilişi sonlandırır ve token çarpanlarına göre kazananları belirler.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addIntegerOption(option =>
        option
            .setName('cekilis_id')
            .setDescription('Bitirilecek çekilişin ID numarası (Örn: 1)')
            .setMinValue(1)
            .setRequired(true)
    )
    .addIntegerOption(option =>
        option
            .setName('kazanan_sayisi')
            .setDescription('Seçilecek kazanan sayısı (Varsayılan: 3)')
            .setMinValue(1)
            .setMaxValue(20)
            .setRequired(false)
    );

export async function execute(interaction) {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
        return interaction.reply({
            content: '⛔ Bu komutu kullanmak için **Yönetici (Administrator)** yetkisine sahip olmalısın.',
            flags: MessageFlags.Ephemeral
        });
    }

    await interaction.deferReply();

    const drawId = interaction.options.getInteger('cekilis_id');
    const winnerCount = interaction.options.getInteger('kazanan_sayisi') ?? 3;

    try {
        const { draw, winners, totalParticipants } = await finish_draw_and_pick_winners(
            drawId,
            interaction.guild.id,
            winnerCount
        );

        if (winners.length === 0) {
            return interaction.editReply({
                content: `⚠️ **#${drawId}** numaralı çekiliş kapatıldı ancak hiç katılımcı bulunamadı.`
            });
        }

        const medals = ['🥇', '🥈', '🥉'];
        const winnerLines = winners.map((w, index) => {
            const prefix = medals[index] || `**${index + 1}.**`;
            return `${prefix} <@${w.memberId}> — \`${w.tokens} Token\` (\`${w.weight.toFixed(2)}x\`)`;
        });

        const embed = new EmbedBuilder()
            .setColor('#FFD700')
            .setTitle(`🎉 ÇEKİLİŞ SONUÇLANDI • ${draw.title}`)
            .setDescription(winnerLines.join('\n'))
            .addFields(
                { name: '👥 Toplam Katılımcı', value: `\`${totalParticipants}\` kişi`, inline: true },
                { name: '🆔 Çekiliş ID', value: `\`#${draw.draw_id}\``, inline: true }
            )
            .setTimestamp()
            .setFooter({
                text: `Sonlandıran: ${interaction.user.username} • ${interaction.guild.name}`,
                iconURL: interaction.user.displayAvatarURL({ dynamic: true })
            });

        await interaction.editReply({
            content: `🎊 Tebrikler ${winners.map(w => `<@${w.memberId}>`).join(', ')}!`,
            embeds: [embed]
        });

    } catch (err) {
        console.error('Çekiliş bitirme hatası:', err);
        await interaction.editReply({
            content: `❌ Çekiliş bitirilemedi: \`${err.message}\``
        });
    }
}