import {parseEquipment} from '../import/equipment.mjs';
import {slots} from './profiles.mjs';

const slotLabels={
 helmet:'Шлем',body:'Нательный доспех',gloves:'Перчатки',boots:'Сапоги',belt:'Пояс',amulet:'Амулет',
 ring1:'Кольцо 1',ring2:'Кольцо 2',charm1:'Оберег 1',charm2:'Оберег 2',charm3:'Оберег 3',
 flaskLife:'Флакон жизни',flaskMana:'Флакон маны',
};
const slotFamily=slot=>/^set[123]main$/.test(slot)?'main':/^set[123]off$/.test(slot)?'off':/^ring[12]$/.test(slot)?'ring':/^charm[123]$/.test(slot)?'charm':slot;
const slotLabel=slot=>slotLabels[slot]??'Комплект '+slot[3]+' · '+(slot.endsWith('main')?'основная рука':'вторая рука');
const norm=value=>value.trim().normalize('NFC').replace(/[\s\u00a0]+/g,' ').toLowerCase();
const byClass=new Map();
function rule(kind,families,aliases,extra={}){
 const value=Object.freeze({kind,families:Object.freeze(families),...extra});
 for(const name of aliases)byClass.set(norm(name),value);
}

// 1.0 names: official filter update (pathofexile2.com/en/community/post/1420),
// Russian item-class labels and the genuine Russian clipboard fixtures in this project.
// Matching is exact after normalization; a guessed class cannot make an item wearable.
rule('helmet',['helmet'],['Helmets','Шлемы']);
rule('body',['body'],['Body Armours','Body Armors','Нательные доспехи']);
rule('gloves',['gloves'],['Gloves','Перчатки']);
rule('boots',['boots'],['Boots','Сапоги']);
rule('belt',['belt'],['Belts','Пояса']);
rule('amulet',['amulet'],['Amulets','Амулеты']);
rule('ring',['ring'],['Rings','Кольца']);
rule('charm',['charm'],['Charms','Обереги']);
rule('lifeFlask',['flaskLife'],['Life Flasks','Флаконы жизни']);
rule('manaFlask',['flaskMana'],['Mana Flasks','Флаконы маны']);

rule('sword',['main','off'],['One Hand Swords','Одноручные мечи'],{oneHand:true,dualWield:true});
rule('axe',['main','off'],['One Hand Axes','Одноручные топоры'],{oneHand:true,dualWield:true});
rule('mace',['main','off'],['One Hand Maces','Одноручные булавы'],{oneHand:true,dualWield:true});
rule('dagger',['main','off'],['Daggers','Кинжалы'],{oneHand:true,dualWield:true});
rule('claw',['main','off'],['Claws','Когти'],{oneHand:true,dualWield:true});
rule('flail',['main','off'],['Flails','Кистени'],{oneHand:true,dualWield:true});
rule('spear',['main'],['Spears','Копья'],{oneHand:true});
rule('wand',['main','off'],['Wands','Жезлы'],{oneHand:true});
rule('sceptre',['main','off'],['Sceptres','Скипетры'],{oneHand:true});
rule('greatSword',['main','off'],['Two Hand Swords','Двуручные мечи'],{giantWeapon:true});
rule('greatAxe',['main','off'],['Two Hand Axes','Двуручные топоры'],{giantWeapon:true});
rule('greatMace',['main','off'],['Two Hand Maces','Двуручные булавы'],{giantWeapon:true});
rule('bow',['main'],['Bows','Луки']);
rule('crossbow',['main'],['Crossbows','Самострелы']);
rule('staff',['main'],['Staves','Посохи']);
rule('quarterstaff',['main'],['Quarterstaves','Боевые посохи']);
rule('talisman',['main'],['Talismans','Талисманы']);
rule('trap',['main'],['Traps','Ловушки']);
rule('fishingRod',['main'],['Fishing Rods','Удочки']);

rule('shield',['off'],['Shields','Tower Shields','Crest Shields','Targes','Bucklers','Щиты','Ростовые щиты','Гербовые щиты','Тарджеты','Баклеры']);
rule('focus',['off'],['Foci','Focuses','Фокусы']);
rule('quiver',['off'],['Quivers','Колчаны']);

const classLine=/^(?:Item Class|Класс предмета|Класс предметов):/i;
const separator=/^[-–—−]{3,}$/;
const fail=reason=>({ok:false,reason});
const known=raw=>{
 try{
  const header=typeof raw==='string'?raw.split(/\r?\n/).map(x=>x.trim()):[];
  const stop=header.findIndex(x=>separator.test(x));
  const classRows=header.slice(0,stop<0?undefined:stop).filter(x=>classLine.test(x));
  if(classRows.length>1)return fail('В описании указано несколько классов предмета');
  const item=parseEquipment(raw),itemClass=item.itemClass?.trim();
  if(!itemClass)return fail('Укажи строку «Класс предмета» или вставь полный текст из игры');
  const rule=byClass.get(norm(itemClass));
  return rule?{ok:true,itemClass,rule,rarity:item.rarity}:fail('Класс предмета не поддерживается: '+itemClass);
 }catch(e){return fail(e.message)}
};

export function checkItemSlot(slot,raw){
 if(!slots.includes(slot))return fail('Неизвестный слот экипировки');
 const item=known(raw);
 if(!item.ok)return item;
 if(!item.rule.families.includes(slotFamily(slot)))return fail(slotLabel(slot)+': нельзя надеть предмет класса «'+item.itemClass+'»');
 return item;
}

// Independently check the two hands of the SAME set. Rules follow PoB2 0.25.0
// src/Classes/ItemsTab.lua IsItemValidForSlot / src/Data/Bases/*.lua. Exceptions
// only apply when explicitly confirmed by a caller that can model the relevant passive.
export function checkEquippedItem(slot,raw,items={},flags={}){
 const item=checkItemSlot(slot,raw);
 if(!item.ok||!/^set[123](?:main|off)$/.test(slot))return item;
 const inMain=slot.endsWith('main'),partner=slot.slice(0,4)+(inMain?'off':'main'),partnerText=items[partner];
 const other=partnerText?checkItemSlot(partner,partnerText):null;
 if(other&&!other.ok)return fail('Сначала исправь предмет в соседнем слоте: '+other.reason);
 const main=inMain?item:other,off=inMain?other:item;
 if(!off)return item;
 const a=main?.rule,b=off.rule;
 let allowed;
 if(a?.kind==='bow')allowed=b.kind==='quiver'||(flags.arcaneArchery===true&&b.kind==='wand');
 else if(a?.kind==='talisman')allowed=flags.lordOfTheWilds===true&&b.kind==='sceptre'&&!/unique|уникальн|relic|реликт/i.test(off.rarity??'');
 else if((a?.kind==='staff'||a?.kind==='quarterstaff')&&flags.instrumentsOfPower===true)allowed=b.kind==='focus';
 else if(!a||a.oneHand||(a.giantWeapon&&flags.giantsBlood===true)){
  allowed=['shield','focus','sceptre'].includes(b.kind)||(b.dualWield&&!['wand','sceptre'].includes(a?.kind))||(b.giantWeapon&&flags.giantsBlood===true);
 }else allowed=false;
 if(allowed)return item;
 return fail(b.kind==='quiver'?'Колчан можно надеть только вместе с луком в этом комплекте':
  'Предметы несовместимы в одном комплекте оружия'+(a?.giantWeapon||b.giantWeapon?' без «Крови великана»':'')+
  '. Проверь вторую руку; особые пассивки учитываются только при подтверждённом эффекте.');
}

// Pure migration helper: do not discard raw input. The consumer may display or
// serialize rejected entries separately; individual-slot checks avoid moving
// legacy builds which rely on a paired-weapon passive that is not modeled yet.
export function partitionItemsBySlot(items){
 const equipped={},rejected=[];
 for(const [slot,text] of Object.entries(items)){
  const result=checkItemSlot(slot,text);
  if(result.ok)equipped[slot]=text;
  else rejected.push({slot,text,reason:result.reason});
 }
 return {equipped,rejected};
}
