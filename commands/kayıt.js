import {
    SlashCommandBuilder,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    ActionRowBuilder,
    MessageFlags
} from 'discord.js';
import { get_valorant_user } from '../database/valorant.js';

export const data = new SlashCommandBuilder()
    .setName('kayıt')
    .setDescription('Valorant isim ve etiketini girerek hesabını kaydeder ve rank rolünü alır.');

export async function execute(interaction) {
    if (!interaction.guild) {
        return interaction.reply({
            content: 'Bu komut sadece sunucularda kullanılabilir!',
            flags: MessageFlags.Ephemeral
        });
    }

    let savedName = '';
    let savedTag = '';

    const record = await get_valorant_user(interaction.guildId, interaction.user.id).catch(() => null);
    if (record?.username) {
        const hashIndex = record.username.lastIndexOf('#');
        if (hashIndex !== -1) {
            savedName = record.username.slice(0, hashIndex);
            savedTag = record.username.slice(hashIndex + 1);
        }
    }

    const modal = new ModalBuilder()
        .setCustomId('valorant_kayit_modal')
        .setTitle('Valorant Hesap Kaydı');

    const nameInput = new TextInputBuilder()
        .setCustomId('val_isim')
        .setLabel('Oyun İçi İsmin (Riot ID)')
        .setPlaceholder('Örn: AlcoholicLuffy')
        .setStyle(TextInputStyle.Short)
        .setMinLength(2)
        .setMaxLength(16)
        .setRequired(true);

    const tagInput = new TextInputBuilder()
        .setCustomId('val_tag')
        .setLabel('Etiket (Tag)')
        .setPlaceholder('Örn: TR1 veya #TR1')
        .setStyle(TextInputStyle.Short)
        .setMinLength(2)
        .setMaxLength(6)
        .setRequired(true);

    if (savedName) nameInput.setValue(savedName);
    if (savedTag) tagInput.setValue(savedTag);

    modal.addComponents(
        new ActionRowBuilder().addComponents(nameInput),
        new ActionRowBuilder().addComponents(tagInput)
    );

    await interaction.showModal(modal);
}