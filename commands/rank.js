import { SlashCommandBuilder, EmbedBuilder, MessageFlags } from 'discord.js';
import { get_valorant_user } from '../database/valorant.js';
import { getValorantMMR, getRankColor, syncValorantRole } from '../utils/valorant.js';

export const data = new SlashCommandBuilder()
    .setName('rank')
    .setDescription('Kendi veya etiketlediğin bir üyenin kayıtlı Valorant rankını gösterir.')
    .addUserOption(option =>
        option
            .setName('kullanici')
            .setDescription('Rankına bakmak istediğin üye (boş bırakırsan kendi rankına bakar)')
            .setRequired(false)
    );

export async function execute(interaction) {
    if (!interaction.guild) {
        return interaction.reply({
            content: 'Bu komut sadece sunucularda kullanılabilir!',
            flags: MessageFlags.Ephemeral
        });
    }

    const targetUser = interaction.options.getUser('kullanici') || interaction.user;
    await interaction.deferReply();

    try {
        const record = await get_valorant_user(interaction.guildId, targetUser.id);

        if (!record?.username) {
            const isSelf = targetUser.id === interaction.user.id;
            return interaction.editReply({
                content: isSelf
                    ? '❌ Henüz Valorant hesabını kaydetmemişsin! Önce `/kayıt` komutunu kullanarak hesabını bağla.'
                    : `❌ **${targetUser.username}** henüz Valorant hesabını kaydetmemiş.`
            });
        }

        const hashIndex = record.username.lastIndexOf('#');
        if (hashIndex === -1) {
            return interaction.editReply({
                content: '❌ Kayıtlı kullanıcı adı formatı hatalı görünüyor. Lütfen `/kayıt` ile yeniden kaydet.'
            });
        }

        const riotName = record.username.slice(0, hashIndex);
        const riotTag = record.username.slice(hashIndex + 1);

        const mmrResponse = await getValorantMMR(riotName, riotTag, 'eu');
        const playerData = mmrResponse?.data;

        if (!playerData) {
            return interaction.editReply({
                content: `❌ **${record.username}** için API'den güncel MMR verisi alınamadı.`
            });
        }

        const rankName = playerData.currenttierpatched || 'Derecesiz';
        const embedColor = getRankColor(rankName);
        const rrChange = playerData.mmr_change_to_last_game;
        const rrChangeText = typeof rrChange === 'number'
            ? (rrChange >= 0 ? `+${rrChange} KP` : `${rrChange} KP`)
            : 'Veri yok';

        let assignedRoleText = null;
        try {
            const targetMember = await interaction.guild.members.fetch(targetUser.id);
            assignedRoleText = await syncValorantRole(interaction.guild, targetMember, rankName);
        } catch (roleErr) {
            console.error('Rank sorgusunda rol güncellenemedi:', roleErr.message);
        }

        const fields = [
            { name: '🏆 Güncel Rank', value: rankName, inline: true },
            { name: '📊 Mevcut KP (RR)', value: `${playerData.ranking_in_tier ?? 0} / 100 KP`, inline: true },
            { name: '📈 Son Maç Değişimi', value: rrChangeText, inline: true }
        ];

        if (assignedRoleText) {
            fields.push({ name: '🎖️ Rank Rolü', value: assignedRoleText, inline: true });
        }

        const embed = new EmbedBuilder()
            .setColor(embedColor)
            .setAuthor({
                name: `${playerData.name || riotName}#${playerData.tag || riotTag}`,
                ...(playerData.images?.small ? { iconURL: playerData.images.small } : {})
            })
            .setTitle(`🎯 ${targetUser.username} • ${rankName}`)
            .addFields(fields)
            .setFooter({
                text: `${interaction.user.username} tarafından sorgulandı`,
                iconURL: interaction.user.displayAvatarURL({ dynamic: true })
            })
            .setTimestamp();

        if (playerData.images?.large) {
            embed.setThumbnail(playerData.images.large);
        }

        return interaction.editReply({ embeds: [embed] });
    } catch (err) {
        console.error('Rank komutu hatası:', err);
        return interaction.editReply({
            content: '❌ Rank bilgisi çekilirken bir hata oluştu.'
        });
    }
}