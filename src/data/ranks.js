// Specification 6.1. `need` is the extra condition; rank never changes combat values.
const R = (name, wins, need, gold, reward = {}) => ({ name, wins, need, gold, ...reward });
export const RANKS = [
    R('جندي', 0, null, 0, { weapons: ['longsword'] }),
    R('جندي أول', 3, { key: 'trained', value: 1, text: 'أتمم جولة التدريب' }, 100, { weapons: ['sword'], shields: ['small'] }),
    R('عريف', 8, { key: 'perfect', value: 10, text: 'صدّات مثالية' }, 150, { weapons: ['falchion'] }),
    R('وكيل رقيب', 15, { key: 'riposteHits', value: 10, text: 'ضربات مرتدة أصابت' }, 200, { weapons: ['axe'] }),
    R('رقيب', 25, { key: 'onlineWins', value: 3, text: 'انتصارات أونلاين' }, 250, { weapons: ['spear'], shields: ['medium'] }),
    R('رقيب أول', 40, { key: 'counters', value: 15, text: 'هجمات مضادة ناجحة' }, 300, { weapons: ['mace'] }),
    R('رئيس رقباء', 60, { key: 'onlineWins', value: 10, text: 'انتصارات أونلاين' }, 350, { weapons: ['dagger'] }),
    R('ملازم', 85, { key: 'streak', value: 3, text: 'انتصارات متتالية' }, 400, { weapons: ['maul'], shields: ['large'] }),
    R('ملازم أول', 115, { key: 'onlineWins', value: 25, text: 'انتصارات أونلاين' }, 450, { weapons: ['greatsword'] }),
    R('نقيب', 150, { key: 'morphHits', value: 30, text: 'إصابات بعد تبديل الضربة' }, 500, { weapons: ['halberd'] }),
    R('رائد', 200, { key: 'onlineWins', value: 50, text: 'انتصارات أونلاين' }, 600, { piece: 'crest-major' }),
    R('مقدم', 260, { key: 'perfect', value: 100, text: 'صدّات مثالية' }, 700, { piece: 'helmet-colonel' }),
    R('عقيد', 330, { key: 'ffaWins', value: 5, text: 'انتصارات حر للجميع' }, 800, { piece: 'banner' }),
    R('عميد', 420, { key: 'onlineWins', value: 100, text: 'انتصارات أونلاين' }, 900, { piece: 'shield-brigadier' }),
    R('لواء', 550, { key: 'accuracy', value: 45, text: '% دقة آخر 20 مباراة محتسبة' }, 1500, { skin: 'general' })
];
// ranks are numbered from 1
// Weapons and shields are open from the start. Rank rewards are cosmetic.
export const ALL_WEAPONS = ['longsword', 'sword', 'falchion', 'axe', 'spear', 'mace', 'dagger', 'maul', 'greatsword', 'halberd'];
export const unlockedWeapons = () => ALL_WEAPONS.slice();
export const unlockedShields = () => ['none', 'small', 'medium', 'large'];
export const rankNeeding = (kind, id) => RANKS.findIndex(r => r[kind]?.includes(id)) + 1;
export const RANK_SKINS = {
    2: 'sword-skin',
    3: 'falchion-skin',
    4: 'axe-skin',
    5: 'spear-skin',
    6: 'mace-skin',
    7: 'dagger-skin',
    8: 'maul-skin',
    9: 'greatsword-skin',
    10: 'halberd-skin'
};
