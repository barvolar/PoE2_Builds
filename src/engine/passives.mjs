// Only explicitly supported unconditional increased modifiers; everything else stays visible.
export function summarizePassives(nodes,weaponKind="unknown",mode="base"){
 if(!["unknown","one-hand","two-hand"].includes(weaponKind))throw Error("Неизвестный тип оружия");
 const result={global:0,types:{physical:0,fire:0,cold:0,lightning:0,chaos:0},attackSpeed:0,applied:[],notApplied:[]};
 const plain=s=>String(s).replace(/\[([^\]|]+)\|([^\]]+)\]/g,"$2").replace(/\[([^\]]+)\]/g,"$1").trim();
 const globalNames=new Set(["Damage","Attack Damage","Melee Damage","Damage with Swords","Attack Damage with Swords"]);
 for(const n of nodes)for(const text of n.stats||[]){
  const line=plain(text),m=line.match(/^(\d+(?:\.\d+)?)% increased (.+)$/i),entry={id:n.id,name:n.name,text:line};if(!m){result.notApplied.push(entry);continue}
  const amount=Number(m[1]),stat=m[2];
  if((globalNames.has(stat)&&!(mode==="projectiles"&&stat==="Melee Damage"))||(weaponKind==="one-hand"&&/^Damage with One[- ]Handed Weapons$/i.test(stat))||(weaponKind==="two-hand"&&/^Damage with Two[- ]Handed Weapons$/i.test(stat))){result.global+=amount;result.applied.push(entry)}
  else if(/^(Physical|Fire|Cold|Lightning|Chaos) Damage$/.test(stat)){result.types[stat.split(" ")[0].toLowerCase()]+=amount;result.applied.push(entry)}
  else if(["Elemental Damage","Elemental Damage with Attacks"].includes(stat)){for(const t of ["fire","cold","lightning"])result.types[t]+=amount;result.applied.push(entry)}
  else {if(stat==="Attack Speed")result.attackSpeed+=amount;result.notApplied.push(entry)}
 }
 return result;
}
