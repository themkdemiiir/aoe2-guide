// Names for the attack and armor classes of the game. The English names are the ones of
// reference-data/aoe2techtree-armor-classes.tsv. Classes 3 and 4 are the base attack, not a bonus.
export const ARMOR_CLASSES: Record<string, { en: string; tr: string }> = {
  0: { en: "Wonders", tr: "Harikalar" },
  1: { en: "Infantry", tr: "Piyade" },
  2: { en: "Heavy Warships", tr: "Ağır savaş gemileri" },
  5: { en: "Elephants", tr: "Filler" },
  8: { en: "Mounted Units", tr: "Atlı birimler" },
  11: { en: "All Buildings", tr: "Tüm binalar" },
  13: { en: "Stone Defense & Harbors", tr: "Taş savunma binaları ve limanlar" },
  14: { en: "Predator Animals", tr: "Yırtıcı hayvanlar" },
  15: { en: "All Archers", tr: "Tüm okçular" },
  16: { en: "Ships", tr: "Gemiler" },
  17: { en: "High Pierce Armor Siege Units", tr: "Delici zırhı yüksek kuşatma birimleri" },
  18: { en: "Trees", tr: "Ağaçlar" },
  19: { en: "Unique Units", tr: "Özgün birimler" },
  20: { en: "Siege Units", tr: "Kuşatma birimleri" },
  21: { en: "Standard Buildings", tr: "Standart binalar" },
  22: { en: "Walls & Gates", tr: "Duvarlar ve kapılar" },
  23: { en: "Gunpowder Units", tr: "Barutlu birimler" },
  24: { en: "Aggressive Huntable Animals", tr: "Saldırgan av hayvanları" },
  25: { en: "Monastery Units", tr: "Manastır birimleri" },
  26: { en: "Castles & Kreposts", tr: "Kaleler ve Krepostlar" },
  27: { en: "Spearmen", tr: "Mızraklılar" },
  28: { en: "Mounted Archers", tr: "Atlı okçular" },
  29: { en: "Shock Infantry", tr: "Şok piyadesi" },
  30: { en: "Camels", tr: "Develer" },
  31: { en: "Unblockable Melee", tr: "Engellenemez yakın dövüş" },
  32: { en: "Condottieri", tr: "Condottieri" },
  34: { en: "Fishing Ships", tr: "Balıkçı gemileri" },
  35: { en: "Mamelukes", tr: "Memlükler" },
  36: { en: "Heroes & Kings", tr: "Kahramanlar ve krallar" },
  37: { en: "Heavy Siege", tr: "Ağır kuşatma" },
  38: { en: "Skirmishers", tr: "Akıncılar" },
  39: { en: "Cavalry Resistance", tr: "Süvari direnci" },
  40: { en: "Houses", tr: "Evler" },
  41: { en: "Fire Ships", tr: "Ateş gemileri" },
  60: { en: "Long-Range Warships", tr: "Uzun menzilli savaş gemileri" },
};

/** The bonus damage of a unit, biggest first. */
export function bonusDamage(attack: Record<string, number>, lang: "en" | "tr") {
  return Object.entries(attack)
    .filter(([id, amount]) => id !== "3" && id !== "4" && amount > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([id, amount]) => {
      const name = ARMOR_CLASSES[id];
      if (!name) throw new Error(`armor-classes: no name for class ${id}`);
      return { name: name[lang], amount };
    });
}
