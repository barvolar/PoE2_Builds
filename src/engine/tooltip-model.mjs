export function attackTiming(weaponAPS,increased,more=1){
 if(!Number.isFinite(weaponAPS)||weaponAPS<=0||!Number.isFinite(increased)||increased<=-100||!Number.isFinite(more)||more<=0)throw Error("Некорректная скорость атаки");
 const aps=weaponAPS*(1+increased/100)*more;return {aps,attackTime:1/aps,displayAPS:Math.round(aps*100)/100};
}

export function summarizeTooltipRanges(ranges,critChance,critMultiplier){
 const round={};for(const [type,range] of Object.entries(ranges)){if(!Array.isArray(range)||range.length!==2||!range.every(Number.isFinite)||range[0]<0||range[1]<range[0])throw Error("Некорректный диапазон");round[type]=range.map(Math.round)}
 const total=Object.values(round).reduce((a,r)=>[a[0]+r[0],a[1]+r[1]],[0,0]);if(!Number.isFinite(critChance)||critChance<0||critChance>100||!Number.isFinite(critMultiplier)||critMultiplier<1)throw Error("Некорректный крит");
 return {ranges:round,total,average:(total[0]+total[1])/2*(1+critChance/100*(critMultiplier-1))};
}
