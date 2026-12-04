import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ChannelType, MessageFlags } from 'discord.js';
import { set_event_status } from '../database/events.js';
import { scheduleNextSnowfall } from '../tasks/karYagisi.js';

export const data = new SlashCommandBuilder()
    .setName('etkinlikoluştur')
    .setDescription('Özel tema, çarpan ve duyuru embedi ile yeni bir sunucu etkinliği başlatır.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(option =>
        option
            .setName('baslik')
            .setDescription('Etkinlik başlığı (Örn: ❄️ KIŞ ETKİNLİĞİ BAŞLADI ☃️)')
            .setRequired(true)
    )
    .addStringOption(option =>
        option
            .setName('aciklama')
            .setDescription('Etkinlik açıklaması (Alt satır için \\n kullanabilirsin)')
            .setRequired(true)
    )
    .addChannelOption(option =>
        option
            .setName('kanal')
            .setDescription('Duyuru embedinin gönderileceği kanal (Boş bırakılırsa bu kanala atılır)')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(false)
    )
    .addRoleOption(option =>
        option
            .setName('rol')
            .setDescription('Duyuruda etiketlenecek / ilgili rol (İsteğe bağlı)')
            .setRequired(false)
    )
    .addStringOption(option =>
        option
            .setName('renk')
            .setDescription('Embed Hex renk kodu (Örn: #38BDF8 buz mavisi)')
            .setRequired(false)
    )
    .addNumberOption(option =>
        option
            .setName('carpan')
            .setDescription('Genel jeton kazanım çarpanı (Varsayılan: 1.0)')
            .setMinValue(0.5)
            .setMaxValue(10.0)
            .setRequired(false)
    )
    .addStringOption(option =>
        option
            .setName('bilgi1')
            .setDescription('1. Ekstra Bilgi / Kural alanı (İsteğe bağlı)')
            .setRequired(false)
    )
    .addStringOption(option =>
        option
            .setName('bilgi2')
            .setDescription('2. Ekstra Bilgi / Ödül alanı (İsteğe bağlı)')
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

    const title = interaction.options.getString('baslik');
    const description = interaction.options.getString('aciklama').replace(/\\n/g, '\n');
    const targetChannel = interaction.options.getChannel('kanal') || interaction.channel;
    const targetRole = interaction.options.getRole('rol');
    const rawColor = (interaction.options.getString('renk') || '#38BDF8').trim();
    const multiplier = interaction.options.getNumber('carpan') ?? 1.0;
    const bilgi1 = interaction.options.getString('bilgi1');
    const bilgi2 = interaction.options.getString('bilgi2');

    const normalizedHex = rawColor.startsWith('#') ? rawColor : `#${rawColor}`;
    const validColor = /^#[0-9A-Fa-f]{6}$/.test(normalizedHex) ? normalizedHex : '#38BDF8';

    const guildIcon = interaction.guild.iconURL({ dynamic: true, size: 512 });
    const organizerAvatar = interaction.user.displayAvatarURL({ dynamic: true, size: 256 });

    try {
        const embed = new EmbedBuilder()
            .setColor(validColor)
            .setTitle(title)
            .setDescription(description)
            .setTimestamp()
            .setFooter({
                text: `Düzenleyen: ${interaction.user.username} • ${interaction.guild.name}`,
                iconURL: organizerAvatar
            });

        if (guildIcon) {
            embed.setThumbnail(guildIcon);
        }

        const fields = [
            {
                name: '⚡ Etkinlik Çarpanı',
                value: `\`${multiplier.toFixed(2)}x\` Jeton Kazanımı Aktif`,
                inline: true
            },
            {
                name: '📊 Durum',
                value: '🟢 **Aktif** (`/etkinlik` ile bakiyeni gör)',
                inline: true
            }
        ];

        if (targetRole) {
            fields.push({
                name: '🎭 İlgili Rol',
                value: `${targetRole}`,
                inline: true
            });
        }

        if (bilgi1) {
            fields.push({
                name: '📌 Nasıl Jeton Kazanılır?',
                value: bilgi1.replace(/\\n/g, '\n'),
                inline: false
            });
        }

        if (bilgi2) {
            fields.push({
                name: '🎁 Etkinlik Avantajı',
                value: bilgi2.replace(/\\n/g, '\n'),
                inline: false
            });
        }

        embed.addFields(fields);

        const sentMsg = await targetChannel.send({
            content: targetRole ? `${targetRole}` : null,
            embeds: [embed]
        });

        await set_event_status(interaction.guild.id, true, multiplier, {
            title,
            description,
            announcementChannelId: targetChannel.id,
            announcementMessageId: sentMsg.id
        });

        scheduleNextSnowfall(interaction.client, interaction.guild.id);

        await interaction.editReply({
            content: `✅ Etkinlik başlatıldı!\n• **Başlık:** ${title}\n• **Kanal:** ${targetChannel}\n• **Çarpan:** \`${multiplier.toFixed(2)}x\`\n\n💡 Kış etkinliği kar yağışı kanallarını ayarlamak için \`/etkinlikdüzenle\` komutunu kullanabilirsin.`
        });

    } catch (err) {
        console.error('Etkinlik oluşturma hatası:', err);
        await interaction.editReply({
            content: `❌ Etkinlik başlatılamadı: \`${err.message}\``
        });
    }
}