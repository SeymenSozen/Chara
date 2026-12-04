import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ChannelType, MessageFlags } from 'discord.js';
import { create_draw } from '../database/draws.js';

export const data = new SlashCommandBuilder()
    .setName('çekilişoluştur')
    .setDescription('Özel renk, ödül ve şartlarla yeni bir çekiliş başlatır.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(option =>
        option
            .setName('baslik')
            .setDescription('Çekiliş başlığı (Örn: Valorant Yılbaşı Çekilişi)')
            .setRequired(true)
    )
    .addStringOption(option =>
        option
            .setName('aciklama')
            .setDescription('Çekiliş açıklaması (Alt satır için \\n kullanabilirsin)')
            .setRequired(true)
    )
    .addStringOption(option =>
        option
            .setName('emoji')
            .setDescription('Katılım için tıklanacak emoji (Örn: ❄️, 🎃, 🎉 veya sunucu emojisi)')
            .setRequired(true)
    )
    .addChannelOption(option =>
        option
            .setName('kanal')
            .setDescription('Çekiliş mesajının gönderileceği metin kanalı (Boş bırakılırsa bu kanala atılır)')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(false)
    )
    .addRoleOption(option =>
        option
            .setName('rol')
            .setDescription('Çekilişe katılan kişilere otomatik verilecek rol')
            .setRequired(false)
    )
    .addStringOption(option =>
        option
            .setName('renk')
            .setDescription('Embed Hex renk kodu (Örn: #D92B2B kırmızı, #FF7518 turuncu — Varsayılan: #00FFFF)')
            .setRequired(false)
    )
    .addStringOption(option =>
        option
            .setName('oduller')
            .setDescription('Ödül listesi (Alt satır için \\n kullanabilirsin)')
            .setRequired(false)
    )
    .addStringOption(option =>
        option
            .setName('sart1')
            .setDescription('1. Katılım Şartı')
            .setRequired(false)
    )
    .addStringOption(option =>
        option
            .setName('sart2')
            .setDescription('2. Katılım Şartı')
            .setRequired(false)
    )
    .addIntegerOption(option =>
        option
            .setName('token')
            .setDescription('İlk katılımda verilecek etkinlik tokeni (Varsayılan: 100)')
            .setMinValue(0)
            .setMaxValue(10000)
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
    const emojiInput = interaction.options.getString('emoji').trim();
    const targetChannel = interaction.options.getChannel('kanal') || interaction.channel;
    const rewardRole = interaction.options.getRole('rol');
    const rawColor = (interaction.options.getString('renk') || '#00FFFF').trim();
    const rewardsRaw = interaction.options.getString('oduller');
    const sart1 = interaction.options.getString('sart1');
    const sart2 = interaction.options.getString('sart2');
    const entryTokenReward = interaction.options.getInteger('token') ?? 100;

    // Geçerli Hex renk kontrolü
    const normalizedHex = rawColor.startsWith('#') ? rawColor : `#${rawColor}`;
    const validColor = /^#[0-9A-Fa-f]{6}$/.test(normalizedHex) ? normalizedHex : '#00FFFF';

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

        const fields = [];

        if (rewardsRaw) {
            fields.push({
                name: '🏆 Ödüller',
                value: rewardsRaw.replace(/\\n/g, '\n'),
                inline: false
            });
        }

        const conditions = [];
        if (sart1) conditions.push(`• ${sart1}`);
        if (sart2) conditions.push(`• ${sart2}`);

        if (conditions.length > 0) {
            fields.push({
                name: '📋 Katılım Şartları',
                value: conditions.join('\n'),
                inline: false
            });
        }

        const joinLines = [`Katılmak için ${emojiInput} tepkisine tıkla!`];
        if (rewardRole) {
            joinLines.push(`• 🎭 Katılan herkese ${rewardRole} rolü verilir!`);
        }

        fields.push({
            name: '🎟️ Katılım',
            value: joinLines.join('\n'),
            inline: false
        });

        embed.addFields(fields);

        // Seçilen metin kanalına embedi gönder ve emoji ekle
        const targetMessage = await targetChannel.send({ embeds: [embed] });
        await targetMessage.react(emojiInput);

        // Veritabanına kaydet
        const drawRecord = await create_draw({
            guildId: interaction.guild.id,
            channelId: targetChannel.id,
            messageId: targetMessage.id,
            title,
            description,
            emoji: emojiInput,
            requiredRoleId: rewardRole ? rewardRole.id : null,
            entryTokenReward,
            createdBy: interaction.user.id
        });

        await interaction.editReply({
            content: `✅ Çekiliş başarıyla oluşturuldu!\n• **Çekiliş ID:** \`#${drawRecord.draw_id}\`\n• **Kanal:** ${targetChannel}\n• **Renk:** \`${validColor}\`\n• **Emoji:** ${emojiInput}\n• **Verilecek Rol:** ${rewardRole ? `${rewardRole}` : 'Yok'}\n• **Katılım Tokeni:** \`+${entryTokenReward}\``
        });

    } catch (err) {
        console.error('Çekiliş oluşturma hatası:', err);
        await interaction.editReply({
            content: `❌ Çekiliş oluşturulamadı. Botun ${targetChannel} kanalında mesaj gönderme ve tepki ekleme yetkisi olduğundan ve emojinin geçerli olduğundan emin ol.\n\`Hata: ${err.message}\``
        });
    }
}