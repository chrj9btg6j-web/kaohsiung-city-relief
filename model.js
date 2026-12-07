'use strict';
const loading=document.getElementById('loading'), C=window.Cesium;
const status=(s)=>{loading.textContent=s;loading.hidden=!s};
const access=async(url,kind)=>{const r=await fetch(url);if(!r.ok)throw new Error(`${url}: ${r.status}`);return kind==='buffer'?r.arrayBuffer():r.json()};
(async()=>{
 if(!C||!document.createElement("canvas").getContext("webgl2")) { await window.KHCanvas(); return; }
 if(!C)throw new Error('3D 引擎未載入');
 const [meta,elevation,overlay]=await Promise.all([access('./scene.json'),access('./elevation.bin','buffer'),access('./layers.json')]); const a=new Int16Array(elevation);
 const [w,s,e,n]=meta.bbox, W=meta.width,H=meta.height;
 if(a.length!==W*H)throw new Error('地形資料尺寸不符');
 const rect=C.Rectangle.fromDegrees(w,s,e,n);
 const color=C.Color.fromCssColorString;
 function height(lon,lat){
  let x=(lon-w)/(e-w)*(W-1), y=(n-lat)/(n-s)*(H-1);
  if(x<0||y<0||x>W-1||y>H-1)return 0;
  const i=Math.min(W-2,Math.floor(x)),j=Math.min(H-2,Math.floor(y)), u=x-i,v=y-j;
  const v0=(1-u)*a[j*W+i]+u*a[j*W+i+1],v1=(1-u)*a[(j+1)*W+i]+u*a[(j+1)*W+i+1];
  return ((1-v)*v0+v*v1)/10;
 }
 const scheme=new C.GeographicTilingScheme();
 const terrain=new C.CustomHeightmapTerrainProvider({tilingScheme:scheme,width:65,height:65,callback(x,y,l){
  const r=scheme.tileXYToRectangle(x,y,l), arr=new Float32Array(65*65);
  if(r.east<rect.west||r.west>rect.east||r.north<rect.south||r.south>rect.north)return arr;
  for(let i=0;i<65;i++)for(let j=0;j<65;j++)arr[i*65+j]=height(C.Math.toDegrees(C.Math.lerp(r.west,r.east,j/64)), C.Math.toDegrees(C.Math.lerp(r.north,r.south,i/64)));
  return arr;
 }});
 const viewer=new C.Viewer('map',{baseLayer:false,terrainProvider:terrain,geocoder:false,homeButton:false,sceneModePicker:false,baseLayerPicker:false,navigationHelpButton:false,animation:false,timeline:false,fullscreenButton:false,infoBox:false,selectionIndicator:false,requestRenderMode:true,maximumRenderTimeChange:Infinity,scene3DOnly:true,useBrowserRecommendedResolution:false,msaaSamples:2});
 const scene=viewer.scene; scene.backgroundColor=color('#171e24');scene.globe.baseColor=color('#e6ded1');scene.globe.cartographicLimitRectangle=rect;
 window.KHUI?.hook(on=>{scene.globe.show=on;scene.requestRender();});
 scene.globe.enableLighting=false;scene.globe.maximumScreenSpaceError=2.5;
 if(scene.skyAtmosphere)scene.skyAtmosphere.show=false;if(scene.skyBox)scene.skyBox.show=false;if(scene.sun)scene.sun.show=false;if(scene.moon)scene.moon.show=false;scene.fog.enabled=false;
 scene.globe.depthTestAgainstTerrain=true;
 if(scene.postProcessStages?.fxaa)scene.postProcessStages.fxaa.enabled=true;
 const camera=viewer.camera, ctrl=scene.screenSpaceCameraController;ctrl.minimumZoomDistance=85;ctrl.maximumZoomDistance=29000;
 viewer.useBrowserRecommendedResolution=false;
 const touch=matchMedia('(pointer:coarse)').matches;
 let inMotion=false,qualityTimer;
 function setQuality(moving){
  if(viewer.isDestroyed())return;
  const pixelRatio=Math.max(1,devicePixelRatio||1),el=scene.canvas;
  const budget=moving?1250000:2750000;
  const wanted=moving?(touch?1.35:1.45):(touch?2.45:2.05);
  const effective=Math.max(1,Math.min(pixelRatio,wanted,Math.sqrt(budget/Math.max(1,el.clientWidth*el.clientHeight))));
  const scale=effective/pixelRatio;
  if(Math.abs(viewer.resolutionScale-scale)>.02)viewer.resolutionScale=scale;
  const ts=window.KH_VIEW?.tileset;if(ts){
   const near=camera.positionCartographic.height<1700;
   ts.maximumScreenSpaceError=moving?(near?16:22):(near?9:14);
   ts.dynamicScreenSpaceError=!near;
  }
  scene.requestRender();
 }
 const pointers=new Set();
 const settle=()=>{clearTimeout(qualityTimer);qualityTimer=setTimeout(()=>{if(!pointers.size){inMotion=false;setQuality(false);}},220);};
 const moving=()=>{clearTimeout(qualityTimer);if(!inMotion){inMotion=true;setQuality(true);}};
 scene.canvas.addEventListener('pointerdown',e=>{pointers.add(e.pointerId);moving();},{passive:true});
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(ev,e=>{if(pointers.delete(e.pointerId))settle();},{passive:true});
 scene.canvas.addEventListener('wheel',()=>{moving();settle();},{passive:true});
 camera.moveEnd.addEventListener(()=>{if(inMotion&&!pointers.size)settle();});
 window.addEventListener('resize',()=>setQuality(inMotion),{passive:true});
 setQuality(false);
 const target=C.Cartesian3.fromDegrees((w+e)/2,(s+n)/2,0);
 function frame(vertical=false){
  const cameraRange=innerWidth<innerHeight?21500:15500;
  camera.lookAt(target,new C.HeadingPitchRange(C.Math.toRadians(vertical?0:18),C.Math.toRadians(vertical?-89.9:-53),cameraRange));
  camera.lookAtTransform(C.Matrix4.IDENTITY); scene.requestRender();
  document.getElementById('top').setAttribute('aria-pressed',String(vertical));
 }
 document.getElementById('home').onclick=()=>frame(false);document.getElementById('top').onclick=()=>frame(true);
 document.getElementById('plus').onclick=()=>{camera.zoomIn(Math.max(45,camera.positionCartographic.height*.21));scene.requestRender()};
 document.getElementById('minus').onclick=()=>{camera.zoomOut(Math.max(45,camera.positionCartographic.height*.25));scene.requestRender()};
 frame(false);
 window.KH_VIEW={viewer,phase:'terrain',rail:meta.rail.length};
 let supplement=null;const detailMeshes=[];
 let paintMode=window.KH_PENDING_MODE==='color'?'color':'clean', currentImage=null, paintToken=0;const images=new Map();
 const paintStyle={
   clean:new C.Cesium3DTileStyle({color:"color('#f2ede3')"}),
   color:new C.Cesium3DTileStyle({color:"color('#dc9b66')"})
 };
 function imageryFor(mode){if(!images.has(mode))images.set(mode,C.SingleTileImageryProvider.fromUrl('./'+mode+'-detail.webp',{rectangle:rect}));return images.get(mode)}
 async function applyPaint(mode){
  paintMode=mode;const my=++paintToken;
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  const t=window.KH_VIEW.tileset;if(t)t.style=paintStyle[mode];
  for(const [mesh,id,tint,clean='#eee9dc'] of detailMeshes)if(mesh?.ready){
   const entry=mesh.getGeometryInstanceAttributes(id);if(entry)C.ColorGeometryInstanceAttribute.toValue(color(mode==='color'?tint:clean),entry.color);
  }
  if(supplement?.ready){const entry=supplement.getGeometryInstanceAttributes('district-new');if(entry)C.ColorGeometryInstanceAttribute.toValue(color(mode==='color'?'#daa57c':'#eee9da'),entry.color);}
  const image=await imageryFor(mode);if(viewer.isDestroyed()||my!==paintToken)return;
  if(currentImage)viewer.imageryLayers.remove(currentImage,false);
  currentImage=viewer.imageryLayers.addImageryProvider(image);scene.requestRender();
 }
 let launchingWorkbench=false;
 async function workbench(mode,panel,theme){
  if(launchingWorkbench)return;launchingWorkbench=true;
  window.KH_PENDING_MODE=mode;window.KH_OPEN_PANEL=panel;window.KH_PENDING_THEME=theme;
  if(theme||mode==='night'||panel==='analysis-panel'){
   const p=scene.canvas;
   const centerPoint=new C.Cartesian2(p.clientWidth/2,p.clientHeight/2);
   const hit=scene.globe.pick(camera.getPickRay(centerPoint),scene)||camera.pickEllipsoid(centerPoint);
   if(hit){
    const c=C.Cartographic.fromCartesian(hit), cx=(w+e)/2,cy=(s+n)/2;
    window.KH_PENDING_BOOKMARK={
     x:(C.Math.toDegrees(c.longitude)-cx)*111320*Math.cos(C.Math.toRadians(cy)),
     y:(C.Math.toDegrees(c.latitude)-cy)*110727,
     zoom:Math.min(42,Math.max(1,12000/camera.positionCartographic.height)),
     pitch:Math.min(Math.PI/2,Math.max(.33,-camera.pitch))
    };
   }
  }
  window.KH_FROM_NATIVE=true;
  if(!viewer.isDestroyed())viewer.destroy();
  status('載入圖層工作區');
  try{await window.KHCanvas()}catch(err){status('圖層載入失敗，請重新整理');console.error(err)}
 }
 for(const key of ['use','plan']){
  const btn=document.getElementById('theme-'+key);
  if(btn){btn.hidden=false;btn.onclick=()=>void workbench(paintMode,null,key);}
 }
 for (const id of ['layers-panel','exports-panel','analysis-panel']){
  const panel=document.getElementById(id);panel.hidden=false;
  panel.querySelector('summary').onclick=e=>{e.preventDefault();void workbench(paintMode,id);};
 }
 document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=async()=>{
  if(b.dataset.mode==='explode'||b.dataset.mode==='night'){await workbench(b.dataset.mode,null);return}
  await applyPaint(b.dataset.mode);
 });
 await applyPaint(paintMode);
 const midX=(w+e)/2,midY=(s+n)/2,lonM=111320*Math.cos(C.Math.toRadians(midY)),latM=110727;
 const details=await window.KHSceneDetail.layers();
 if(viewer.isDestroyed())return;
 function geoPoint(x,y,z){return C.Cartesian3.fromDegrees(midX+x/lonM,midY+y/latM,z)}
 function xyz(x,y){return [midX+x/lonM,midY+y/latM]}
 const isGround=(x,y)=>height(...xyz(x,y));
 const zStyle=window.KHSceneDetail.heights;
 function addVertices(positions,tri,css,id){
  if(!tri.length||viewer.isDestroyed())return null;
  const vtx=new Float64Array(positions.length*3);
  for(let i=0;i<positions.length;i++){const p=geoPoint(...positions[i]);vtx[i*3]=p.x;vtx[i*3+1]=p.y;vtx[i*3+2]=p.z;}
  const g=new C.Geometry({attributes:{position:new C.GeometryAttribute({componentDatatype:C.ComponentDatatype.DOUBLE,componentsPerAttribute:3,values:vtx})},indices:positions.length>65535?new Uint32Array(tri):new Uint16Array(tri),primitiveType:C.PrimitiveType.TRIANGLES,boundingSphere:C.BoundingSphere.fromVertices(vtx)});
  return scene.primitives.add(new C.Primitive({geometryInstances:new C.GeometryInstance({id,geometry:g,attributes:{color:C.ColorGeometryInstanceAttribute.fromColor(color(css))}}),appearance:new C.PerInstanceColorAppearance({flat:true,faceForward:true,translucent:false,closed:false}),asynchronous:false}));
 }
 function roadBatch(rows,zfn,mat,id,sideBase){
  const v=[],t=[];
  for(const r of rows){
   for(const poly of r.polys){
    const xy=[],holes=[];for(let ri=0;ri<poly.length;ri++){
     const ring=sideBase?window.KHSceneDetail.densify(poly[ri]):poly[ri];if(ring.length<3)continue;
     if(ri)holes.push(xy.length/2);
     const j=ring.length-1,nt=(ring[0][0]===ring[j][0]&&ring[0][1]===ring[j][1])?j:j+1;
     for(let k=0;k<nt;k++)xy.push(...ring[k]);
    }
    if(xy.length<6)continue;
    const ids=window.earcut(xy,holes,2),off=v.length;
    for(let k=0;k<xy.length;k+=2)v.push([xy[k],xy[k+1],zfn(xy[k],xy[k+1],r)]);
    for(const i of ids)t.push(i+off);
    if(sideBase){
     const N=xy.length/2;for(let i=0;i<xy.length;i+=2)v.push([xy[i],xy[i+1],sideBase(xy[i],xy[i+1])]);
     for(let s=0,a=[0,...holes,N];s<a.length-1;s++)for(let j=a[s];j<a[s+1];j++){
      const k=j+1===a[s+1]?a[s]:j+1;
      t.push(off+j,off+k,off+j+N,off+k,off+k+N,off+j+N);
     }
    }
   }
  }
  return addVertices(v,t,mat,id);
 }
 if(details.enabled){
  const hw=/HW|HU|1W|1U|RE/;
  for(const major of [false,true]){
   const id='ground-road-'+major,rows=details.ground.filter(r=>hw.test(r.category)===major);
   const tint=window.KHSceneDetail.surfaceTone(major?'HW':'',true);
   detailMeshes.push([roadBatch(rows,(x,y)=>isGround(x,y)+zStyle.road,window.KHSceneDetail.surfaceTone(major?'HW':'',paintMode==='color'),id),id,tint,window.KHSceneDetail.surfaceTone(major?'HW':'',false)]);
  }
 }
 for(const k of ['sidewalk','median']){
  const [_,tint,clean,z]=window.KHSceneDetail.styles[k],id='street-'+k;
  const rows=(details.streets?.[k]||[]).map(rings=>({polys:[rings]}));
  detailMeshes.push([roadBatch(rows,(x,y)=>isGround(x,y)+z,paintMode==='color'?tint:clean,id,(x,y)=>isGround(x,y)+zStyle.road),id,tint,clean]);
 }
 const deviceMeshes=new Map();
 function updateDeviceMeshes(){
  if(viewer.isDestroyed())return;
  const alt=camera.positionCartographic.height, cv=scene.canvas;
  const hit=alt<1300?scene.globe.pick(camera.getPickRay(new C.Cartesian2(cv.clientWidth/2,cv.clientHeight/2)),scene):null;
  const required=new Set();
  if(hit){
   const g=C.Cartographic.fromCartesian(hit);
   const x0=(C.Math.toDegrees(g.longitude)-midX)*lonM,y0=(C.Math.toDegrees(g.latitude)-midY)*latM;
   const maxDist=Math.min(1950,Math.max(570,alt*1.48));
   for(const k of ['lamp','signal']){
    const [_,tint,clean]=window.KHSceneDetail.styles[k];
    for(const tile of (details.chunks?.[k]||new Map()).values()){
     const id='street-'+k+'-'+tile.key;if(Math.hypot(tile.x-x0,tile.y-y0)>maxDist)continue;
     required.add(id);if(deviceMeshes.has(id))continue;
     const v=[],t=[];
     for(const [x,y,ht] of tile.rows){
      const b=isGround(x,y)+.3,end=b+(ht>0?ht:k==='lamp'?7:4.4);
      for(const box of window.KHSceneDetail.cubes(x,y,b,end,k)){const i=v.length;v.push(...box);for(const j of window.KHSceneDetail.triangles)t.push(i+j);}
     }
     const mesh=addVertices(v,t,paintMode==='color'?tint:clean,id);
     if(mesh){const meta=[mesh,id,tint,clean];deviceMeshes.set(id,meta);detailMeshes.push(meta);}
    }
   }
   if(alt<950)for(const tile of (details.crossingGrid||new Map()).values()){
    const id='crosswalk-'+tile.key;
    if(Math.hypot(tile.x-x0,tile.y-y0)>maxDist)continue;
    required.add(id);if(deviceMeshes.has(id))continue;
    const mesh=roadBatch(tile.rows.map(r=>({polys:[[r[2]]]})),(x,y)=>isGround(x,y)+zStyle.marking,'#fbf9f2',id);
    if(mesh)deviceMeshes.set(id,[mesh,id]);
   }
  }
  for(const [id,meta] of deviceMeshes)if(!required.has(id)){
   scene.primitives.remove(meta[0]);const i=detailMeshes.indexOf(meta);if(i>=0)detailMeshes.splice(i,1);deviceMeshes.delete(id);
  }
  scene.requestRender();
 }
 camera.moveEnd.addEventListener(updateDeviceMeshes);
 for(const [c,name] of [['white','#fbf8ee'],['yellow','#e7ba5d']]){
  roadBatch(details.markings.filter(row=>row[0]===c).map(row=>({polys:[[row[2]]]})),(x,y)=>isGround(x,y)+zStyle.marking,name,'marking-'+c);
 }
 for(const g of details.landmarks){
  const tint=g.color||'#f9f5e9';
  detailMeshes.push([addVertices(g.positions,g.triangles.flat(),paintMode==='color'?tint:'#eee9dc',g.name),g.name,tint]);
 }
 const transit=window.KHTransit;
 const transitCollections=new Map();
 const updateTransit=(k,on)=>{
  if(viewer.isDestroyed())return;
  if(!transitCollections.has(k)&&on){
   const c=scene.primitives.add(new C.PointPrimitiveCollection());
   for(const [x,y,name] of details.transit?.[k]||[]){
    c.add({position:geoPoint(x,y,isGround(x,y)+2),pixelSize:(k==='bus'||k==='bike')?8:11,
      color:color(transit.styles[k][1]),outlineColor:color('#26313b'),outlineWidth:1.25,
      disableDepthTestDistance:Number.POSITIVE_INFINITY,id:{khTransit:true,k,name}});
   }
   transitCollections.set(k,c);
  }
  const c=transitCollections.get(k);if(c)c.show=on;
  scene.requestRender();
 };
 if(transit){
  const detach=transit.hook(updateTransit);
  const oldDestroy=viewer.destroy.bind(viewer);viewer.destroy=()=>{detach();return oldDestroy()};
  for(const [k,v] of Object.entries(transit.state))if(v)updateTransit(k,v);
  const touchPoints=new C.ScreenSpaceEventHandler(scene.canvas);
  touchPoints.setInputAction(e=>{
   const p=scene.pick(e.position)?.id;
   if(p?.khTransit)transit.display(p.k,p.name,[e.position.x,e.position.y]);
   else transit.display('',null);
  },C.ScreenSpaceEventType.LEFT_CLICK);
 }
 if(details.hydro){
  const ports=details.hydro.waters;
  for(const marine of [true,false]){
   const d=ports.filter(a=>Boolean(a[2])===marine).map(([z,r])=>({polys:[r],z}));
   const c=marine?'#527988':'#689eae';roadBatch(d,(x,y,o)=>o.z,c,'water-'+marine);
  }
  for(const [geom,col,id] of [[details.hydro.walls,'#686960','quay-face'],[details.hydro.caps,'#c0bdad','quay-edge']]){
   const v=[],t=[];
   for(const q of geom){const i=v.length;v.push(...q);t.push(i,i+1,i+2,i,i+2,i+3);}
   addVertices(v,t,col,id);
  }
 }
 if(details.bridgeDecks?.length){
  const v=[],t=[];
  for(const [_,pts,f] of details.bridgeDecks){
   const i=v.length;for(const q of pts)v.push(q);for(const tri of f)for(const j of tri)t.push(i+j);
  }
  addVertices(v,t,'#555b5e','bridge-survey-3d');
 }else if(details.enabled)roadBatch(details.bridges,(x,y,r)=>Number.isFinite(r.z)?r.z:isGround(x,y)+4,'#b4ac9e','bridge-actual');
 const roadInstances=[];
 for(const [cl,line] of details.enabled?[]:overlay.bridge){
  if(cl<2||line.length<2)continue;
  const positions=line.map(([x,y])=>{const X=midX+x/lonM,Y=midY+y/latM;return C.Cartesian3.fromDegrees(X,Y,height(X,Y)+5)});
  roadInstances.push(new C.GeometryInstance({geometry:new C.PolylineGeometry({positions,width:Math.max(2,cl),vertexFormat:C.PolylineColorAppearance.VERTEX_FORMAT}),attributes:{color:C.ColorGeometryInstanceAttribute.fromColor(color('#9b9282'))}}));
 }
 if(roadInstances.length)scene.primitives.add(new C.Primitive({geometryInstances:roadInstances,appearance:new C.PolylineColorAppearance(),asynchronous:true}));
 if(meta.dagang&&!details.landmarks.some(g=>(g.layer||'bridge')==='bridge')){
  const pair=meta.dagang.ends.map(([x,y])=>[(x-midX)*lonM,(y-midY)*latM]);
  const [A,B]=pair,dx=B[0]-A[0],dy=B[1]-A[1],len=Math.hypot(dx,dy), z=meta.dagang.deck_m;
  const x=(A[0]+B[0])/2,y=(A[1]+B[1])/2;
  function pos(u,v,h){return C.Cartesian3.fromDegrees(midX+(x+(dx*u-dy*v)/len)/lonM,midY+(y+(dy*u+dx*v)/len)/latM,h)}
  const points=[];for(let u=-55;u<=55;u+=2.5)points.push(pos(u,2.5+3*Math.pow(Math.cos(u*Math.PI/110),2),z));
  for(let u=55;u>=-55;u-=2.5)points.push(pos(u,-2.5-3*Math.pow(Math.cos(u*Math.PI/110),2),z));
  const shell=color('#fffaf0');
  viewer.entities.add({polygon:{hierarchy:new C.PolygonHierarchy(points),perPositionHeight:true,extrudedHeight:z-.65,material:shell}});
  const mast=pos(0,2.9,z+meta.dagang.tower_m);
  viewer.entities.add({polyline:{positions:[pos(0,0,.4),mast],width:3,material:shell}});
  for(const i of [-45,-34,-23,-12,12,23,34,45])viewer.entities.add({polyline:{positions:[mast,pos(i,i<0?-2.5:2.5,z+1)],width:.95,material:shell}});
 }
 const deck=color('#90735c'), rails=color('#5f4f44'), pier=color('#aa9581');
 for(const line of meta.rail){
   const positions=line.map(([x,y,z])=>C.Cartesian3.fromDegrees(x,y,z));
   const shape=[[-2.9,-0.7],[2.9,-0.7],[2.9,0.35],[-2.9,0.35]].map(p=>new C.Cartesian2(...p));
   viewer.entities.add({polylineVolume:{positions,shape,material:deck,cornerType:C.CornerType.BEVELED}});
   viewer.entities.add({polyline:{positions:line.map(([x,y,z])=>C.Cartesian3.fromDegrees(x,y,z+0.48)),width:1.5,material:rails}});
   let distance=0;
   line.forEach(([x,y,z],i)=>{if(i>0)distance+=C.Cartesian3.distance(positions[i-1],positions[i]);if(i===0||i===line.length-1||distance<24)return;distance=0;
    const ground=height(x,y),h=z-ground;if(h<1.5)return;
    viewer.entities.add({position:C.Cartesian3.fromDegrees(x,y,ground+h/2),cylinder:{length:h,topRadius:.75,bottomRadius:.85,material:pier}});
   });
 }
 function addNewBuildings(){
  window.KHDistrict.load().then(rows=>{
   if(viewer.isDestroyed())return;
   const polys=rows.filter(r=>r.source===1||r.source===2);
   const v=[],t=[];
   for(const b of polys){
    const z=isGround(b.x,b.y),alt=z+b.relTop,base=z+b.relBase;
    const xy=[],holes=[];
    for(let j=0;j<b.rings.length;j++){if(j)holes.push(xy.length/2);for(const p of b.rings[j])xy.push(...p);}
    if(xy.length<6)continue;
    const ids=window.earcut(xy,holes,2),off=v.length,n=xy.length/2;
    for(let i=0;i<xy.length;i+=2)v.push([xy[i],xy[i+1],alt],[xy[i],xy[i+1],base]);
    for(const i of ids)t.push(off+i*2);
    const starts=[0,...holes,n];
    for(let j=0;j<starts.length-1;j++)for(let i=starts[j];i<starts[j+1];i++){const k=i+1===starts[j+1]?starts[j]:i+1,a=off+2*i,c=off+2*k;t.push(a,c,a+1,c,c+1,a+1);}
   }
   supplement=addVertices(v,t,paintMode==='color'?'#daa57c':'#eee9da','district-new');
   window.KH_VIEW.supplement=polys.length;
   scene.requestRender();
  }).catch(console.warn);
 }
 status('載入建物');
 let msgDelay; const fallback=()=>{clearTimeout(msgDelay); if(viewer&&!viewer.isDestroyed())viewer.destroy();return window.KHCanvas()}; msgDelay=setTimeout(()=>{if(window.KH_VIEW.phase!=='ready'&&!viewer.isDestroyed())fallback().catch(console.error)},18000);
 try{
   const ts=await C.Cesium3DTileset.fromUrl('./city.json',{maximumScreenSpaceError:14,cacheBytes:100000000,maximumCacheOverflowBytes:60000000,skipLevelOfDetail:true,preferLeaves:true,dynamicScreenSpaceError:true});
   if(viewer.isDestroyed()){ts.destroy();return;}
   ts.colorBlendMode=C.Cesium3DTileColorBlendMode.REPLACE;
   ts.style=paintStyle[paintMode];
   scene.primitives.add(ts);window.KH_VIEW.tileset=ts;setQuality(false);
   let loaded=0,fail=0;
   ts.tileLoad.addEventListener(()=>{loaded++;if(loaded===1)addNewBuildings();window.KH_VIEW.loaded=loaded;window.KH_VIEW.phase='ready';status('');clearTimeout(msgDelay)});
   ts.tileFailed.addEventListener(()=>{window.KH_VIEW.failures=++fail;if(fail>=4&&!loaded)status('載入建物模型')});
   scene.requestRender();
 }catch(err){if(window.KH_VIEW.phase!=='ready-canvas')await fallback()}
})().catch(err=>{document.getElementById("map").replaceChildren(); window.KHCanvas().catch(e=>{status("模型未能載入，請重新整理");console.error(e)});console.error(err)});
