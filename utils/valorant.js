import { get_valorant_settings } from '../database/valorant.js';

export const VALORANT_RANKS = [
    // Alt Ranklar (12)
    { key: 'iron 1', option: 'demir_1', label: 'Demir 1', group: 'alt' },
    { key: 'iron 2', option: 'demir_2', label: 'Demir 2', group: 'alt' },
    { key: 'iron 3', option: 'demir_3', label: 'Demir 3', group: 'alt' },
    { key: 'bronze 1', option: 'bronz_1', label: 'Bronz 1', group: 'alt' },
    { key: 'bronze 2', option: 'bronz_2', label: 'Bronz 2', group: 'alt' },
    { key: 'bronze 3', option: 'bronz_3', label: 'Bronz 3', group: 'alt' },
    { key: 'silver 1', option: 'gumus_1', label: 'Gümüş 1', group: 'alt' },
    { key: 'silver 2', option: 'gumus_2', label: 'Gümüş 2', group: 'alt' },
    { key: 'silver 3', option: 'gumus_3', label: 'Gümüş 3', group: 'alt' },
    { key: 'gold 1', option: 'altin_1', label: 'Altın 1', group: 'alt' },
    { key: 'gold 2', option: 'altin_2', label: 'Altın 2', group: 'alt' },
    { key: 'gold 3', option: 'altin_3', label: 'Altın 3', group: 'alt' },

    // Üst Ranklar (13)
    { key: 'platinum 1', option: 'platin_1', label: 'Platin 1', group: 'ust' },
    { key: 'platinum 2', option: 'platin_2', label: 'Platin 2', group: 'ust' },
    { key: 'platinum 3', option: 'platin_3', label: 'Platin 3', group: 'ust' },
    { key: 'diamond 1', option: 'elmas_1', label: 'Elmas 1', group: 'ust' },
    { key: 'diamond 2', option: 'elmas_2', label: 'Elmas 2', group: 'ust' },
    { key: 'diamond 3', option: 'elmas_3', label: 'Elmas 3', group: 'ust' },
    { key: 'ascendant 1', option: 'yucelik_1', label: 'Yücelik 1', group: 'ust' },
    { key: 'ascendant 2', option: 'yucelik_2', label: 'Yücelik 2', group: 'ust' },
    { key: 'ascendant 3', option: 'yucelik_3', label: 'Yücelik 3', group: 'ust' },
    { key: 'immortal 1', option: 'olumsuzluk_1', label: 'Ölümsüzlük 1', group: 'ust' },
    { key: 'immortal 2', option: 'olumsuzluk_2', label: 'Ölümsüzlük 2', group: 'ust' },
    { key: 'immortal 3', option: 'olumsuzluk_3', label: 'Ölümsüzlük 3', group: 'ust' },
    { key: 'radiant', option: 'radyant', label: 'Radyant', group: 'ust' }
];

export async function getValorantMMR(playerName, playerTag, region = 'eu') {
    const apiKey = process.env.VALORANT_API_KEY;
    if (!apiKey) {
        throw new Error('VALORANT_API_KEY .env dosyasında tanımlı değil!');
    }

    const name = encodeURIComponent(playerName);
    const tag = encodeURIComponent(playerTag);

    const res = await fetch(`https://api.henrikdev.xyz/valorant/v1/mmr/${region}/${name}/${tag}`, {
        headers: {
            Authorization: apiKey,
        },
    });

    if (!res.ok) {
        throw new Error(`API Hatası: ${res.status} ${res.statusText}`);
    }

    return await res.json();
}

export function getRankColor(tierName = '') {
    const lower = tierName.toLowerCase();

    if (lower.includes('iron') || lower.includes('demir')) return '#4A4A4A';
    if (lower.includes('bronze') || lower.includes('bronz')) return '#A97142';
    if (lower.includes('silver') || lower.includes('gümüş')) return '#C0C0C0';
    if (lower.includes('gold') || lower.includes('altın')) return '#E5C100';
    if (lower.includes('platinum') || lower.includes('platin')) return '#38B6FF';
    if (lower.includes('diamond') || lower.includes('elmas')) return '#B48EFF';
    if (lower.includes('ascendant') || lower.includes('yücelik')) return '#1D9A5B';
    if (lower.includes('immortal') || lower.includes('ölümsüzlük')) return '#B81D38';
    if (lower.includes('radiant') || lower.includes('radyant')) return '#FFF3B0';

    return '#FF4655';
}

export async function syncValorantRole(guild, member, tierPatched = '') {
    if (!guild || !member) return null;

    const valSettings = await get_valorant_settings(guild.id);
    if (valSettings?.valorant_sistemi !== 1 || !valSettings.valorant_roller) {
        return null;
    }

    const rolesMap = valSettings.valorant_roller;
    const tierKey = tierPatched.toLowerCase().trim();
    const targetRoleId = rolesMap[tierKey] || null;

    const allConfiguredRoleIds = VALORANT_RANKS
        .map(r => rolesMap[r.key])
        .filter(Boolean);

    const rolesToRemove = allConfiguredRoleIds.filter(
        roleId => roleId !== targetRoleId && member.roles.cache.has(roleId)
    );

    if (rolesToRemove.length > 0) {
        await member.roles.remove(rolesToRemove);
    }

    if (targetRoleId && !member.roles.cache.has(targetRoleId)) {
        await member.roles.add(targetRoleId);
    }

    return targetRoleId ? `<@&${targetRoleId}>` : null;
}