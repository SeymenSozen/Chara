import { Events, REST, Routes } from 'discord.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import chalk from 'chalk';
import { get_all_active_draws, register_draw_participant } from '../database/draws.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const C = chalk.red(':) ');

async function syncOfflineDrawReactions(readyClient) {
    try {
        const activeDraws = await get_all_active_draws();
        if (activeDraws.length === 0) return;

        let syncedUsers = 0;

        for (const draw of activeDraws) {
            const guild = await readyClient.guilds.fetch(draw.guild_id).catch(() => null);
            if (!guild) continue;

            const channel = await guild.channels.fetch(draw.channel_id).catch(() => null);
            if (!channel || !channel.isTextBased()) continue;

            const message = await channel.messages.fetch(draw.message_id).catch(() => null);
            if (!message) continue;

            const reaction = message.reactions.cache.find(r =>
                draw.emoji === r.emoji.toString() ||
                draw.emoji === r.emoji.name ||
                (r.emoji.id && draw.emoji.includes(r.emoji.id))
            );
            if (!reaction) continue;

            // 100 kişiden fazla katılım olsa bile tüm tepkileri sayfalayarak çek
            let lastUserId = undefined;
            while (true) {
                const fetchedUsers = await reaction.users.fetch({ limit: 100, after: lastUserId });
                if (fetchedUsers.size === 0) break;

                for (const [, user] of fetchedUsers) {
                    if (user.bot) continue;

                    const res = await register_draw_participant(
                        draw.draw_id,
                        draw.guild_id,
                        user.id,
                        draw.entry_token_reward
                    );

                    if (draw.required_role_id) {
                        const member = await guild.members.fetch(user.id).catch(() => null);
                        if (member && !member.roles.cache.has(draw.required_role_id)) {
                            await member.roles.add(draw.required_role_id).catch(err => {
                                console.error(chalk.red(`:( Rol verme hatası (${user.tag}):`), err.message);
                            });
                        }
                    }

                    if (!res.alreadyJoined) {
                        syncedUsers++;
                    }
                }

                if (fetchedUsers.size < 100) break;
                lastUserId = fetchedUsers.last().id;
            }
        }

        console.log(`${C} Çekiliş senkronizasyonu tamamlandı: ${syncedUsers} yeni katılımcı eklendi.`);
    } catch (error) {
        console.error(chalk.red(':( Çekiliş senkronizasyonu sırasında hata:'), error);
    }
}

export const name = Events.ClientReady;
export const once = true;

export async function execute(readyClient) {
    console.log(`${C} Chara hazır ve 🤖 ${readyClient.user.globalName} ismiyle giriş yaptı`);

    try {
        const commands = [];
        const commandsPath = path.join(__dirname, '../commands');
        const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'));

        for (const file of commandFiles) {
            const filePath = path.join(commandsPath, file);
            const command = await import(`file://${filePath}`);

            if ('data' in command && 'execute' in command) {
                commands.push(command.data.toJSON());
            }
        }

        const restAgent = readyClient.rest?.options?.agent;
        const rest = new REST({ version: '10', agent: restAgent }).setToken(process.env.DISCORD_TOKEN);

        console.log(chalk.blue(`[SYNC] ${commands.length} adet slash komutu Discord ile senkronize ediliyor...`));

        const data = await rest.put(
            Routes.applicationCommands(readyClient.user.id),
            { body: commands },
        );

        console.log(chalk.green(`[BAŞARILI] ${data.length} adet slash komutu başarıyla yüklendi!`));
    } catch (error) {
        console.error(chalk.red('[HATA] Komutlar otomatik yüklenirken bir sorun oluştu:'), error);
    }

    // Bot kapalıyken emojiye basan kullanıcıları veritabanına ve role senkronize et
    await syncOfflineDrawReactions(readyClient);
}