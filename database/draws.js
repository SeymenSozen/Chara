import { pool } from './db.js';
import chalk from 'chalk';

const C = chalk.red(':) ');
const DEFAULT_EVENT = 'aktif_etkinlik';

/**
 * Canlı çarpan formülü:
 * - Taban: 1.00x
 * - Her 100 token = +0.01x (Örn: 100 token = 1.01x, 1000 token = 1.10x)
 * - Maksimum çarpan sınırı: 1.20x (2000+ token)
 */
export function calculate_draw_multiplier(tokens = 0) {
    const tokenBonus = Math.floor(Math.max(0, Number(tokens) || 0) / 100) * 0.01;
    const rawMultiplier = 1.00 + tokenBonus;
    return Number(Math.min(1.20, rawMultiplier).toFixed(2));
}

/**
 * Yeni bir çekilişi veritabanına kaydeder.
 */
export async function create_draw({
    guildId,
    channelId,
    messageId,
    title,
    description,
    emoji,
    requiredRoleId = null,
    entryTokenReward = 100,
    createdBy
}) {
    try {
        const query = `
            INSERT INTO discord.draws (
                guild_id, channel_id, message_id, title, description,
                emoji, required_role_id, entry_token_reward, created_by
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING *;
        `;
        const values = [
            guildId,
            channelId,
            messageId,
            title,
            description,
            emoji,
            requiredRoleId,
            entryTokenReward,
            createdBy
        ];
        const result = await pool.query(query, values);
        return result.rows[0];
    } catch (err) {
        console.error(C + 'create_draw hatası:', err.message);
        throw err;
    }
}

/**
 * Mesaj ID'sine göre aktif çekilişi getirir.
 */
export async function get_active_draw_by_message(messageId) {
    try {
        const query = `
            SELECT * FROM discord.draws
            WHERE message_id = $1 AND is_active = TRUE;
        `;
        const result = await pool.query(query, [messageId]);
        return result.rows[0] || null;
    } catch (err) {
        console.error(C + 'get_active_draw_by_message hatası:', err.message);
        throw err;
    }
}

/**
 * Tüm sunuculardaki aktif çekilişleri getirir (Bot açılış senkronizasyonu için).
 */
export async function get_all_active_draws() {
    try {
        const query = `
            SELECT * FROM discord.draws
            WHERE is_active = TRUE;
        `;
        const result = await pool.query(query);
        return result.rows;
    } catch (err) {
        console.error(C + 'get_all_active_draws hatası:', err.message);
        throw err;
    }
}

/**
 * Kullanıcıyı çekilişe kaydeder ve ilk katılımda katılım tokenini verir (anti-farm korumalı).
 */
export async function register_draw_participant(drawId, guildId, memberId, rewardTokens = 100) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        const existingRes = await client.query(
            `SELECT * FROM discord.draw_participants WHERE draw_id = $1 AND member_id = $2;`,
            [drawId, memberId]
        );
        if (existingRes.rows.length > 0) {
            await client.query('COMMIT');
            return { alreadyJoined: true, participant: existingRes.rows[0] };
        }

        const eventRes = await client.query(
            `INSERT INTO discord.events (guild_id, member_id, event_name, tokens, updated_at)
             VALUES ($1, $2, $3, $4, NOW())
             ON CONFLICT (guild_id, member_id, event_name)
             DO UPDATE SET
                 tokens = discord.events.tokens + EXCLUDED.tokens,
                 updated_at = NOW()
             RETURNING tokens;`,
            [guildId, memberId, DEFAULT_EVENT, rewardTokens]
        );
        const totalTokens = Number(eventRes.rows[0].tokens);

        const insertRes = await client.query(
            `INSERT INTO discord.draw_participants (
                draw_id, guild_id, member_id, tokens_snapshot
            )
            VALUES ($1, $2, $3, $4)
            RETURNING *;`,
            [drawId, guildId, memberId, totalTokens]
        );

        await client.query('COMMIT');
        return {
            alreadyJoined: false,
            participant: insertRes.rows[0]
        };
    } catch (err) {
        await client.query('ROLLBACK');
        console.error(C + 'register_draw_participant hatası:', err.message);
        throw err;
    } finally {
        client.release();
    }
}

/**
 * Çekilişi kapatır ve katılımcıların güncel tokenlerine göre ağırlıklı kazananları seçer.
 */
export async function finish_draw_and_pick_winners(drawId, guildId, winnerCount = 1) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        const drawRes = await client.query(
            `SELECT * FROM discord.draws WHERE draw_id = $1 AND guild_id = $2;`,
            [drawId, guildId]
        );
        if (drawRes.rows.length === 0) {
            throw new Error('Bu ID ile bir çekiliş bulunamadı.');
        }

        const draw = drawRes.rows[0];

        // Katılımcıları güncel etkinlik tokenleriyle birleştir
        const participantsRes = await client.query(
            `SELECT 
                p.member_id,
                COALESCE(e.tokens, p.tokens_snapshot, 100) AS current_tokens
             FROM discord.draw_participants p
             LEFT JOIN discord.events e 
               ON e.guild_id = p.guild_id 
              AND e.member_id = p.member_id 
              AND e.event_name = $2
             WHERE p.draw_id = $1;`,
            [drawId, DEFAULT_EVENT]
        );

        const poolList = participantsRes.rows.map(row => {
            const tokens = Number(row.current_tokens) || 0;
            const weight = calculate_draw_multiplier(tokens);
            return {
                memberId: row.member_id,
                tokens,
                weight
            };
        });

        // Ağırlıklı rastgele seçim (aynı kişi iki kez seçilmez)
        const winners = [];
        const remaining = [...poolList];
        const targetCount = Math.min(winnerCount, remaining.length);

        for (let i = 0; i < targetCount; i++) {
            const totalWeight = remaining.reduce((sum, item) => sum + item.weight, 0);
            let randomPoint = Math.random() * totalWeight;

            let selectedIndex = 0;
            for (let j = 0; j < remaining.length; j++) {
                randomPoint -= remaining[j].weight;
                if (randomPoint <= 0) {
                    selectedIndex = j;
                    break;
                }
            }

            winners.push(remaining[selectedIndex]);
            remaining.splice(selectedIndex, 1);
        }

        // Çekilişi pasif yap
        await client.query(
            `UPDATE discord.draws SET is_active = FALSE WHERE draw_id = $1;`,
            [drawId]
        );

        await client.query('COMMIT');
        return {
            draw,
            winners,
            totalParticipants: poolList.length
        };
    } catch (err) {
        await client.query('ROLLBACK');
        console.error(C + 'finish_draw_and_pick_winners hatası:', err.message);
        throw err;
    } finally {
        client.release();
    }
}