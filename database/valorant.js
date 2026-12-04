import { pool } from './db.js';
import chalk from 'chalk';

const C = chalk.red(':) ');

/**
 * Kullanıcının sunucudaki kayıtlı Valorant hesabını (isim#tag) getirir.
 * Kayıt yoksa null döndürür.
 */
export async function get_valorant_user(guildID, memberID) {
    try {
        const query = `
            SELECT guild_id, member_id, username
            FROM discord.valorant
            WHERE guild_id = $1 AND member_id = $2;
        `;
        const result = await pool.query(query, [guildID, memberID]);
        return result.rows[0] || null;
    } catch (err) {
        console.error(C + 'get_valorant_user hatası:', err.message);
        throw err;
    }
}

/**
 * Kullanıcının Valorant hesabını (isim#tag) veritabanına kaydeder veya günceller.
 */
export async function set_valorant_user(guildID, memberID, username) {
    try {
        const query = `
            INSERT INTO discord.valorant (guild_id, member_id, username)
            VALUES ($1, $2, $3)
            ON CONFLICT (guild_id, member_id)
            DO UPDATE SET username = EXCLUDED.username
            RETURNING *;
        `;
        const result = await pool.query(query, [guildID, memberID, username]);
        return result.rows[0];
    } catch (err) {
        console.error(C + 'set_valorant_user hatası:', err.message);
        throw err;
    }
}

/**
 * Kullanıcının sunucudaki Valorant kaydını siler.
 */
export async function delete_valorant_user(guildID, memberID) {
    try {
        const query = `
            DELETE FROM discord.valorant
            WHERE guild_id = $1 AND member_id = $2
            RETURNING *;
        `;
        const result = await pool.query(query, [guildID, memberID]);
        return result.rows[0] || null;
    } catch (err) {
        console.error(C + 'delete_valorant_user hatası:', err.message);
        throw err;
    }
}

/**
 * Sunucunun Valorant ayarlarını ve 25 kademeli rank rollerini getirir.
 */
export async function get_valorant_settings(guildID) {
    try {
        const query = `
            SELECT guild_id, valorant_sistemi, valorant_roller
            FROM discord.settings
            WHERE guild_id = $1;
        `;
        const result = await pool.query(query, [guildID]);
        return result.rows[0] || null;
    } catch (err) {
        console.error(C + 'get_valorant_settings hatası:', err.message);
        throw err;
    }
}

/**
 * Sunucunun Valorant ayarlarını ve rank rollerini kaydeder/günceller.
 */
export async function set_valorant_settings(guildID, valorantSistemi, valorantRoller) {
    try {
        const query = `
            INSERT INTO discord.settings (guild_id, valorant_sistemi, valorant_roller)
            VALUES ($1, $2, $3::jsonb)
            ON CONFLICT (guild_id)
            DO UPDATE SET
                valorant_sistemi = EXCLUDED.valorant_sistemi,
                valorant_roller = EXCLUDED.valorant_roller
            RETURNING *;
        `;
        const result = await pool.query(query, [
            guildID,
            valorantSistemi,
            JSON.stringify(valorantRoller || {})
        ]);
        return result.rows[0];
    } catch (err) {
        console.error(C + 'set_valorant_settings hatası:', err.message);
        throw err;
    }
}