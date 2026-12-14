// Verified individual base-item artwork links from PoE2DB, checked 2026-12-14.
// Game artwork belongs to Grinding Gear Games. No image binaries redistributed.
export const itemArtCatalog=[
  {
    "classes": [
      "Двуручные мечи",
      "Two Hand Swords"
    ],
    "names": [
      "Ржавый длинный меч",
      "Corroded Longsword"
    ],
    "url": "https://cdn.poe2db.tw/image/Art/2DItems/Weapons/TwoHandWeapons/TwoHandSwords/Basetypes/2HSword01.webp",
    "source": "https://poe2db.tw/ru/Corroded_Longsword"
  },
  {
    "classes": [
      "Одноручные мечи",
      "One Hand Swords"
    ],
    "names": [
      "Широкий меч",
      "Broadsword"
    ],
    "url": "https://cdn.poe2db.tw/image/Art/2DItems/Weapons/OneHandWeapons/OneHandSwords/Basetypes/1HSword02.webp",
    "source": "https://poe2db.tw/ru/Broadsword"
  },
  {
    "classes": [
      "Перчатки",
      "Gloves"
    ],
    "names": [
      "Верёвочные манжеты",
      "Rope Cuffs"
    ],
    "url": "https://cdn.poe2db.tw/image/Art/2DItems/Armours/Gloves/Basetypes/GlovesIntStr01.webp",
    "source": "https://poe2db.tw/ru/Rope_Cuffs"
  },
  {
    "classes": [
      "Нательные доспехи",
      "Body Armours"
    ],
    "names": [
      "Ржавая кираса",
      "Rusted Cuirass"
    ],
    "url": "https://cdn.poe2db.tw/image/Art/2DItems/Armours/BodyArmours/Basetypes/BodyStr01.webp",
    "source": "https://poe2db.tw/ru/Rusted_Cuirass"
  },
  {
    "classes": [
      "Шлемы",
      "Helmets"
    ],
    "names": [
      "Потрёпанный капюшон",
      "Shabby Hood"
    ],
    "url": "https://cdn.poe2db.tw/image/Art/2DItems/Armours/Helmets/Basetypes/HelmetDex01.webp",
    "source": "https://poe2db.tw/ru/Shabby_Hood"
  },
  {
    "classes": [
      "Сапоги",
      "Boots"
    ],
    "names": [
      "Грубые поножи",
      "Rough Greaves"
    ],
    "url": "https://cdn.poe2db.tw/image/Art/2DItems/Armours/Boots/Basetypes/BootsStr01.webp",
    "source": "https://poe2db.tw/ru/Rough_Greaves"
  },
  {
    "classes": [
      "Одноручные мечи",
      "One Hand Swords"
    ],
    "names": [
      "Короткий меч",
      "Shortsword"
    ],
    "url": "https://cdn.poe2db.tw/image/Art/2DItems/Weapons/OneHandWeapons/OneHandSwords/Basetypes/1HSword01.webp",
    "source": "https://poe2db.tw/ru/Shortsword"
  },
  {
    "classes": [
      "Двуручные мечи",
      "Two Hand Swords"
    ],
    "names": [
      "Меч-бастард",
      "Bastard Sword"
    ],
    "url": "https://cdn.poe2db.tw/image/Art/2DItems/Weapons/TwoHandWeapons/TwoHandSwords/Basetypes/2HSword02.webp",
    "source": "https://poe2db.tw/ru/Bastard_Sword"
  },
  {
    "classes": [
      "Одноручные мечи",
      "One Hand Swords"
    ],
    "names": [
      "Зелёный бивень",
      "Greentusk"
    ],
    "url": "https://cdn.poe2db.tw/image/Art/2DItems/Weapons/OneHandWeapons/OneHandSwords/Uniques/Greentusk.webp",
    "source": "https://poe2db.tw/ru/Greentusk",
    "unique": true
  }
];
const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replaceAll('ё','е').replace(/\s+/g,' ').trim();
const klass=s=>norm(s).replace(/\bhanded\b/g,'hand').replace(/\bbody armor(s)?\b/g,'body armours');
export function resolveItemArt(item){
 if(!item||!item.name)return null;
 const unique=/уникальн|unique/i.test(item.rarity||'');
 const cls=klass(item.itemClass),base=norm(item.base),name=norm(item.name),magic=/волшебн|магическ|magic/i.test(item.rarity||'');
 const candidates=itemArtCatalog.filter(r=>Boolean(r.unique)===unique&&r.classes.some(c=>klass(c)===cls));
 if(unique){const exact=candidates.filter(r=>r.names.some(n=>norm(n)===name));return exact.length===1?exact[0]:null;}
 const exact=candidates.filter(r=>r.names.some(n=>norm(n)===(base||name)));
 if(exact.length===1)return exact[0];
 if(!magic||base)return null;
 // Magic names carry affixes in the clipboard. Match whole words; reject ambiguity.
 const matches=candidates.filter(r=>r.names.some(n=>(' '+name+' ').includes(' '+norm(n)+' ')));
 return matches.length===1?matches[0]:null;
}
