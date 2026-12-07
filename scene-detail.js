'use strict';
(()=>{
const loads={};
const pull=async name=>{const r=await fetch(name);if(!r.ok)throw Error(name+': '+r.status);return r.json()};
function layers(){
 if(loads.layers)return loads.layers;
 loads.layers=Promise.all([
   pull('road-surfaces.json'),pull('road-markings.json'),pull('landmark-detail.json'),pull('street-detail.json').catch(e=>{console.warn(e);return {}})
 ]).then(([roads,markings,landmarks,streets])=>{
  const ground=[],bridges=[];
  for(const [category,structure,z,polys] of roads){
   const structureSet=[...new Set(String(structure??'').split(';').filter(Boolean))];
   if(structureSet.length&&structureSet.every(x=>x==='2'||x==='6'))continue;
   const elevated=structureSet.length&&structureSet.every(x=>x==='1'||x==='4');
   if(!polys?.length)continue;
   (elevated?bridges:ground).push({category,z,polys});
  }
  const chunks={lamp:new Map(),signal:new Map()};
  for(const k of Object.keys(chunks))for(const row of streets[k]||[]){
   const cell=400,i=Math.floor(row[0]/cell),j=Math.floor(row[1]/cell),key=i+':'+j;
   if(!chunks[k].has(key))chunks[k].set(key,{key,x:i*cell+cell/2,y:j*cell+cell/2,rows:[]});
   chunks[k].get(key).rows.push(row);
  }
  return {enabled:ground.length>0,ground,bridges,markings:[...markings,...(streets.marking||[])],landmarks,streets,chunks};
 }).catch(e=>{console.warn(e);return {enabled:false,ground:[],bridges:[],markings:[],landmarks:[]}});
 return loads.layers;
}
const surfaceTone=(category,colored)=>colored?(/HW|HU|1W|1U|RE/.test(category)?'#87949a':'#a0aaa9'):(/HW|HU|1W|1U|RE/.test(category)?'#bbb3a5':'#c9c3b6');
const styles={
 sidewalk:['人行道','#e9d5b4','#e5ded0',.38],
 median:['分隔島','#8fa483','#aeb19b',.49],
 lamp:['路燈','#687481','#6f675c',0],
 signal:['交通號誌','#383d42','#4b4740',0]
};
function cubes(x,y,b,head,kind){
 const boxes=[];
 const box=(x,y,w,d,lo,hi)=>boxes.push([[x-w/2,y-d/2,lo],[x+w/2,y-d/2,lo],[x+w/2,y+d/2,lo],[x-w/2,y+d/2,lo],[x-w/2,y-d/2,hi],[x+w/2,y-d/2,hi],[x+w/2,y+d/2,hi],[x-w/2,y+d/2,hi]]);
 if(kind==='lamp'){
  box(x,y,.16,.16,b,head);
  box(x,y,.38,.26,head-.15,head+.03);
 }else{
  box(x,y,.14,.14,b,head);
  box(x,y,.29,.24,head-.82,head+.05);
 }
 return boxes;
}
const faces=[[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7],[4,5,6,7],[3,2,1,0]];
const triangles=faces.flatMap(([a,b,c,d])=>[a,b,c,a,c,d]);
window.KHSceneDetail={layers,surfaceTone,styles,cubes,faces,triangles};
})();
