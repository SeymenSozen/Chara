import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ChannelType, MessageFlags } from 'discord.js';
import { get_event_status } from '../database/events.js';

export const data = new SlashCommandBuilder()
    .setName('kışduyuru')
    .setDescription('Kış Etkinliği, Kar Fırtınası ve Çekiliş Çarpan sistemini anlatan rehber embedini gönderir.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption(option =>
        option
            .setName('kanal')
            .setDescription('Duyurunun gönderileceği kanal (Boş bırakılırsa bu kanala atılır)')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(false)
    )
    .addRoleOption(option =>
        option
            .setName('etiket_rol')
            .setDescription('Duyuru mesajında etiketlenecek rol (İsteğe bağlı)')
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

    const targetChannel = interaction.options.getChannel('kanal') || interaction.channel;
    const mentionRole = interaction.options.getRole('etiket_rol');
    const status = await get_event_status(interaction.guild.id);

    const guildIcon = interaction.guild.iconURL({ dynamic: true, size: 512 });

    const duyuruKanalText = status.winterAnnouncementChannelId ? `<#${status.winterAnnouncementChannelId}>` : '`Ayarlanmadı`';
    const metinKanalText = status.winterTextChannelId ? `<#${status.winterTextChannelId}>` : '`Ayarlanmadı`';
    const sesKanalText = status.winterVoiceChannelId ? `<#${status.winterVoiceChannelId}>` : '`Ayarlanmadı`';

    const embed = new EmbedBuilder()
        .setColor('#38BDF8')
        .setTitle('❄️ KIŞ ETKİNLİĞİ & KAR FIRTINASI BAŞLADI! ☃️')
        .setDescription(
            `Kar fırtınalarında sığınak görevlerini tamamla, **Jeton** biriktir ve çekilişlerde kazanma şansını katla!`
        )
        .addFields(
            {
                name: '🎯 Nasıl Katılınır?',
                value: [
                    `• **Çekilişe katılan herkes otomatik olarak etkinliğe de katılmış sayılır** *(ilk katılımda +100 başlangıç jetonu tanımlanır)*.`,
                    `• Ekstra başvuru yapmana gerek yok; fırtına çıktığında sığınaklara geçmen yeterli!`
                ].join('\n'),
                inline: false
            },
            {
                name: '🌨️ Fırtına & Sığınak Görevleri (100 – 200 Jeton)',
                value: [
                    `Her gün **08:00 – 02:00** arasında (**30–60 dk** aralıklarla) **10–20 dakikalık** kar fırtınası başlar ve ${duyuruKanalText} kanalından duyurulur:`,
                    `• 💬 **Metin Sığınağı (${metinKanalText}):** Fırtına bitmeden **5 mesaj** yaz.`,
                    `• 🔊 **Ses Sığınağı (${sesKanalText}):** Fırtına boyunca toplam **5 dakika** seste kal *(gir-çık yapsan da süren yanmaz)*.`,
                    `• ⚡ İkisini birden yapanlar **iki ayrı jeton ödülü** kazanır!`
                ].join('\n'),
                inline: false
            },
            {
                name: '🎟️ Çekiliş Çarpanı & Sıralama',
                value: [
                    `• Her **100 Jeton = +0.01x** çekiliş şans bonusu *(Taban: \`1.00x\` • Maksimum: \`1.20x\` / 2.000 Jeton)*.`,
                    `• Bakiyeni, çarpanını ve ilk 5 sıralamasını görmek için **\`/etkinlik\`** yazabilirsin.`
                ].join('\n'),
                inline: false
            }
        )
        .setTimestamp()
        .setFooter({
            text: `${interaction.guild.name} • Kış Etkinliği`,
            iconURL: guildIcon || undefined
        });

    if (guildIcon) {
        embed.setAuthor({
            name: `${interaction.guild.name} Etkinlik Sistemi`,
            iconURL: guildIcon
        });
        embed.setThumbnail(guildIcon);
    }

    await targetChannel.send({
        content: mentionRole ? `${mentionRole}` : null,
        embeds: [embed]
    });

    await interaction.editReply({
        content: `✅ Kış etkinliği rehber duyurusu ${targetChannel} kanalına gönderildi!`
    });
}