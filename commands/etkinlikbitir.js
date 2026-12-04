import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ChannelType, MessageFlags } from 'discord.js';
import { set_event_status } from '../database/events.js';

export const data = new SlashCommandBuilder()
    .setName('etkinlikbitir')
    .setDescription('Aktif sunucu etkinliğini sonlandırır ve jeton bakiyelerini sıfırlar.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption(option =>
        option
            .setName('kanal')
            .setDescription('Kapanış duyurusunun atılacağı kanal (Boş bırakılırsa sadece gizli onay verir)')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(false)
    )
    .addStringOption(option =>
        option
            .setName('mesaj')
            .setDescription('Kapanış açıklaması (İsteğe bağlı)')
            .setRequired(false)
    );

export async function execute(interaction) {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
        return interaction.reply({
            content: '⛔ Bu komutu kullanmak için **Yönetici (Administrator)** yetkisine sahip olmalısın.',
            flags: MessageFlags.Ephemeral
        });
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const targetChannel = interaction.options.getChannel('kanal');
    const customMsg = interaction.options.getString('mesaj');

    try {
        const result = await set_event_status(interaction.guild.id, false, 1.0);

        if (targetChannel) {
            const embed = new EmbedBuilder()
                .setColor('#ED4245')
                .setTitle('🛑 ETKİNLİK SONA ERDİ')
                .setDescription(
                    customMsg
                        ? customMsg.replace(/\\n/g, '\n')
                        : 'Sunucu etkinliğimiz tamamlanmıştır. Katılan herkese teşekkürler!'
                )
                .setTimestamp()
                .setFooter({
                    text: `Sonlandıran: ${interaction.user.username} • ${interaction.guild.name}`,
                    iconURL: interaction.user.displayAvatarURL({ dynamic: true })
                });

            await targetChannel.send({ embeds: [embed] });
        }

        await interaction.editReply({
            content: `✅ Etkinlik sonlandırıldı. Temizlenen katılımcı kaydı: \`${result.deletedCount}\``
        });

    } catch (err) {
        console.error('Etkinlik bitirme hatası:', err);
        await interaction.editReply({
            content: `❌ Etkinlik sonlandırılamadı: \`${err.message}\``
        });
    }
}