'use strict';
(()=>{
const loads={};
const pull=async name=>{const r=await fetch(name);if(!r.ok)throw Error(name+': '+r.status);return r.json()};
function layers(){
 if(loads.layers)return loads.layers;
 loads.layers=Promise.all([
   pull('road-surfaces.json'),pull('road-markings.json'),pull('landmark-detail.json')
 ]).then(([roads,markings,landmarks])=>{
  const ground=[],bridges=[];
  for(const [category,structure,z,polys] of roads){
   const structureSet=[...new Set(String(structure??'').split(';').filter(Boolean))];
   if(structureSet.length&&structureSet.every(x=>x==='2'||x==='6'))continue;
   const elevated=structureSet.length&&structureSet.every(x=>x==='1'||x==='4');
   if(!polys?.length)continue;
   (elevated?bridges:ground).push({category,z,polys});
  }
  return {enabled:ground.length>0,ground,bridges,markings,landmarks};
 }).catch(e=>{console.warn(e);return {enabled:false,ground:[],bridges:[],markings:[],landmarks:[]}});
 return loads.layers;
}
const surfaceTone=(category,colored)=>colored?(/HW|HU|1W|1U|RE/.test(category)?'#87949a':'#a0aaa9'):(/HW|HU|1W|1U|RE/.test(category)?'#bbb3a5':'#c9c3b6');
window.KHSceneDetail={layers,surfaceTone};
})();
