export function parseGlobalArmourMods(text){
 if(typeof text!=="string")throw Error("Expected item text");
 const result={added:{physical:[0,0],fire:[0,0],cold:[0,0],lightning:[0,0],chaos:[0,0]},attackSpeed:0,attributes:{strength:0,dexterity:0,intelligence:0},resistances:{fire:0,cold:0,lightning:0,chaos:0},movementSpeed:0,lifeRegen:0,applied:[],unknown:[]};
 const header=text.match(/^Класс предмета:\s*(.+)$/m);
 if(!header||!["Перчатки","Нательные доспехи","Шлемы","Сапоги"].includes(header[1].trim()))throw Error("Поддерживаются только подтверждённые классы брони RU");
 const types={"физического урона":"physical","урона от огня":"fire","урона от холода":"cold","урона от молнии":"lightning","урона от хаоса":"chaos"},res={"огню":"fire","холоду":"cold","молнии":"lightning","хаосу":"chaos"},attr={"силе":"strength","ловкости":"dexterity","интеллекту":"intelligence"};
 let affixes=false;
 for(const raw of text.split(/\r?\n/)){
  const s=raw.trim();if(s.startsWith("{ ")){affixes=true;continue}if(!affixes||!s||/^[-–—]{3,}$/.test(s))continue;
  const line=s.replace(/(\d)\(\d+(?:[.,]\d+)?-\d+(?:[.,]\d+)?\)/g,"$1");let m;const num=x=>Number(x.replace(",","."));
  if((m=line.match(/^Добавляет от (\d+(?:[.,]\d+)?) до (\d+(?:[.,]\d+)?) (физического урона|урона от (?:огня|холода|молнии|хаоса)) к атакам$/))&&num(m[1])<=num(m[2])){const a=result.added[types[m[3]]];a[0]+=num(m[1]);a[1]+=num(m[2]);}
  else if((m=line.match(/^(\d+(?:[.,]\d+)?)% повышение скорости атаки$/)))result.attackSpeed+=num(m[1]);
  else if((m=line.match(/^\+(\d+)% к сопротивлению (огню|холоду|молнии|хаосу)$/)))result.resistances[res[m[2]]]+=num(m[1]);
  else if((m=line.match(/^\+(\d+) к (силе|ловкости|интеллекту)$/)))result.attributes[attr[m[2]]]+=num(m[1]);
  else if((m=line.match(/^(\d+)% повышение скорости передвижения$/)))result.movementSpeed+=num(m[1]);
  else if((m=line.match(/^Регенерация (\d+(?:[.,]\d+)?) здоровья в секунду$/)))result.lifeRegen+=num(m[1]);
  else {result.unknown.push(s);continue}
  result.applied.push(s);
 }
 return result;
}
