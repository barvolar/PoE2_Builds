// Reads top-level scalar fields from the pinned PoB generators, not executable Lua.
// Each manifest file is format-checked; unsupported fields are never inferred from names.
const key = String.raw`"([^"\r\n]+)"`;
const metadataId = /^Metadata\//i;
const finiteField = (body, indent, name) => {
  const match=body.match(new RegExp('^'+indent+name+' = (\\d+),$', 'm'));
  return match?Number(match[1]):null;
};
const stringField = (body, indent, name) => {
  const match=body.match(new RegExp('^'+indent+name+' = ("(?:[^"\\\\]|\\\\.)*"),$', 'm'));
  if(!match)return null;
  try{return JSON.parse(match[1]);}catch{throw new Error('Unsupported string escape: '+name);}
};
function parseRows(text,{start,end,indent,build,expectedCount}) {
  const output=[];
  for(const entry of text.matchAll(new RegExp(start+'\\r?\\n([\\s\\S]*?)^'+end,'gm'))) {
    const [,id,originalBody]=entry;
    const body=originalBody.replaceAll('\r\n','\n');
    const name=stringField(body,indent,'name');
    if(!name||!metadataId.test(id))throw new Error('Invalid PoB index record: '+id);
    output.push(build({id,name,body,indent}));
  }
  if(!output.length||output.length!==expectedCount)throw new Error('Incomplete or unsupported PoB index input: '+output.length+'/'+expectedCount);
  return output;
}
export function parsePobBases(text) {
  return parseRows(text,{start:'^itemBases\\['+key+'\\] = \\{',end:'\\}\\r?$',indent:'\t',
    expectedCount:[...text.matchAll(/^itemBases\[/gm)].length,
    build:({id,name,body,indent})=>{
      const type=stringField(body,indent,'type');
      if(!type)throw new Error('Missing base type: '+id);
      return {id,name:{en:name},type,socketLimit:finiteField(body,indent,'socketLimit')};
    }
  });
}
export function parsePobGems(text) {
  return parseRows(text,{start:'^\t\\['+key+'\\] = \\{',end:'\t\\},\\r?$',indent:'\t\t',
    expectedCount:[...text.matchAll(/^\t\["/gm)].length,
    build:({id,name,body,indent})=>{
      const type=stringField(body,indent,'gemType');
      const gameId=stringField(body,indent,'gameId');
      const grantedEffectId=stringField(body,indent,'grantedEffectId');
      if(!type||!gameId||!grantedEffectId)throw new Error('Missing gem identifier or type: '+id);
      return {id:gameId,pobKey:id,grantedEffectId,name:{en:name},type,support:type==='Support',
        tier:finiteField(body,indent,'Tier'),naturalMaxLevel:finiteField(body,indent,'naturalMaxLevel')};
    }
  });
}
export function assertDistinctIds(records) {
  const ids=new Set();
  for(const {id} of records) {
    if(ids.has(id))throw new Error('Duplicate stable ID: '+id);
    ids.add(id);
  }
  return records;
}
