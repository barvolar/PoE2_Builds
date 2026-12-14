export function parseEquipment(text){
 if(typeof text!=="string"||text.length>50000)throw Error("Некорректный текст предмета");
 const lines=text.replace(/\r/g,"").split("\n").map(x=>x.trim());
 const result={itemClass:null,rarity:null,name:null,base:null,itemLevel:null,damage:{physical:null,fire:null,cold:null,lightning:null,chaos:null},untypedElemental:null,aps:null,crit:null,defence:{armour:null,evasion:null,energyShield:null},unparsed:[],warnings:[]};
 const number="(\\d+(?:[.,]\\d+)?)", suffix="(?:\\s*\\((?:augmented|улучшено|модифицировано)\\))?";
 const val=x=>Number(x.replace(",","."));
 const rangeRx=new RegExp("^"+number+"\\s*[-–—−]\\s*"+number+suffix+"$","i");
 const scalarRx=new RegExp("^"+number+suffix+"$","i");
 const percentRx=new RegExp("^"+number+"\\s*%"+suffix+"$","i");
 const field=/^([^:]+):\s*(.*)$/;
 const names={
 "physical damage":["damage","physical"],"физический урон":["damage","physical"],
 "fire damage":["damage","fire"],"урон от огня":["damage","fire"],
 "cold damage":["damage","cold"],"урон от холода":["damage","cold"],
 "lightning damage":["damage","lightning"],"урон от молнии":["damage","lightning"],
 "chaos damage":["damage","chaos"],"урон от хаоса":["damage","chaos"],
 "armour":["defence","armour"],"armor":["defence","armour"],"броня":["defence","armour"],
 "evasion rating":["defence","evasion"],"evasion":["defence","evasion"],"уклонение":["defence","evasion"],"рейтинг уклонения":["defence","evasion"],
 "energy shield":["defence","energyShield"],"энергетический щит":["defence","energyShield"]};
 let header=false,headerCount=0,section=0,seen=new Set();
 const readRange=s=>{const m=s.match(rangeRx);if(!m||val(m[2])<val(m[1]))return null;return [val(m[1]),val(m[2])]};
 function put(path,value,line){if(value===null||seen.has(path.join("."))){result.warnings.push("Неоднозначная или неверная строка: "+line);result.unparsed.push(line);return}seen.add(path.join("."));if(path.length===2)result[path[0]][path[1]]=value;else result[path[0]]=value}
 for(const line of lines){
  if(!line)continue;
  if(/^[-–—−]{3,}$/.test(line)){section++;header=false;continue}
  const f=line.match(field);
  if(f){
   const key=f[1].toLowerCase(),v=f[2];
   if(["item class","класс предмета","класс предметов"].includes(key)&&section===0){result.itemClass=v;continue}
   if(["rarity","редкость"].includes(key)&&section===0){result.rarity=v;header=true;continue}
   if(["item level","уровень предмета"].includes(key)){const m=v.match(scalarRx);put(["itemLevel"],m?val(m[1]):null,line);continue}
   if(section<=1&&names[key]){const path=names[key],m=v.match(scalarRx);put(path,path[0]==="damage"?readRange(v):m?val(m[1]):null,line);continue}
   if(section<=1&&["attacks per second","атак в секунду","количество атак в секунду"].includes(key)){const m=v.match(scalarRx);put(["aps"],m?val(m[1]):null,line);continue}
   if(section<=1&&["critical hit chance","critical chance","шанс критического удара","шанс критического попадания","шанс крит. попадания"].includes(key)){const m=v.match(percentRx);put(["crit"],m?val(m[1]):null,line);continue}
   if(section<=1&&["elemental damage","стихийный урон","урон от стихий"].includes(key)){
    const ranges=v.split(/,\s+(?=\d)/).map(readRange);
    put(["untypedElemental"],ranges.every(Boolean)?ranges:null,line);continue
   }
  }
  if(header&&section===0&&!f&&headerCount<2){if(headerCount++===0)result.name=line;else result.base=line;continue}
  result.unparsed.push(line);
 }
 if(result.untypedElemental!==null)result.warnings.push("Стихийные диапазоны без названий типов не переносятся в расчёт умения.");
 if(result.untypedElemental!==null&&["fire","cold","lightning"].some(t=>result.damage[t]!==null))result.warnings.push("Одновременно есть типизированный и суммарный стихийный урон; возможен двойной учёт.");
 if(result.aps!==null&&result.aps<=0)result.warnings.push("Скорость атаки должна быть положительной.");
 return result;
}

export function weaponSummary(item){
 if(!item||!Number.isFinite(item.aps)||item.aps<=0)return null;
 const avg=a=>a?(a[0]+a[1])/2:0;
 const physical=item.damage.physical?avg(item.damage.physical)*item.aps:null;
 const mixed=item.untypedElemental!==null&&["fire","cold","lightning"].some(t=>item.damage[t]!==null);
 const known=Object.values(item.damage).some(a=>a!==null)||item.untypedElemental!==null;
 const total=!known||mixed||item.warnings.some(w=>w.startsWith("Неоднозначная"))?null:(Object.values(item.damage).reduce((s,a)=>s+avg(a),0)+(item.untypedElemental||[]).reduce((s,a)=>s+avg(a),0))*item.aps;
 return {physical,total,ambiguous:mixed};
}

export function transferableWeapon(item){
 if(!item||item.untypedElemental!==null||item.warnings.length||!Object.values(item.damage).some(a=>a!==null))return null;
 return Object.fromEntries(Object.entries(item.damage).map(([k,v])=>[k,v||[0,0]]));
}
