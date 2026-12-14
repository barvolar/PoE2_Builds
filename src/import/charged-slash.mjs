// Narrow parser of Russian client clipboard, no inference for other gems.
export function parseChargedSlash(text){
 if(typeof text!=="string"||!/^Заряженный разрез\s*$/m.test(text))throw Error("Ожидается описание Заряженного разреза");
 const modes={base:{},ready:{},projectiles:{}}, headings={"Базовый":"base","Подготовленное вращение":"ready","Снаряды":"projectiles"};
 let mode="base",level=null;
 for(const raw of text.split(/\r?\n/)){const s=raw.trim();if(Object.hasOwn(headings,s)){mode=headings[s];continue}let m;
 if((m=s.match(/^Уровень:\s*(\d+)$/)))level=Number(m[1]);
 if((m=s.match(/^Урон от атаки:\s*(\d+(?:[.,]\d+)?)%$/)))modes[mode].coefficient=Number(m[1].replace(",","."));
 if((m=s.match(/^На (\d+)% (больше|меньше) скорости атаки$/)))modes[mode].speedFactor=1+(m[2]==="больше"?1:-1)*Number(m[1])/100;
 if((m=s.match(/^(\d+)% физического урона становится уроном от молнии$/)))modes[mode].conversion=Number(m[1])/100;
 if(s==="Не может накладывать шок")modes[mode].cannotShock=true;
 if((m=s.match(/^Выпускает снарядов:\s*(\d+)$/)))modes[mode].projectiles=Number(m[1]);
 if((m=s.match(/^Наносит удар по цепи (\d+) раз/)))modes[mode].chains=Number(m[1]);
 }
 if(!Number.isInteger(level)||level<1||Object.values(modes).some(m=>!Number.isFinite(m.coefficient)))throw Error("Неполное описание режимов");
 return {level,modes};
}
