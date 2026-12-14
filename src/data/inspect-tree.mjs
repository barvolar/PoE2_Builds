// Minimal structural gate, not a complete schema or graph validation.
export function inspectTree(raw){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw new Error("Expected tree object");
  for(const key of ["nodes","groups"]){if(!raw[key]||typeof raw[key]!=="object"||!Object.keys(raw[key]).length)throw new Error("Missing "+key)}
  if(!raw.constants||typeof raw.constants!=="object")throw new Error("Missing constants");
  const nodes=Object.entries(raw.nodes).filter(([id])=>id!=="root");
  if(!nodes.length)throw new Error("No passive nodes");
  if(!nodes.every(([,n])=>n&&typeof n==="object"))throw new Error("Invalid node");
  return {nodes:nodes.length,groups:Object.keys(raw.groups).length,classes:raw.classes?Object.keys(raw.classes).length:null};
}
