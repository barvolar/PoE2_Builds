// Experimental parser. Unknown lines are intentionally preserved.
export function parseWeapon(text) {
  if(typeof text!=="string") throw new TypeError("Ожидается текст предмета");
  const result={physical:null,aps:null,critChance:null,unparsed:[]};
  const number="(\\d+(?:[.,]\\d+)?)";
  const value=s=>Number(s.replace(",","."));
  const physical=new RegExp("^(?:Physical Damage|Физический урон)\\s*:\\s*"+number+"\\s*[-–—]\\s*"+number+"(?:\\s*\\(augmented\\)|\\s*\\(улучшено\\))?\\s*$","i");
  const aps=new RegExp("^(?:Attacks per Second|Атак в секунду|Количество атак в секунду)\\s*:\\s*"+number+"(?:\\s*\\(augmented\\)|\\s*\\(улучшено\\))?\\s*$","i");
  const crit=new RegExp("^(?:Critical (?:Hit )?Chance|Шанс критического удара)\\s*:\\s*"+number+"\\s*%(?:\\s*\\(augmented\\)|\\s*\\(улучшено\\))?\\s*$","i");
  for (const raw of text.split(/\r?\n/)) {
    const line=raw.trim(); if(!line||/^[-–—]+$/.test(line)) continue;
    let m;
    if((m=line.match(physical))) result.physical={min:value(m[1]),max:value(m[2])};
    else if((m=line.match(aps))) result.aps=value(m[1]);
    else if((m=line.match(crit))) result.critChance=value(m[1]);
    else result.unparsed.push(line);
  }
  return result;
}
