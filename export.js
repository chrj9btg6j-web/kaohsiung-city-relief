'use strict';
(()=>{
const paths={
  cube:'<path d="M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5m-9 5v10"/>',
  chart:'<path d="M4 3v17h17M8 15v2m4-7v7m4-11v11m4-7v7"/>',
 moon:'<path d="M20.4 14.3A8.7 8.7 0 0 1 9.7 3.6 8.7 8.7 0 1 0 20.4 14.3Z"/><path d="M16 4h4m-2-2v4"/>',
 transport:'<rect x="5" y="3" width="14" height="15" rx="3"/><path d="M5 10h14M8 21l2-3m6 3-2-3M9 14h.1m5.9 0h.1"/>',
 palette:'<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z"/>',
  stack:'<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  layers:'<path d="M3 5h18M3 12h18M3 19h18"/><circle cx="7" cy="5" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="19" r="2"/>',
  focus:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/><circle cx="12" cy="12" r="2"/>',
  plan:'<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M12 4v16M4 12h16"/>',
  download:'<path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/>',
  camera:'<rect x="3" y="6" width="18" height="14" rx="2"/><circle cx="12" cy="13" r="3"/><path d="M8 6l1-2h6l1 2"/>',
  model:'<path d="M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5m-9 5v10"/>'
};
for(const node of document.querySelectorAll('[data-icon]')){
 const k=node.dataset.icon;if(paths[k])node.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24">'+paths[k]+'</svg>');
}
function file(blob,name){const href=URL.createObjectURL(blob),a=document.createElement('a');a.href=href;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),60000)}
const basePalette={terrain:[.76,.75,.67],water:[.35,.57,.67],park:[.37,.58,.45],open:[.58,.66,.43],road:[.37,.40,.41],bridge:[.33,.36,.38],crosswalk:[.98,.98,.95],dagang:[.91,.86,.74],sidewalk:[.88,.80,.67],median:[.54,.63,.48],lamp:[.42,.46,.50],signal:[.22,.24,.25],marking:[.93,.89,.75],markingYellow:[.89,.68,.24],rail:[.58,.39,.53],elevated:[.66,.42,.31],build:[.81,.61,.43],facility:[.87,.51,.32]};
const baseLabel={terrain:'地形',water:'水體',park:'公園',open:'開放空間',road:'道路與步道',bridge:'道路橋梁',crosswalk:'斑馬線（依圖資）',dagang:'大港橋',sidewalk:'人行道',median:'分隔島',lamp:'路燈',signal:'交通號誌',marking:'白色標線',markingYellow:'黃色標線',rail:'平面輕軌與鐵道',elevated:'高架捷運與輕軌',build:'一般房屋',facility:'知名設施'};
const xml=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
function createDae(o){
 if(typeof window.earcut!=='function')throw Error('缺少多邊形匯出元件');
 const meshes={}, {flags,over,buildings,details,h,X,Y,arches,flat,themes}=o;
 const label={...baseLabel},palette={...basePalette}, alpha={},currentTint=new Map();
 const group=(k,title,tint,opacity)=>{palette[k]=tint.slice(1).match(/../g).map(c=>parseInt(c,16)/255);label[k]=title;alpha[k]=opacity;meshes[k]={p:[],t:[]};};
 const hh=(!flags.terrain||flat)?()=>0:h;
 const {heights:zStyle,densify}=window.KHSceneDetail;
 for(const k of Object.keys(label))if(flags[k]||(k==='markingYellow'&&flags.marking))meshes[k]={p:[],t:[]};
 const push=(target,vertices,ids)=>{
   if(!target||!ids.length)return;
   const start=target.p.length/3;
   for(const a of vertices)target.p.push(a[0],a[1],a[2]);
   for(const i of ids)target.t.push(start+i);
 };
 function polygon(k,rings,base,height,solid=false){
   if(!meshes[k]||!rings.length)return;
   const points=[],holes=[];
   for(let i=0;i<rings.length;i++){
    const r=rings[i].filter((e,i,a)=>!(i===a.length-1&&e[0]===a[0][0]&&e[1]===a[0][1]));
    if(r.length<3){if(!i)return;continue}
    if(i>0)holes.push(points.length);
    points.push(...r);
   }
   const F=[];for(const p of points)F.push(p[0],p[1]);
   const t=window.earcut(F,holes,2), roof=points.map(p=>[p[0],p[1],height(p)]), N=points.length;
   if(!solid){push(meshes[k],roof,t);return}
   const vs=points.map(p=>[p[0],p[1],base(p)]).concat(roof);const ids=[];
   for(let i=0;i<t.length;i+=3)ids.push(t[i+2],t[i+1],t[i],t[i]+N,t[i+1]+N,t[i+2]+N);
   for(let j=0,starts=[0,...holes,N];j<starts.length-1;j++)for(let i=starts[j];i<starts[j+1];i++){
    const l=i+1===starts[j+1]?starts[j]:i+1;ids.push(i,l,i+N,l,l+N,i+N);
   }
   push(meshes[k],vs,ids);
 }
 function ribbon(k,line,r){
  if(!meshes[k])return;
  const v=[], t=[];
  for(let i=0;i<line.length;i++){
    const a=line[Math.max(0,i-1)],b=line[Math.min(line.length-1,i+1)],p=line[i];
    const l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,nx=-(b[1]-a[1])/l*r,ny=(b[0]-a[0])/l*r;
    v.push([p[0]+nx,p[1]+ny,p[2]],[p[0]-nx,p[1]-ny,p[2]]);
    if(i){const q=i*2;t.push(q-2,q-1,q,q-1,q+1,q)}
  }
  push(meshes[k],v,t);
 }
 if(meshes.terrain){
  const vx=[],idx=[],cols=100,rows=140;
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
   let x=-X+2*X*i/cols,y=-Y+2*Y*j/rows; vx.push([x,y,flat?0:h(x,y)]);
   if(i<cols&&j<rows){const k=j*(cols+1)+i;idx.push(k,k+1,k+cols+1,k+1,k+cols+2,k+cols+1)}
  }
  push(meshes.terrain,vx,idx);
 }
 for(const k of ['park','open'])if(meshes[k])for(const rings of over[k]||[])polygon(k,rings,()=>0,q=>hh(q[0],q[1])+.25);
 if(meshes.water){
  const water=details?.hydro?.waters||(over.water||[]).map(p=>[.265,p]);
  for(const [z,r] of water)polygon('water',r,()=>0,()=>flat?.015:z);
 }
 if(meshes.terrain&&!flat&&details?.hydro){
  for(const family of [details.hydro.walls,details.hydro.caps])for(const q of family)push(meshes.terrain,q,[0,1,2,0,2,3]);
 }
 for(const k of ['road','bridge','rail'])if(meshes[k]){
  if(k==='bridge'&&details?.bridgeDecks?.length&&!flat){
   for(const [_,pts,f] of details.bridgeDecks)push(meshes[k],pts,f.flat());
   continue;
  }
  if(details?.enabled&&(k==='road'||k==='bridge')){
   for(const row of k==='road'?details.ground:details.bridges)for(const rings of row.polys){
    let zh=q=>hh(q[0],q[1])+zStyle.road;
    if(k==='bridge')zh=q=>(Number.isFinite(row.z)&&!flat)?row.z:hh(q[0],q[1])+4;
    polygon(k,rings.map(r=>densify(r)),()=>0,zh);
   }
   continue;
  }
  for(const [c,ln] of over[k]||[]){
   if(k==='rail'&&c===2)continue;
   ribbon(k,ln.map(([x,y])=>[x,y,hh(x,y)+(k==='bridge'?5:.2)]),k==='rail'?1.6:([1,2,4,6,8][c]||2));
  }

 }
 if(meshes.road)for(const row of over.path||[])ribbon('road',row[1].map(([x,y])=>[x,y,hh(x,y)+.22]),.65);
 if(meshes.elevated)for(const l of arches.rail)ribbon('elevated',l,2.9);
 if(meshes.marking)for(const [ink,kind,ring] of details?.markings||[])polygon(ink==='yellow'?'markingYellow':'marking',[ring],()=>0,q=>hh(q[0],q[1])+zStyle.marking);
 if(meshes.crosswalk)for(const [ink,kind,ring] of details?.crossings||[])polygon('crosswalk',[ring],()=>0,q=>hh(q[0],q[1])+zStyle.marking);
 for(const k of ['sidewalk','median'])if(meshes[k])for(const rings of details?.streets?.[k]||[]){
  const z=window.KHSceneDetail.styles[k][3];
  polygon(k,rings.map(r=>densify(r)),p=>hh(p[0],p[1])+zStyle.road,p=>hh(p[0],p[1])+z,true);
 }
 for(const k of ['lamp','signal'])if(meshes[k])for(const [x,y,ht] of details?.streets?.[k]||[]){
  const b=hh(x,y)+.3,end=b+(ht>0?ht:k==='lamp'?7:4.4);
  for(const box of window.KHSceneDetail.cubes(x,y,b,end,k))push(meshes[k],box,window.KHSceneDetail.triangles);
 }
 const explicitBridge=(details?.landmarks||[]).some(m=>(m.layer||'bridge')==='bridge');
 for(const g of details?.landmarks||[]){const k=(!g.layer||g.layer==='bridge')?'dagang':g.layer;if(meshes[k])push(meshes[k],g.positions,g.triangles.flat());}
 if(meshes.dagang&&arches.dagang&&!explicitBridge){
   polygon('dagang',[arches.dagang.ring],()=>arches.dagang.z-.65,()=>arches.dagang.z,true);
   const r=arches.dagang.ribs;for(const line of r)ribbon('dagang',line,.25);
 }
 if(themes?.planning){
  const d=themes.planning;
  for(let i=0;i<d.legend.length;i++)group('plan_'+i,'都市計畫 · '+d.legend[i][0],d.legend[i][1],.28);
  for(const {id,poly} of d.rows)polygon('plan_'+id,poly,p=>hh(p[0],p[1])+.49,p=>hh(p[0],p[1])+24.49,true);
 }
 if(themes?.current){
  const d=themes.current;
  for(let i=0;i<d.legend.length;i++){
   const [name,tint]=d.legend[i];
   if(d.rows.some(o=>o.id===i))group('use_'+i,'現況用地 · '+name,tint,1);
   if(flags.build||flags.facility){group('usebuilding_'+i,'現況建物 · '+name,tint,1);currentTint.set(tint,'usebuilding_'+i);}
  }
  for(const {id,poly} of d.rows)polygon('use_'+id,poly,()=>0,p=>hh(p[0],p[1])+.075);
 }
 for(const b of buildings){
  const group=b.fid===undefined?'build':'facility';
  const z=hh(b.x,b.y);
  if(flags[group]){
   const tint=themes?.current?.index?window.KHThemes.buildingTint(themes.current.index,b):null;
   polygon(currentTint.get(tint)||group,b.rings||[b.pts],()=>z+b.relBase,()=>z+b.relTop,true);
  }
 }
 const chunks=[], names=Object.keys(meshes).filter(k=>meshes[k].t.length);
 if(!names.length)throw Error('至少選一個含有資料的圖層');
 const date=new Date().toISOString();
 chunks.push('<?xml version="1.0" encoding="UTF-8"?>\n<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1"><asset><created>'+date+'</created><modified>'+date+'</modified><unit name="meter" meter="1"/><up_axis>Z_UP</up_axis></asset><library_effects>');
 for(const k of names)chunks.push('<effect id="e_'+k+'"><profile_COMMON><technique sid="common"><lambert><diffuse><color>'+palette[k].join(' ')+' 1</color></diffuse>'+(alpha[k]<1?'<transparent opaque="A_ONE"><color>1 1 1 1</color></transparent><transparency><float>'+alpha[k]+'</float></transparency>':'')+'</lambert></technique></profile_COMMON></effect>');
 chunks.push('</library_effects><library_materials>');
 for(const k of names)chunks.push('<material id="m_'+k+'"><instance_effect url="#e_'+k+'"/></material>');
 chunks.push('</library_materials><library_geometries>');
 for(const k of names){
  const {p,t}=meshes[k];
  chunks.push('<geometry id="g_'+k+'" name="'+xml(label[k])+'"><mesh><source id="p_'+k+'"><float_array id="f_'+k+'" count="'+p.length+'">'+p.map(x=>Math.round(x*1000)/1000).join(' ')+'</float_array><technique_common><accessor source="#f_'+k+'" count="'+p.length/3+'" stride="3"><param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source><vertices id="v_'+k+'"><input semantic="POSITION" source="#p_'+k+'"/></vertices><triangles material="slot" count="'+t.length/3+'"><input semantic="VERTEX" source="#v_'+k+'" offset="0"/><p>'+t.join(' ')+'</p></triangles></mesh></geometry>');
 }
 chunks.push('</library_geometries><library_visual_scenes><visual_scene id="Kaohsiung">');
 for(const k of names)chunks.push('<node id="n_'+k+'" name="'+xml(label[k])+'"><instance_geometry url="#g_'+k+'"><bind_material><technique_common><instance_material symbol="slot" target="#m_'+k+'"/></technique_common></bind_material></instance_geometry></node>');
 chunks.push('</visual_scene></library_visual_scenes><scene><instance_visual_scene url="#Kaohsiung"/></scene></COLLADA>');
 return new Blob(chunks,{type:'model/vnd.collada+xml'});
}
window.KHExport={file,createDae};
})();
