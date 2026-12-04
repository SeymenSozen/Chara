import { EmbedBuilder, MessageFlags } from 'discord.js';
import { getValorantMMR, getRankColor, syncValorantRole } from '../utils/valorant.js';
import { set_valorant_user } from '../database/valorant.js';

export default {
    name: 'interactionCreate',
    async execute(interaction) {
        try {
            if (interaction.isChatInputCommand()) {
                const command = interaction.client.commands.get(interaction.commandName);
                if (!command) return;
                await command.execute(interaction);
                return;
            }

            if (interaction.isModalSubmit() && interaction.customId === 'valorant_kayit_modal') {
                await interaction.deferReply();

                const rawName = interaction.fields.getTextInputValue('val_isim').trim();
                const rawTag = interaction.fields.getTextInputValue('val_tag').trim();
                const cleanTag = rawTag.replace(/^#+/, '');

                if (!rawName || !cleanTag) {
                    return interaction.editReply({
                        content: '❌ İsim ve etiket alanları boş bırakılamaz.'
                    });
                }

                const mmrResponse = await getValorantMMR(rawName, cleanTag, 'eu');
                const playerData = mmrResponse?.data;

                if (!playerData) {
                    return interaction.editReply({
                        content: `❌ **${rawName}#${cleanTag}** hesabı bulunamadı veya MMR verisi alınamadı.`
                    });
                }

                const verifiedName = playerData.name || rawName;
                const verifiedTag = playerData.tag || cleanTag;
                const fullUsername = `${verifiedName}#${verifiedTag}`;
                const rankName = playerData.currenttierpatched || 'Derecesiz';

                let savedToDb = false;
                let assignedRoleText = null;

                if (interaction.guildId) {
                    try {
                        await set_valorant_user(interaction.guildId, interaction.user.id, fullUsername);
                        savedToDb = true;
                    } catch (dbErr) {
                        console.error('SQL kayıt hatası:', dbErr.message);
                    }

                    try {
                        assignedRoleText = await syncValorantRole(interaction.guild, interaction.member, rankName);
                    } catch (roleErr) {
                        console.error('Kayıt sırasında rank rolü verilirken hata:', roleErr.message);
                    }
                }

                const embedColor = getRankColor(rankName);
                const rrChange = playerData.mmr_change_to_last_game;
                const rrChangeText = typeof rrChange === 'number'
                    ? (rrChange >= 0 ? `+${rrChange} KP` : `${rrChange} KP`)
                    : 'Veri yok';

                const fields = [
                    { name: '🏆 Güncel Rank', value: rankName, inline: true },
                    { name: '📊 Mevcut KP (RR)', value: `${playerData.ranking_in_tier ?? 0} / 100 KP`, inline: true },
                    { name: '📈 Son Maç Değişimi', value: rrChangeText, inline: true }
                ];

                if (assignedRoleText) {
                    fields.push({ name: '🎖️ Verilen Rol', value: assignedRoleText, inline: true });
                }

                const embed = new EmbedBuilder()
                    .setColor(embedColor)
                    .setAuthor({
                        name: fullUsername,
                        ...(playerData.images?.small ? { iconURL: playerData.images.small } : {})
                    })
                    .setTitle(`✅ Hesap Kaydedildi • ${rankName}`)
                    .addFields(fields)
                    .setFooter({
                        text: savedToDb
                            ? `${interaction.user.username} • Veritabanına kaydedildi`
                            : `${interaction.user.username} tarafından sorgulandı`,
                        iconURL: interaction.user.displayAvatarURL({ dynamic: true })
                    })
                    .setTimestamp();

                if (playerData.images?.large) {
                    embed.setThumbnail(playerData.images.large);
                }

                return interaction.editReply({ embeds: [embed] });
            }
        } catch (err) {
            console.error('Interaction hatası:', err);
            if (interaction.deferred || interaction.replied) {
                await interaction.editReply({
                    content: '❌ İşlem sırasında bir hata oluştu.'
                }).catch(() => {});
            } else if (interaction.isRepliable()) {
                await interaction.reply({
                    content: '❌ İşlem sırasında bir hata oluştu.',
                    flags: MessageFlags.Ephemeral
                }).catch(() => {});
            }
        }
    }
};