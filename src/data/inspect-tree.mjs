export function inspectTree(raw){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid tree");
 for(const key of ["nodes","groups"])if(!raw[key]||typeof raw[key]!=="object"||!Object.keys(raw[key]).length)throw Error("Missing "+key);
 if(!Array.isArray(raw.classes)||!raw.classes.length)throw Error("Missing classes");
 const entries=Object.entries(raw.nodes).filter(([id])=>id!=="root");
 if(!entries.length||!entries.every(([id,n])=>n&&Number.isFinite(n.x)&&Number.isFinite(n.y)&&Array.isArray(n.in)&&Array.isArray(n.out)))throw Error("Invalid node coordinates or edges");
 for(const [id,n] of Object.entries(raw.nodes))for(const to of [...(n.in||[]),...(n.out||[])])if(!Object.hasOwn(raw.nodes,String(to)))throw Error("Unknown edge: "+id+" → "+to);
 return {nodes:entries.length,groups:Object.keys(raw.groups).length,classes:raw.classes.length};
}
