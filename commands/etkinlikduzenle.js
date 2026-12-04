import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ChannelType, MessageFlags } from 'discord.js';
import { get_event_status, update_event_config } from '../database/events.js';
import { scheduleNextSnowfall, startSnowfall, endSnowfall } from '../tasks/karYagisi.js';

export const data = new SlashCommandBuilder()
    .setName('etkinlikdüzenle')
    .setDescription('Aktif etkinliğin başlığını, ayarlarını ve kış etkinliği kar yağışı kanallarını düzenler.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption(option =>
        option
            .setName('kis_duyuru_kanal')
            .setDescription('Kar yağışı başladı/bitti ve sığınma mesajlarının atılacağı kanal')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(false)
    )
    .addChannelOption(option =>
        option
            .setName('kis_metin_kanal')
            .setDescription('Fırtınada mesaj yazınca sığınılacak metin kanalı')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(false)
    )
    .addChannelOption(option =>
        option
            .setName('kis_ses_kanal')
            .setDescription('Fırtınada girince sığınılacak ses kanalı')
            .addChannelTypes(ChannelType.GuildVoice, ChannelType.GuildStageVoice)
            .setRequired(false)
    )
    .addStringOption(option =>
        option
            .setName('baslik')
            .setDescription('Etkinlik duyuru başlığını güncelle')
            .setRequired(false)
    )
    .addStringOption(option =>
        option
            .setName('aciklama')
            .setDescription('Etkinlik duyuru açıklamasını güncelle (Alt satır için \\n)')
            .setRequired(false)
    )
    .addNumberOption(option =>
        option
            .setName('carpan')
            .setDescription('Genel jeton çarpanını güncelle')
            .setMinValue(0.5)
            .setMaxValue(10.0)
            .setRequired(false)
    )
    .addStringOption(option =>
        option
            .setName('renk')
            .setDescription('Duyuru embed Hex rengini güncelle (Örn: #38BDF8)')
            .setRequired(false)
    )
    .addStringOption(option =>
        option
            .setName('kar_yagisi')
            .setDescription('Kar yağışını manuel başlat/bitir (Test veya özel anlar için)')
            .addChoices(
                { name: '🌨️ Şimdi Kar Yağışı Başlat (15 dk)', value: 'baslat' },
                { name: '🌤️ Aktif Kar Yağışını Bitir', value: 'bitir' }
            )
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

    const winterAnnouncement = interaction.options.getChannel('kis_duyuru_kanal');
    const winterText = interaction.options.getChannel('kis_metin_kanal');
    const winterVoice = interaction.options.getChannel('kis_ses_kanal');
    const newTitle = interaction.options.getString('baslik');
    const newDescRaw = interaction.options.getString('aciklama');
    const newDesc = newDescRaw ? newDescRaw.replace(/\\n/g, '\n') : null;
    const newMultiplier = interaction.options.getNumber('carpan');
    const rawColor = interaction.options.getString('renk');
    const manualSnow = interaction.options.getString('kar_yagisi');

    try {
        await update_event_config(interaction.guild.id, {
            title: newTitle,
            description: newDesc,
            multiplier: newMultiplier,
            winterAnnouncementChannelId: winterAnnouncement?.id ?? null,
            winterTextChannelId: winterText?.id ?? null,
            winterVoiceChannelId: winterVoice?.id ?? null
        });

        const current = await get_event_status(interaction.guild.id);

        // Eğer etkinlik duyuru mesajı kayıtlıysa ve başlık/açıklama/çarpan/renk değiştiyse mevcut embedi güncelle
        if (
            current.announcementChannelId &&
            current.announcementMessageId &&
            (newTitle || newDesc || newMultiplier !== null || rawColor)
        ) {
            const annChannel = await interaction.guild.channels.fetch(current.announcementChannelId).catch(() => null);
            if (annChannel && annChannel.isTextBased()) {
                const annMsg = await annChannel.messages.fetch(current.announcementMessageId).catch(() => null);
                if (annMsg && annMsg.embeds.length > 0) {
                    const updatedEmbed = EmbedBuilder.from(annMsg.embeds[0]);

                    if (newTitle) updatedEmbed.setTitle(newTitle);
                    if (newDesc) updatedEmbed.setDescription(newDesc);
                    if (rawColor) {
                        const normalized = rawColor.trim().startsWith('#') ? rawColor.trim() : `#${rawColor.trim()}`;
                        if (/^#[0-9A-Fa-f]{6}$/.test(normalized)) {
                            updatedEmbed.setColor(normalized);
                        }
                    }
                    if (newMultiplier !== null) {
                        const fields = updatedEmbed.data.fields || [];
                        const multIndex = fields.findIndex(f => f.name.includes('Çarpan'));
                        if (multIndex !== -1) {
                            fields[multIndex].value = `\`${newMultiplier.toFixed(2)}x\` Jeton Kazanımı Aktif`;
                            updatedEmbed.setFields(fields);
                        }
                    }

                    await annMsg.edit({ embeds: [updatedEmbed] }).catch(() => {});
                }
            }
        }

        // Kış kanalları yeni tanımlandıysa zamanlayıcıyı aktif et
        if (current.active && (winterAnnouncement || winterText || winterVoice)) {
            scheduleNextSnowfall(interaction.client, interaction.guild.id);
        }

        // Manuel kar yağışı testi seçildiyse uygula
        let manualNote = '';
        if (manualSnow === 'baslat') {
            const ok = await startSnowfall(interaction.client, interaction.guild.id, 15);
            manualNote = ok
                ? '\n• 🌨️ **Test Kar Yağışı:** Başlatıldı (15 dk)!'
                : '\n• ⚠️ **Test Kar Yağışı Başlatılamadı:** Etkinliğin aktif olduğundan ve kış duyuru + sığınak kanallarının ayarlı olduğundan emin ol.';
        } else if (manualSnow === 'bitir') {
            const ok = await endSnowfall(interaction.client, interaction.guild.id);
            manualNote = ok ? '\n• 🌤️ **Aktif Kar Yağışı:** Sonlandırıldı.' : '\n• ℹ️ Şu an aktif bir kar yağışı yok.';
        }

        const summary = [
            `✅ Etkinlik ayarları güncellendi!`,
            `• **Başlık:** ${current.title || 'Ayarlanmadı'}`,
            `• **Çarpan:** \`${current.globalMultiplier.toFixed(2)}x\``,
            `• **Kış Duyuru Kanalı:** ${current.winterAnnouncementChannelId ? `<#${current.winterAnnouncementChannelId}>` : 'Ayarlanmadı'}`,
            `• **Kış Sığınak Metin:** ${current.winterTextChannelId ? `<#${current.winterTextChannelId}>` : 'Ayarlanmadı'}`,
            `• **Kış Sığınak Ses:** ${current.winterVoiceChannelId ? `<#${current.winterVoiceChannelId}>` : 'Ayarlanmadı'}${manualNote}`
        ];

        await interaction.editReply({ content: summary.join('\n') });

    } catch (err) {
        console.error('Etkinlik düzenleme hatası:', err);
        await interaction.editReply({
            content: `❌ Ayarlar güncellenemedi: \`${err.message}\``
        });
    }
}