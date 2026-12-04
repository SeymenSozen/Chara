import { get_event_status, add_event_tokens } from '../database/events.js';

const cooldowns = new Map();
const COOLDOWN_MS = 30 * 1000; // 30 saniyede bir token kazanımı

export async function handleEventMessage(message) {
    if (!message.guild || message.author.bot) return;

    const guildId = message.guild.id;
    const memberId = message.author.id;
    const key = `${guildId}-${memberId}`;
    const now = Date.now();

    // Spam koruması
    const lastEarned = cooldowns.get(key) || 0;
    if (now - lastEarned < COOLDOWN_MS) return;

    try {
        const status = await get_event_status(guildId);
        if (!status.active) return;

        cooldowns.set(key, now);

        // 3 ile 7 arası rastgele temel token * çarpan
        const baseTokens = Math.floor(Math.random() * 5) + 3;
        await add_event_tokens(guildId, memberId, baseTokens, status.globalMultiplier);
    } catch (err) {
        console.error('Etkinlik mesaj işleme hatası:', err.message);
    }
}