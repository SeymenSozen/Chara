import { pool } from './db.js';
import chalk from 'chalk';
import { calculate_draw_multiplier } from './draws.js';

const C = chalk.red(':) ');
const DEFAULT_EVENT = 'aktif_etkinlik';

/**
 * Sunucunun tüm etkinlik ve kış etkinliği ayarlarını getirir.
 */
export async function get_event_status(guildID) {
    try {
        const query = `
            SELECT 
                etkinlik_aktif,
                etkinlik_carpan,
                etkinlik_baslik,
                etkinlik_aciklama,
                etkinlik_duyuru_kanal_id,
                etkinlik_duyuru_mesaj_id,
                kis_duyuru_kanal_id,
                kis_metin_kanal_id,
                kis_ses_kanal_id
            FROM discord.settings
            WHERE guild_id = $1;
        `;
        const result = await pool.query(query, [guildID]);
        if (result.rows.length === 0) {
            return {
                active: false,
                globalMultiplier: 1.0,
                title: null,
                description: null,
                announcementChannelId: null,
                announcementMessageId: null,
                winterAnnouncementChannelId: null,
                winterTextChannelId: null,
                winterVoiceChannelId: null
            };
        }
        const row = result.rows[0];
        return {
            active: Boolean(row.etkinlik_aktif),
            globalMultiplier: Number(row.etkinlik_carpan) || 1.0,
            title: row.etkinlik_baslik || null,
            description: row.etkinlik_aciklama || null,
            announcementChannelId: row.etkinlik_duyuru_kanal_id || null,
            announcementMessageId: row.etkinlik_duyuru_mesaj_id || null,
            winterAnnouncementChannelId: row.kis_duyuru_kanal_id || null,
            winterTextChannelId: row.kis_metin_kanal_id || null,
            winterVoiceChannelId: row.kis_ses_kanal_id || null
        };
    } catch (err) {
        console.error(C + 'get_event_status hatası:', err.message);
        throw err;
    }
}

/**
 * Etkinliği başlatır veya bitirir.
 */
export async function set_event_status(guildID, isActive, multiplier = null, meta = {}) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        await client.query(
            `INSERT INTO discord.settings (
                guild_id, etkinlik_aktif, etkinlik_carpan,
                etkinlik_baslik, etkinlik_aciklama,
                etkinlik_duyuru_kanal_id, etkinlik_duyuru_mesaj_id
            )
            VALUES ($1, $2, COALESCE($3, 1.0), $4, $5, $6, $7)
            ON CONFLICT (guild_id)
            DO UPDATE SET 
                etkinlik_aktif = EXCLUDED.etkinlik_aktif,
                etkinlik_carpan = COALESCE($3, discord.settings.etkinlik_carpan),
                etkinlik_baslik = COALESCE($4, discord.settings.etkinlik_baslik),
                etkinlik_aciklama = COALESCE($5, discord.settings.etkinlik_aciklama),
                etkinlik_duyuru_kanal_id = COALESCE($6, discord.settings.etkinlik_duyuru_kanal_id),
                etkinlik_duyuru_mesaj_id = COALESCE($7, discord.settings.etkinlik_duyuru_mesaj_id);`,
            [
                guildID,
                isActive,
                multiplier,
                meta.title ?? null,
                meta.description ?? null,
                meta.announcementChannelId ?? null,
                meta.announcementMessageId ?? null
            ]
        );

        let deletedCount = 0;
        if (!isActive) {
            const delRes = await client.query(
                `DELETE FROM discord.events WHERE guild_id = $1 AND event_name = $2;`,
                [guildID, DEFAULT_EVENT]
            );
            deletedCount = delRes.rowCount || 0;
        }

        await client.query('COMMIT');
        return { active: isActive, deletedCount };
    } catch (err) {
        await client.query('ROLLBACK');
        console.error(C + 'set_event_status hatası:', err.message);
        throw err;
    } finally {
        client.release();
    }
}

/**
 * Etkinlik bilgilerini ve kış etkinliği sığınak/duyuru kanallarını günceller.
 */
export async function update_event_config(guildID, updates = {}) {
    try {
        const query = `
            INSERT INTO discord.settings (
                guild_id, etkinlik_baslik, etkinlik_aciklama, etkinlik_carpan,
                kis_duyuru_kanal_id, kis_metin_kanal_id, kis_ses_kanal_id
            )
            VALUES ($1, $2, $3, COALESCE($4, 1.0), $5, $6, $7)
            ON CONFLICT (guild_id)
            DO UPDATE SET
                etkinlik_baslik = COALESCE($2, discord.settings.etkinlik_baslik),
                etkinlik_aciklama = COALESCE($3, discord.settings.etkinlik_aciklama),
                etkinlik_carpan = COALESCE($4, discord.settings.etkinlik_carpan),
                kis_duyuru_kanal_id = COALESCE($5, discord.settings.kis_duyuru_kanal_id),
                kis_metin_kanal_id = COALESCE($6, discord.settings.kis_metin_kanal_id),
                kis_ses_kanal_id = COALESCE($7, discord.settings.kis_ses_kanal_id)
            RETURNING *;
        `;
        const values = [
            guildID,
            updates.title ?? null,
            updates.description ?? null,
            updates.multiplier ?? null,
            updates.winterAnnouncementChannelId ?? null,
            updates.winterTextChannelId ?? null,
            updates.winterVoiceChannelId ?? null
        ];
        const result = await pool.query(query, values);
        return result.rows[0];
    } catch (err) {
        console.error(C + 'update_event_config hatası:', err.message);
        throw err;
    }
}

/**
 * Aktif etkinliği olan tüm sunucuları getirir (Kar yağışı zamanlayıcısı için).
 */
export async function get_all_active_event_guilds() {
    try {
        const query = `
            SELECT 
                guild_id,
                etkinlik_carpan,
                kis_duyuru_kanal_id,
                kis_metin_kanal_id,
                kis_ses_kanal_id
            FROM discord.settings
            WHERE etkinlik_aktif = TRUE;
        `;
        const result = await pool.query(query);
        return result.rows;
    } catch (err) {
        console.error(C + 'get_all_active_event_guilds hatası:', err.message);
        throw err;
    }
}

/**
 * Kullanıcının etkinlik tokenini, canlı çarpanını ve sıralamasını getirir.
 */
export async function get_event_stats(guildID, memberID) {
    try {
        const userQuery = `
            SELECT tokens
            FROM discord.events
            WHERE guild_id = $1 AND member_id = $2 AND event_name = $3;
        `;
        const rankQuery = `
            SELECT COUNT(*) + 1 AS rank
            FROM discord.events
            WHERE guild_id = $1 AND event_name = $2
              AND tokens > COALESCE((
                  SELECT tokens FROM discord.events
                  WHERE guild_id = $1 AND member_id = $3 AND event_name = $2
              ), 0);
        `;

        const [userRes, rankRes] = await Promise.all([
            pool.query(userQuery, [guildID, memberID, DEFAULT_EVENT]),
            pool.query(rankQuery, [guildID, DEFAULT_EVENT, memberID])
        ]);

        const tokens = Number(userRes.rows[0]?.tokens) || 0;
        return {
            tokens,
            userMultiplier: calculate_draw_multiplier(tokens),
            rank: Number(rankRes.rows[0]?.rank) || 1
        };
    } catch (err) {
        console.error(C + 'get_event_stats hatası:', err.message);
        throw err;
    }
}

/**
 * Kullanıcıya belirtilen miktarda (örn: sığınak ödülü 100-200) etkinlik tokeni ekler.
 */
export async function add_event_tokens(guildID, memberID, exactAmount = 100) {
    try {
        const query = `
            INSERT INTO discord.events (guild_id, member_id, event_name, tokens, updated_at)
            VALUES ($1, $2, $3, $4, NOW())
            ON CONFLICT (guild_id, member_id, event_name)
            DO UPDATE SET 
                tokens = discord.events.tokens + EXCLUDED.tokens,
                updated_at = NOW()
            RETURNING tokens;
        `;

        const result = await pool.query(query, [
            guildID,
            memberID,
            DEFAULT_EVENT,
            exactAmount
        ]);

        const newTokens = Number(result.rows[0].tokens);
        return {
            tokens: newTokens,
            earned: exactAmount,
            userMultiplier: calculate_draw_multiplier(newTokens)
        };
    } catch (err) {
        console.error(C + 'add_event_tokens hatası:', err.message);
        throw err;
    }
}

/**
 * Sunucudaki en yüksek tokenli ilk N kullanıcıyı getirir.
 */
export async function get_event_leaderboard(guildID, limit = 5) {
    try {
        const query = `
            SELECT member_id, tokens
            FROM discord.events
            WHERE guild_id = $1 AND event_name = $2 AND tokens > 0
            ORDER BY tokens DESC, updated_at ASC
            LIMIT $3;
        `;
        const result = await pool.query(query, [guildID, DEFAULT_EVENT, limit]);
        return result.rows;
    } catch (err) {
        console.error(C + 'get_event_leaderboard hatası:', err.message);
        throw err;
    }
}