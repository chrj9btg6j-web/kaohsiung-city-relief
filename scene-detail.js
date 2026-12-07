'use strict';
(()=>{
const loads={};
const pull=async name=>{const r=await fetch(name);if(!r.ok)throw Error(name+': '+r.status);return r.json()};
function layers(){
 if(loads.layers)return loads.layers;
 loads.layers=Promise.all([
   pull('road-surfaces.json'),pull('road-markings.json'),pull('landmark-detail.json'),pull('street-detail.json').catch(e=>{console.warn(e);return {}}),pull('hydro-detail.json').catch(e=>{console.warn(e);return null}),pull('bridge-decks.json').catch(()=>[]),pull('transit.json').catch(()=>({})),pull('mapped-crosswalks.json').catch(()=>[])
 ]).then(([roads,markings,landmarks,streets,hydro,bridgeDecks,transit,packedCrossings])=>{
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
  const crossings=packedCrossings.map(([k,...coords])=>{
   const ring=[];for(let i=0;i<coords.length;i+=2)ring.push([coords[i]/100,coords[i+1]/100]);
   return ['white',k?'mapped_parallel':'mapped_zebra',ring];
  });
  const crossingGrid=new Map();
  for(const item of crossings){
   const [x,y]=item[2][0],cell=400,i=Math.floor(x/cell),j=Math.floor(y/cell),key=i+':'+j;
   if(!crossingGrid.has(key))crossingGrid.set(key,{key,x:i*cell+200,y:j*cell+200,rows:[]});
   crossingGrid.get(key).rows.push(item);
  }
  return {enabled:ground.length>0,ground,bridges,markings:[...markings,...(streets.marking||[])],landmarks,streets,chunks,hydro,bridgeDecks,transit,crossings,crossingGrid};
 }).catch(e=>{console.warn(e);return {enabled:false,ground:[],bridges:[],markings:[],landmarks:[]}});
 return loads.layers;
}
const heights={road:.045,sidewalk:.20,median:.29,marking:.057};
const surfaceTone=(category)=>/HW|HU|1W|1U|RE/.test(category)?'#51575a':'#606568';
const densify=(ring,max=12)=>{
 const out=[];for(let i=0;i<ring.length;i++){
  const [x,y]=ring[i],[u,v]=ring[(i+1)%ring.length],j=Math.ceil(Math.hypot(u-x,v-y)/max);
  for(let k=0;k<Math.max(1,j);k++)out.push([x+(u-x)*k/Math.max(1,j),y+(v-y)*k/Math.max(1,j)]);
 }return out;
};
const styles={
 sidewalk:['人行道','#d9c4a1','#d9cfc0',heights.sidewalk],
 median:['分隔島','#8fa483','#aeb19b',heights.median],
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
window.KHSceneDetail={layers,surfaceTone,styles,cubes,faces,triangles,heights,densify};
})();
