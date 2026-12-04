import { Events } from 'discord.js';
import chalk from 'chalk';
import { get_active_draw_by_message, register_draw_participant } from '../database/draws.js';

const C = chalk.red(':) ');

export const name = Events.MessageReactionAdd;
export const once = false;

export async function execute(reaction, user) {
    if (user.bot) return;

    try {
        if (reaction.partial) await reaction.fetch();
        if (reaction.message.partial) await reaction.message.fetch();

        const message = reaction.message;
        if (!message.guild) return;

        // Bu mesaj aktif bir çekilişe ait mi?
        const draw = await get_active_draw_by_message(message.id);
        if (!draw) return;

        // Tıklanan emoji çekiliş emojisiyle eşleşiyor mu?
        const reactedUnicode = reaction.emoji.name;
        const reactedFull = reaction.emoji.toString();
        const isMatch =
            draw.emoji === reactedFull ||
            draw.emoji === reactedUnicode ||
            (reaction.emoji.id && draw.emoji.includes(reaction.emoji.id));

        if (!isMatch) return;

        // Katılımcıyı kaydet, +100 token ver ve çarpanını hesapla
        const result = await register_draw_participant(
            draw.draw_id,
            message.guild.id,
            user.id,
            draw.entry_token_reward
        );

        // Çekiliş için verilecek rol tanımlıysa kullanıcıya rolü ekle
        if (draw.required_role_id) {
            const member = await message.guild.members.fetch(user.id).catch(() => null);
            if (member && !member.roles.cache.has(draw.required_role_id)) {
                await member.roles.add(draw.required_role_id).catch(err => {
                    console.error(chalk.red(`:( Rol verme hatası (${user.tag}):`), err.message);
                });
            }
        }

        if (!result.alreadyJoined) {
            console.log(
                `${C} [Çekiliş #${draw.draw_id}] ${user.tag} katıldı! (+${draw.entry_token_reward} Token | Toplam: ${result.participant.tokens_snapshot} | Çarpan: ${result.participant.multiplier}x)`
            );
        }

    } catch (err) {
        console.error('messageReactionAdd çekiliş hatası:', err);
    }
}