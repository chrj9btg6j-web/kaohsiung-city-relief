'use strict';
const loading=document.getElementById('loading'), C=window.Cesium;
const status=(s)=>{loading.textContent=s;loading.hidden=!s};
const access=async(url,kind)=>{const r=await fetch(url);if(!r.ok)throw new Error(`${url}: ${r.status}`);return kind==='buffer'?r.arrayBuffer():r.json()};
(async()=>{
 if(!C||!document.createElement("canvas").getContext("webgl2")) { await window.KHCanvas(); return; }
 if(!C)throw new Error('3D 引擎未載入');
 const meta=await access('./scene.json'), a=new Int16Array(await access('./elevation.bin','buffer'));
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
 const viewer=new C.Viewer('map',{baseLayer:false,terrainProvider:terrain,geocoder:false,homeButton:false,sceneModePicker:false,baseLayerPicker:false,navigationHelpButton:false,animation:false,timeline:false,fullscreenButton:false,infoBox:false,selectionIndicator:false,requestRenderMode:true,maximumRenderTimeChange:Infinity,scene3DOnly:true});
 const scene=viewer.scene; scene.backgroundColor=color('#171e24');scene.globe.baseColor=color('#e6ded1');scene.globe.cartographicLimitRectangle=rect;
 scene.globe.enableLighting=false;scene.globe.maximumScreenSpaceError=2.5;
 if(scene.skyAtmosphere)scene.skyAtmosphere.show=false;if(scene.skyBox)scene.skyBox.show=false;if(scene.sun)scene.sun.show=false;if(scene.moon)scene.moon.show=false;scene.fog.enabled=false;
 scene.globe.depthTestAgainstTerrain=true;viewer.resolutionScale=Math.min(1,1.5/(window.devicePixelRatio||1));
 const camera=viewer.camera, ctrl=scene.screenSpaceCameraController;ctrl.minimumZoomDistance=85;ctrl.maximumZoomDistance=29000;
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
 document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=async()=>{
  if(b.dataset.mode==='clean')return;
  window.KH_PENDING_MODE=b.dataset.mode;
  if(!viewer.isDestroyed())viewer.destroy();
  await window.KHCanvas().catch(err=>{status('圖層載入失敗，請重新整理');console.error(err)});
 });

 const image=await C.SingleTileImageryProvider.fromUrl('./land-water.png',{rectangle:rect});
 viewer.imageryLayers.addImageryProvider(image);scene.requestRender();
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
 status('載入建物');
 let msgDelay; const fallback=()=>{clearTimeout(msgDelay); if(viewer&&!viewer.isDestroyed())viewer.destroy();return window.KHCanvas()}; msgDelay=setTimeout(()=>{if(window.KH_VIEW.phase!=='ready'&&!viewer.isDestroyed())fallback().catch(console.error)},18000);
 try{
   const ts=await C.Cesium3DTileset.fromUrl('./city.json',{maximumScreenSpaceError:innerWidth<700?20:15,cacheBytes:100000000,maximumCacheOverflowBytes:60000000,skipLevelOfDetail:true,preferLeaves:false,dynamicScreenSpaceError:true});
   if(viewer.isDestroyed()){ts.destroy();return;}
   ts.colorBlendMode=C.Cesium3DTileColorBlendMode.REPLACE;
   ts.style=new C.Cesium3DTileStyle({color:"color('#f2ede3')"});
   scene.primitives.add(ts);window.KH_VIEW.tileset=ts;
   let loaded=0,fail=0;
   ts.tileLoad.addEventListener(()=>{loaded++;window.KH_VIEW.loaded=loaded;window.KH_VIEW.phase='ready';status('');clearTimeout(msgDelay)});
   ts.tileFailed.addEventListener(()=>{window.KH_VIEW.failures=++fail;if(fail>=4&&!loaded)status('載入建物模型')});
   scene.requestRender();
 }catch(err){if(window.KH_VIEW.phase!=='ready-canvas')await fallback()}
})().catch(err=>{document.getElementById("map").replaceChildren(); window.KHCanvas().catch(e=>{status("模型未能載入，請重新整理");console.error(e)});console.error(err)});
