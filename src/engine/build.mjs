import {parseEquipment,transferableWeapon} from '../import/equipment.mjs';
import {parseGlobalArmourMods} from '../import/armour-mods.mjs';
import {summarizePassives} from './passives.mjs';
import {skillDamage} from './skill-damage.mjs';
import {attackTiming,summarizeTooltipRanges} from './tooltip-model.mjs';
import {restoreSelection} from '../tree/graph.mjs';
// These are item-derived totals, not a fully calculated character sheet.
export function summarizeEquipment(profile,damageTypes=['physical','fire','cold','lightning','chaos']){
 const added=Object.fromEntries(damageTypes.map(k=>[k,[0,0]])),defence={armour:0,evasion:0,energyShield:0},resistances={fire:0,cold:0,lightning:0,chaos:0},unknown=[];
 let speed=0;for(const slot of ['helmet','body','gloves','boots','belt','amulet','ring1','ring2','charm1','charm2','charm3']){
 const raw=profile.items[slot];if(!raw)continue;
 const it=parseEquipment(raw);for(const k of Object.keys(defence))defence[k]+=it.defence[k]??0;
 if(!['helmet','body','gloves','boots'].includes(slot)){unknown.push(slot+': глобальные свойства пока не рассчитываются');continue}
 try{const mods=parseGlobalArmourMods(raw);for(const k of Object.keys(added)){added[k][0]+=mods.added[k][0];added[k][1]+=mods.added[k][1]}for(const k of Object.keys(resistances))resistances[k]+=mods.resistances[k];speed+=mods.attackSpeed;unknown.push(...mods.unknown.map(x=>slot+': '+x))}catch(e){unknown.push(slot+': '+e.message)}
 }
 return {added,defence,resistances,unknown,speed};
}
export function evaluateBuild(profile,graph,catalog){
 const selected=restoreSelection(graph,profile.nodes,profile.budget);if(!selected)throw Error('Некорректное дерево: проверь связность и лимит');
 const skill=catalog.skills.find(s=>s.id===profile.skill);if(!skill)throw Error('Неизвестный навык');
 const text=profile.items[profile.weaponSlot];if(!text)throw Error('Добавь оружие в выбранный слот');
 const item=parseEquipment(text),weapon=transferableWeapon(item);if(!weapon||!item.aps||item.crit===null)throw Error('Оружие не распознано полностью');
 const two=/^(Двуручные мечи|Two Hand Swords|Two Handed Swords)$/i.test(item.itemClass||''),one=/^(Одноручные мечи|One Hand Swords|One Handed Swords)$/i.test(item.itemClass||'');
 if(!two&&!one)throw Error('Эти четыре модели поддерживают только мечи');
 if(['cyclone','worldcutter'].includes(skill.id)&&!two)throw Error('Для этой модели требуется двуручный меч; парные мечи ещё не моделируются');
 const set=profile.weaponSlot.slice(0,4);if(one&&profile.items[set+(profile.weaponSlot.endsWith('main')?'off':'main')])throw Error('Второй предмет в комплекте: расчёт пары оружия/щита пока не подтверждён');
 const mode=skill.id==='charged-slash'?profile.mode:'base',passives=summarizePassives([...selected].map(id=>graph.nodes.get(id)),two?'two-hand':'one-hand',mode);
 const {added,defence,resistances,unknown,speed}=summarizeEquipment(profile,Object.keys(weapon));
 const factor=skill.id==='charged-slash'?(mode==='base'?1.15:mode==='ready'?.6:1):skill.id==='cyclone'?3.3:null;
 const timing=profile.auto&&factor!==null?attackTiming(item.aps,speed+passives.attackSpeed+profile.extraSpeed,factor):null;
 if(profile.auto&&factor===null)throw Error('У этого навыка цикл вручную: отключи автоцикл и укажи длительность');
 const crit=profile.crit??item.crit,params={level:profile.level,weapon,added,globalIncreased:passives.global+profile.increased,typeIncreased:passives.types,globalMore:profile.more,critChance:crit,critMultiplier:2,hitChance:profile.hit,hits:profile.hits,cycleTime:timing?.attackTime??profile.cycle,stage:profile.wcStage,dual:false,mode,elementalArmament:profile.support};
 const d=skillDamage(skill,params),tip=summarizeTooltipRanges(d.ranges,crit,2),roundedAverage=Math.round((tip.average+1e-10)*100)/100;
 return {d,tip,roundedAverage,tooltipDPS:timing?Math.round(roundedAverage*timing.displayAPS*100)/100:null,timing,passives,defence,resistances,unknown,skill:skill.id,mode,weaponName:item.name,crit,cycle:params.cycleTime};
}
