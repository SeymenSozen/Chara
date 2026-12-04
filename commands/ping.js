import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

export const data = new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Botun pingini ve gecikme sürelerini gösterir.');

/**
 * @param {import('discord.js').ChatInputCommandInteraction} interaction
 */
export async function execute(interaction) {
    // Önce "Ölçülüyor..." mesajını gönderip yanıt nesnesini yakalayalım
    const sent = await interaction.reply({ 
        content: '🏓 Ping hesaplanıyor...', 
        fetchReply: true, 
        ephemeral: true 
    });

    // Gecikme sürelerini hesapla
    const roundtripLatency = sent.createdTimestamp - interaction.createdTimestamp;
    const apiLatency = Math.round(interaction.client.ws.ping);

    // Şık bir Embed oluşturalım
    const pingEmbed = new EmbedBuilder()
        .setColor('#26ff00') // Discord mavisi
        .setTitle('🏓 Pong! Bot Durumu')
        .setDescription('Zoro aktif ve sorunsuz çalışıyor.')
        .addFields(
            { name: '🤖 Bot Gecikmesi', value: `\`${roundtripLatency}ms\``, inline: true },
            { name: '🌐 API Gecikmesi', value: `\`${apiLatency}ms\``, inline: true }
        )
        .setTimestamp()
        .setFooter({ text: `${interaction.user.tag} tarafından istendi.`, iconURL: interaction.user.displayAvatarURL() });

    // İlk mesajı embed ile güncelleyelim
    await interaction.editReply({
        content: null,
        embeds: [pingEmbed]
    });
}