import { pool } from './db.js';
import chalk from 'chalk';

const C = (chalk.red(`:) `));

/**
 * Belirli bir seviye için gereken toplam XP'yi hesaplar.
 */
export function get_required_xp_for_level(level) {
    return Math.pow(2, level);
}

/**
 * Belirli bir kullanıcının sunucudaki level ve XP bilgilerini getirir.
 * Kayıt yoksa varsayılan değerlerle (level 2, 0 XP) döndürür.
 */
export async function get_level(guildID, memberID) {
    try {
        const query = `
        SELECT guild_id, member_id, xp, level
        FROM discord.levels
        WHERE guild_id = $1 and member_id = $2;
        `;
        const result = await pool.query(query, [guildID, memberID]);
        let data;
        if (result.rows.length > 0) {
            data = result.rows[0];
        } else {
            data = { guild_id: guildID, member_id: memberID, xp: 0, level: 2 };
        };
        
        const nextLevel = data.level + 1;
        const requiredXp = get_required_xp_for_level(nextLevel);
        const remainingXp = Math.max(0, requiredXp - data.xp);
        
        return {
            ...data,
            requiredXp: requiredXp,
            remainingXp: remainingXp,
        };
    } catch (err) {
        console.error(C + 'get_level hatası:', err.message);
        throw err;
    };
};

/**
 * Toplam XP değerine göre olması gereken seviyeyi hesaplar.
 */
export function calculate_level_from_xp(xp) {
    if (xp < 2) return 2;
    return Math.max(2, Math.floor(Math.log2(xp)));
};

/**
 * Kullanıcıya XP ekler, seviye atlayıp atlamadığını kontrol eder 
 * ve veritabanını günceller.
 */
export async function add_xp(guildID, memberID, amount = 2) {
    try {
        let current = await get_level(guildID, memberID);
        let newXp = current.xp + amount;
        let newLevel = calculate_level_from_xp(newXp);

        let leveledUp = newLevel > current.level;

        const query = `
            INSERT INTO discord.levels (guild_id, member_id, xp, level)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (guild_id, member_id) 
            DO UPDATE SET xp = EXCLUDED.xp, level = EXCLUDED.level
            RETURNING *;
        `;

        const result = await pool.query(query, [guildID, memberID, newXp, newLevel]);
        
        const nextLevel = result.rows[0].level + 1;
        const requiredXp = get_required_xp_for_level(nextLevel);
        const remainingXp = Math.max(0, requiredXp - result.rows[0].xp);

        return {
            data: {
                ...result.rows[0],
                requiredXp,
                remainingXp
            },
            leveledUp: leveledUp,
            oldLevel: current.level,
            newLevel: newLevel
        };
    } catch (err) {
        console.error(C + 'add_xp hatası:', err.message);
        throw err;
    }
}