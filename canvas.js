/* Canvas rendering for displays without WebGL; same terrain and waterways. */
window.KHCanvas=async function(){
 const load=async(s,kind)=>{const r=await fetch(s);if(!r.ok)throw Error(s);return kind==='bin'?r.arrayBuffer():r.json()};
 const raster=new Image(); raster.src='land-water.png';
 const [m,raw,model,over,heights]=await Promise.all([load('scene.json'),load('elevation.bin','bin'),load('massing.json'),load('layers.json'),load('height-overlay.json'),raster.decode()]);
 const a=new Int16Array(raw),[w,s,e,n]=m.bbox,cx=(w+e)/2,cy=(n+s)/2,sx=111320*Math.cos(cy*Math.PI/180),sy=110727,X=(e-w)*sx/2,Y=(n-s)*sy/2;
 const host=document.getElementById('map'),canvas=document.createElement('canvas');host.replaceChildren(canvas);
 canvas.style.cssText='width:100%;height:100%;display:block;touch-action:none;cursor:grab';canvas.tabIndex=0;
 canvas.setAttribute('aria-label','拖曳旋轉、雙指縮放高雄立體模型');
 const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('Canvas unavail.');
 const hc=m.width,hr=m.height;
 function h(x,y){
  const u=Math.max(0,Math.min(hc-1,(x+X)/(2*X)*(hc-1))),v=Math.max(0,Math.min(hr-1,(Y-y)/(2*Y)*(hr-1)));
  const i=Math.min(hc-2,Math.floor(u)),j=Math.min(hr-2,Math.floor(v)),s=u-i,t=v-j,k=j*hc+i;
  return ((1-t)*((1-s)*a[k]+s*a[k+1])+t*((1-s)*a[k+hc]+s*a[k+hc+1]))/10;
 }
 const refs=new Map(over.facilities.map((f,i)=>[`${f.row}:${f.ring}`,i]));
 const oldBuildings=model.flatMap(([ht,base,...rings],row)=>rings.map((pts,ring)=>{if(pts.length<3)return null;
   const x=pts.reduce((a,p)=>a+p[0],0)/pts.length,y=pts.reduce((a,p)=>a+p[1],0)/pts.length,z=h(x,y);const relTop=Math.max(base+.4,heights[`${row}:${ring}`]??ht);return{pts,x,y,z:z+base,top:z+relTop,relBase:base,relTop,fid:refs.get(`${row}:${ring}`)}
 }).filter(Boolean));
 let buildings=oldBuildings,districtReady=false,districtPending=false;
 function detailedBuildings(){
  if(districtReady||districtPending)return;
  districtPending=true;
  window.KHDistrict.load().then(rows=>{
   buildings=rows.map(u=>{const z=h(u.x,u.y);return{...u,z:z+u.relBase,top:z+u.relTop}});
   districtReady=true; window.KH_VIEW.buildings=buildings.length;nice();
  }).catch(console.warn).finally(()=>districtPending=false);
 }
 const districtAtlas=k=>window.KHDistrict.atlas(k);
 let sceneDetail=null,themeData=null;
 const thematic={use:false,plan:false};
 const themeState=window.KH_PENDING_THEME;window.KH_PENDING_THEME=null;
 const state=window.KH_PENDING_BOOKMARK;window.KH_PENDING_BOOKMARK=null;
 window.KHSceneDetail.layers().then(x=>{sceneDetail=x;nice()});
 const pointerActive=new Map();
 let setMeasureTap=()=>false;
 let angle=.30,pitch=.83,zoom=1,ox=0,oy=0,queued=false,mode='clean',gap=64,pick=-1,focusX=0,focusY=0;
 const defs=[['terrain','地形','#bdc3a3'],['water','水體','#76a2b8'],['park','公園','#70a080'],['open','開放空間','#b1ba85'],['road','道路','#4f6c7f'],['sidewalk','人行道','#e9d5b4'],['median','分隔島','#8fa483'],['marking','已核對標線','#e6d7a7'],['crosswalk','斑馬線（依圖資）','#f6eee1'],['bridge','道路橋梁','#859eb7'],['dagang','大港橋','#e8ddbd'],['lamp','路燈','#687481'],['signal','交通號誌','#383d42'],['rail','平面輕軌／鐵道','#ba93ae'],['elevated','高架捷運／輕軌','#dc9a72'],['build','一般房屋','#d2a16e'],['facility','知名設施','#ed8054']];
 const flags=Object.fromEntries(defs.map(d=>[d[0],d[0]==='terrain'?window.KHUI?.terrainOn()??true:true])), paint={park:'#70a080',open:'#b1ba85',road:'#606568',bridge:'#565b60',rail:'#976d8c'};
 const topo=document.createElement('canvas');topo.width=raster.width;topo.height=raster.height;
 const tc=topo.getContext('2d',{willReadFrequently:true});tc.drawImage(raster,0,0);
 const land=tc.getImageData(0,0,raster.width,raster.height).data;
 const shade=(x,y,l=1)=>{
   const i=(Math.max(0,Math.min(raster.height-1,Math.round((Y-y)/(2*Y)*raster.height)))*raster.width+Math.max(0,Math.min(raster.width-1,Math.round((x+X)/(2*X)*raster.width))))*4;
   return 'rgb('+[land[i],land[i+1],land[i+2]].map(c=>Math.min(255,Math.round(c*l))).join(',')+')';
 };
 const rails=m.rail.map(l=>l.map(([x,y,z])=>[(x-cx)*sx,(y-cy)*sy,z]));
 const status=document.getElementById('loading'),top=document.getElementById('top');
 function flip(project,pts,fill,edge=null,width=1){
  if(!pts.length)return;ctx.beginPath();
  let q=project(...pts[0]);ctx.moveTo(q[0],q[1]);
  for(let i=1;i<pts.length;i++){q=project(...pts[i]);ctx.lineTo(q[0],q[1])}
  ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(edge){ctx.strokeStyle=edge;ctx.lineWidth=width;ctx.stroke()}
 }
 function draw(multiplier=0,forcedPlan=false){
  queued=false;const wid=host.clientWidth,hei=host.clientHeight;if(!wid||!hei)return;
  const budget=pointerActive.size?1350000:2700000;
  const dpr=multiplier||Math.max(1,Math.min(pointerActive.size?1.35:2.45,devicePixelRatio||1,Math.sqrt(budget/(wid*hei))));if(canvas.width!==Math.round(wid*dpr)||canvas.height!==Math.round(hei*dpr)){canvas.width=Math.round(wid*dpr);canvas.height=Math.round(hei*dpr)}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#171e24';ctx.fillRect(0,0,wid,hei);
  const A=Math.cos(angle),B=Math.sin(angle),Q=Math.sin(pitch),T=Math.cos(pitch);
  const sc=zoom*.84*Math.min(wid/(2*X*Math.abs(A)+2*Y*Math.abs(B)),hei/(Q*(2*Y*Math.abs(A)+2*X*Math.abs(B))));
  const activeLayers=defs.filter(d=>flags[d[0]]);
  const sep=mode==='explode'?Math.min(52,hei*.052)*(gap/64):0, spread=sep*Math.max(0,activeLayers.length-1);
  const mx=wid/2+ox,my=hei/2+oy+spread/2;
  const vertical=Q*(2*Y*Math.abs(A)+2*X*Math.abs(B));
  const size=sc*(mode==='explode'?Math.min(.79,Math.max(.22,(hei-spread-92)/Math.max(1,sc*vertical))):1);
  const lift=Object.fromEntries(activeLayers.map((d,i)=>[d[0],i*sep]));
  const layerProj=(k)=>(x,y,z=0)=>[mx+size*(A*(x-focusX)-B*(y-focusY)),my+size*(-Q*(B*(x-focusX)+A*(y-focusY))-T*z)-(lift[k]||0)];
  const frame=[[-X,Y,0],[X,Y,0],[X,-Y,0],[-X,-Y,0]];
  const depth=o=>A*o.y+B*o.x;
  const drawLand=project=>{
   ctx.save();const p=project(-X,Y),r=project(X,Y),b=project(-X,-Y);
   ctx.transform((r[0]-p[0])/raster.width,(r[1]-p[1])/raster.width,(b[0]-p[0])/raster.height,(b[1]-p[1])/raster.height,p[0],p[1]);
   if(T<.10){ctx.drawImage(raster,0,0);ctx.restore();return}
   ctx.restore();
   const cell=size>.45?Math.max(15,52/size):size>.13?Math.max(65,21/size):110;
   const nx=Math.ceil(2*X/cell),ny=Math.ceil(2*Y/cell);
   const dx=2*X/nx,dy=2*Y/ny;
   const reach=Math.hypot(wid,hei)/Math.max(size,.0001)/Math.max(.42,Q)+500;
   const aroundX=focusX-(A*ox-B*oy/Math.max(Q,.4))/size;
   const aroundY=focusY+(B*ox+A*oy/Math.max(Q,.4))/size;
   const limX=Math.min(nx,Math.ceil((aroundX+reach+X)/dx));
   const limY=Math.min(ny,Math.ceil((aroundY+reach+Y)/dy));
   const cells=[];
   for(let j=Math.max(0,Math.floor((aroundY-reach+Y)/dy));j<limY;j++)
   for(let i=Math.max(0,Math.floor((aroundX-reach+X)/dx));i<limX;i++){
    const x=-X+i*dx,y=-Y+j*dy,cx=x+dx/2,cy=y+dy/2,cp=project(cx,cy,h(cx,cy)),m=cell*size+25;
    if(cp[0]<-m||cp[1]<-m||cp[0]>wid+m||cp[1]>hei+m)continue;
    cells.push([depth({x:cx,y:cy}),x,y,cx,cy]);
   }
   cells.sort((a,b)=>b[0]-a[0]);
   for(const [_,x,y,cx,cy] of cells){
    const x1=x+dx,y1=y+dy;
    const p=[[x,y,h(x,y)],[x1,y,h(x1,y)],[x1,y1,h(x1,y1)],[x,y1,h(x,y1)]];
    const c=shade(cx,cy);flip(project,[p[0],p[1],p[2]],c,c,.44);flip(project,[p[0],p[2],p[3]],c,c,.44);
   }
  };
  const linePath=(points,project)=>{
   ctx.beginPath();ctx.moveTo(...project(...points[0]));
   for(let i=1;i<points.length;i++)ctx.lineTo(...project(...points[i]));
  };
  
  const drawHydro=project=>{
   const d=sceneDetail?.hydro;
   if(!d){for(const poly of over.water||[])polyDetail(poly,project,()=>.265,'#6994a8');return}
   for(const [z,poly,marine] of d.waters)polyDetail(poly,project,()=>z,marine?'#527988':'#689eae');
   if(T>.07&&size>.21&&mode!=='explode'){
    const shore=[];
    for(const [kind,r] of [['wall',d.walls],['cap',d.caps]])for(const pts of r){
     const [x,y,z]=pts[0],q=project(x,y,z);
     if(q[0]<-35||q[1]<-35||q[0]>wid+35||q[1]>hei+35)continue;
     shore.push([depth({x,y}),pts,kind]);
    }
    shore.sort((a,b)=>b[0]-a[0]);
    const edges=new Path2D();
    for(const row of shore){
     flip(project,row[1],row[2]==='wall'?'#65665c':'#c0bdad');
     if(row[2]==='wall'){edges.moveTo(...project(...row[1][3]));edges.lineTo(...project(...row[1][2]));}
    }
    ctx.strokeStyle='#948e77';ctx.lineWidth=.65;ctx.stroke(edges);
   }
  };
  let measureHits=[];
  const metrics=window.KHAnalytics?.get();
  const drawPopulation=project=>{
   if(!metrics?.showPopulation)return;
   const rows=metrics.population?.rows??metrics.population?.data??(Array.isArray(metrics.population)?metrics.population:[]);
   for(const row of rows){
    const parts=row[3],sty=window.KHAnalytics.stylePopulation(row);if(!sty||!parts?.length)continue;
    const tint=sty.color||sty.fill;if(!tint)continue;
    for(const rs of parts){
     const p0=rs[0]?.[0];if(!p0)continue;
     const rr=project(...p0,h(...p0)), m=600*size+85;
     if(rr[0]<-m||rr[0]>wid+m||rr[1]<-m||rr[1]>hei+m)continue;
     const lift=metrics.populationMode==='steps'?(sty.height??sty.heightM??((sty.index??sty.classIndex??sty.bin??0)+1)*7):0;
     const zz=([x,y])=>h(x,y)+.38+lift;
     if(lift&&T>.09&&lift*size*T>1.1){
      for(const r of rs)for(let i=0;i<r.length;i++){
       const a=r[i],b=r[(i+1)%r.length];
       flip(project,[[...a,zz(a)-lift],[...b,zz(b)-lift],[...b,zz(b)],[...a,zz(a)]],tint+'8d');
      }
     }
     polyDetail(rs,project,zz,tint+(lift?'b9':'ca'));
     ctx.strokeStyle='#40515ebb';ctx.lineWidth=.43;
     for(const r of rs){linePath(r.map(p=>[...p,zz(p)]),project);ctx.closePath();ctx.stroke();}
     measureHits.push({type:'pop',r:rs,project,zz,label:'最小統計區 '+row[0],detail:(Number.isFinite(row[1])?row[1].toLocaleString('zh-TW')+' 人':'人口未公布')+(Number.isFinite(row[2])?' ・ '+Number(row[2].toFixed(1))+' 人／公頃':'')});
    }
   }
  };
  const drawTraffic=project=>{
   if(!metrics?.showTraffic)return;
   const rows=metrics.traffic?.vehicle?.sections??metrics.traffic?.sections??[];
   for(const row of rows){
    const s=window.KHAnalytics.styleTraffic(row);if(!s||!row.shape?.length)continue;
    const col=s.color||s.stroke;if(!col)continue;
    const pts=row.shape.map(([x,y])=>[x,y,h(x,y)+.38]);
    linePath(pts,project);ctx.lineWidth=7;ctx.strokeStyle='#272732';ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke();
    linePath(pts,project);ctx.lineWidth=s.width||4;ctx.strokeStyle=col;if(s.missing)ctx.setLineDash([4,4]);ctx.stroke();ctx.setLineDash([]);
    measureHits.push({type:'line',coords:pts.map(p=>project(...p)),label:row.road+'｜'+row.segment,
       detail:s.valueLabel||s.text||s.label||((Number.isFinite(s.value)?s.value.toLocaleString('zh-TW'):'無雙向合計')+' 輛次／小時')});
   }
  };
  setMeasureTap=(x,y)=>{
   const ringInside=(x,y,r)=>{let yes=false;for(let i=0,j=r.length-1;i<r.length;j=i++){
    const [a,b]=r[i],[c,d]=r[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)yes=!yes;
   }return yes};
   let found=false;
   for(let i=measureHits.length-1;i>=0;i--){
    const fig=measureHits[i];
    if(fig.type==='line'){
     for(let j=1;j<fig.coords.length;j++){
      const [a,b]=fig.coords[j-1],[c,d]=fig.coords[j],dx=c-a,dy=d-b;
      const t=Math.min(1,Math.max(0,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
      if(Math.hypot(x-a-t*dx,y-b-t*dy)<=9){found=fig;break;}
     }
    }else{
     const r=fig.r.map(q=>q.map(p=>fig.project(...p,fig.zz(p))));
     if(ringInside(x,y,r[0])&&!r.slice(1).some(k=>ringInside(x,y,k)))found=fig;
    }
    if(found)break;
   }
   const p=document.getElementById('measure-tip');
   if(p){
    p.hidden=!found;
    if(found){const text=document.createElement('strong'),sub=document.createElement('span');text.textContent=found.label;sub.textContent=found.detail;
     p.replaceChildren(text,sub);p.style.setProperty('--point-x',Math.max(100,Math.min(innerWidth-100,x))+'px');p.style.setProperty('--point-y',Math.max(196,y)+'px');}
   }
   return !!found;
  };
  const drawParks=(key,project)=>{
   for(const rings of over[key]){
    ctx.beginPath();
    for(const ring of rings){
     if(!ring.length)continue;const q=project(...ring[0],.4);ctx.moveTo(...q);
     for(const [x,y] of ring.slice(1))ctx.lineTo(...project(x,y,.4));
     ctx.closePath();
    }
    ctx.fillStyle=key==='water'?'#6994a8':mode==='clean'?(key==='park'?'rgba(137,146,130,.70)':'rgba(160,164,149,.49)'):paint[key];ctx.fill('evenodd');
   }
  };
  const drawNetwork=(key,project)=>{
   for(const [cls,ls] of over[key]){
    if(ls.length<2||(key==='rail'&&cls===2))continue;
    if(size>.26&&!ls.some(([x,y])=>{const [u,v]=project(x,y,0);return u>=-320&&v>=-320&&u<=wid+320&&v<=hei+320}))continue;
    if(key==='path'&&zoom<1.8)continue; const thick=key==='rail'?(cls===3?4:5):[1.2,3,6,10,15][cls];
    const z=key==='bridge'?(cls>=2?5:2.4):(key==='rail'?1.5:0.8);
    linePath(ls.map(([x,y])=>[x,y,h(x,y)+z]),project);
    ctx.strokeStyle=key==='road'?'#65696d':mode==='clean'?(key==='path'?'rgba(240,237,224,.85)':key==='bridge'?'#a8a699':key==='rail'?'#938874':'rgba(92,90,83,.47)'):(paint[key]||'#ece7d5');ctx.lineWidth=Math.max(key==='road'||key==='path'?.24:.70,size*thick);ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke();

   }
  };
  const polyDetail=(rings,project,getZ,fill)=>{
   ctx.beginPath();
   for(const ring of rings){if(ring.length<3)continue;
     ctx.moveTo(...project(...ring[0],getZ(ring[0])));
     for(let i=1;i<ring.length;i++)ctx.lineTo(...project(...ring[i],getZ(ring[i])));
     ctx.closePath();
   }
   ctx.fillStyle=fill;ctx.fill('evenodd');
  };
  const drawSurfaces=(key,project)=>{
   const isBridge=key==='bridge', rows=isBridge?sceneDetail.bridges:sceneDetail.ground;
   for(const row of rows){
    const f=window.KHSceneDetail.surfaceTone(row.category);
    for(const rings of row.polys){
     if(!rings[0]?.length)continue;
     const q=project(...rings[0][0],0);
     if(size>.5&&(q[0]<-500||q[0]>wid+500||q[1]<-500||q[1]>hei+500))continue;
     polyDetail(rings.map(r=>window.KHSceneDetail.densify(r)),project,([x,y])=>isBridge?(Number.isFinite(row.z)?row.z:h(x,y)+4):h(x,y)+window.KHSceneDetail.heights.road,f)
    }
   }
  };
  const drawBridgeDecks=project=>{
   const decks=sceneDetail?.bridgeDecks||[];
   if(!decks.length){drawSurfaces('bridge',project);return;}
   for(const [name,pts,faces] of decks){
    const near=pts.some(p=>{const r=project(...p);return r[0]>-65&&r[1]>-65&&r[0]<wid+65&&r[1]<hei+65});
    if(!near)continue;
    for(const f of faces){const q=f.map(i=>pts[i]);flip(project,q,'#555b5e','#555b5e',.42);}
   }
  };
  const drawMarkings=(project,estimated=false)=>{
   const rows=estimated?(size>=.23?[...(sceneDetail?.crossingGrid?.values()||[])].filter(tile=>{
    const q=project(tile.x,tile.y,h(tile.x,tile.y)),m=size*310+65;
    return q[0]>-m&&q[1]>-m&&q[0]<wid+m&&q[1]<hei+m;
   }).flatMap(tile=>tile.rows):[]):sceneDetail?.markings;
   if(!rows?.length||estimated&&size<.23)return;
   for(const [ink,kind,ring] of rows){
    const q=project(...ring[0],0);
    if(q[0]<-60||q[0]>wid+60||q[1]<-65||q[1]>hei+65)continue;
    polyDetail([ring],project,([x,y])=>h(x,y)+window.KHSceneDetail.heights.marking,ink==='yellow'?'#edc052':'#fbf9f2');
   }
  };
  const drawStreet=(key,project)=>{
   const [_,tint,clean,z]=window.KHSceneDetail.styles[key];
   if(key==='sidewalk'||key==='median'){
    for(const rings of sceneDetail?.streets?.[key]||[]){
     const pt=rings[0]?.[0];if(!pt)continue;
     const q=project(...pt,0);
     if(q[0]<-400||q[1]<-430||q[0]>wid+400||q[1]>hei+430)continue;
     const rr=rings.map(r=>window.KHSceneDetail.densify(r));
     if(T>.06&&size>.34)for(const r of rr)for(let i=0;i<r.length;i++){
      const a=r[i],b=r[(i+1)%r.length],p=h(...a),q=h(...b);
      const road=window.KHSceneDetail.heights.road;
      flip(project,[[...a,p+road],[...b,q+road],[...b,q+z],[...a,p+z]],key==='sidewalk'?'#a99983':'#687c68');
     }
     polyDetail(rr,project,([x,y])=>h(x,y)+z,mode==='clean'?clean:tint);
    }
    return;
   }
   if(size<.31)return;
   const view=[];
   const tiles=sceneDetail?.chunks?.[key]||new Map();
   for(const tile of tiles.values()){
    const q=project(tile.x,tile.y,h(tile.x,tile.y)),m=size*315+45;
    if(q[0]<-m||q[0]>wid+m||q[1]<-m||q[1]>hei+m)continue;
    for(const [x,y,height] of tile.rows){
    const b=h(x,y)+.3,q=project(x,y,b);
    if(q[0]<-30||q[1]<-30||q[0]>wid+30||q[1]>hei+30)continue;
    view.push([depth({x,y}),x,y,b,height]);
    }
   }
   view.sort((a,b)=>b[0]-a[0]);
   for(const [_,x,y,b,height] of view){
    const end=b+(height>0?height:key==='lamp'?7:4.4);
    const q=project(x,y,b),r=project(x,y,end);
    ctx.strokeStyle=mode==='clean'?clean:tint;ctx.lineWidth=Math.max(.66,size*.13);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(...q);ctx.lineTo(...r);ctx.stroke();
    ctx.fillStyle=key==='lamp'?'#d3cbbb':'#503e33';
    ctx.fillRect(r[0]-.60,r[1]-.1,Math.max(1.2,size*.45),Math.max(.8,size*(key==='signal'?.8:.24)));
   }
  };
  const drawLandmarks=(key,project)=>{
   const tris=[];
   for(const g of sceneDetail?.landmarks||[]){
    if((g.layer||'bridge')!==key)continue;
    const c=mode==='night'?'#4c525c':mode==='clean'?'#eee9dc':g.color||'#f7f3e8';
    const r0=project(...g.positions[0]);
    if(r0[0]<-300||r0[0]>wid+300||r0[1]<-300||r0[1]>hei+300)continue;
    for(const f of g.triangles){
     const t=f.map(i=>g.positions[i]);const r=project(...t[0]);
     if(r[0]<-120||r[0]>wid+120||r[1]<-120||r[1]>hei+120)continue;
     const w=(t[0][0]+t[1][0]+t[2][0])/3;
     const yy=(t[0][1]+t[1][1]+t[2][1])/3;
     const z=(t[0][2]+t[1][2]+t[2][2])/3;
     const [a,b,d]=t,p=b.map((v,i)=>v-a[i]),q=d.map((v,i)=>v-a[i]);
     const nx=p[1]*q[2]-p[2]*q[1],ny=p[2]*q[0]-p[0]*q[2],nz=p[0]*q[1]-p[1]*q[0], len=Math.hypot(nx,ny,nz)||1;
     const l=.66+.32*Math.abs((.32*nx-.49*ny+.81*nz)/len);
     const rgb=Number.parseInt(c.substring(1),16),shade='rgb('+[rgb>>16&255,rgb>>8&255,rgb&255].map(v=>Math.round(v*l)).join(',')+')';
     tris.push([depth({x:w,y:yy})-.28*z,t,shade]);
    }
   }
   tris.sort((a,b)=>b[0]-a[0]); for(const [_,t,c] of tris)flip(project,t,c);
  };
  const drawTracks=(project,cl)=>{
   for(const r of rails){
    for(let k=3;k<r.length-2;k+=3){
     const [x,y,z]=r[k],base=project(x,y,h(x,y)),roof=project(x,y,z);
     ctx.strokeStyle=cl?'#9b80a0':'#a7947e';ctx.lineWidth=Math.max(.35,size*1.5);ctx.beginPath();ctx.moveTo(...base);ctx.lineTo(...roof);ctx.stroke();
    }
    for(const [c,t] of cl?[['#725267',9],['#d0a7c6',4]]:[['#82624e',6],['#c3a389',3]]){
     linePath(r,project);ctx.strokeStyle=c;ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=Math.max(.77,size*t);ctx.stroke();
    }
   }
  };
  const dagangGeometry=()=>{
    if(!m.dagang)return null;
    const z=m.dagang.deck_m; const pts=m.dagang.ends.map(([x,y])=>[(x-cx)*sx,(y-cy)*sy]);
    const dx=pts[1][0]-pts[0][0],dy=pts[1][1]-pts[0][1],L=Math.hypot(dx,dy);
    const mx=(pts[0][0]+pts[1][0])/2,my=(pts[0][1]+pts[1][1])/2;
    const D=m.dagang.span_m;
    const bp=(u,v,h)=>[mx+(dx*u-dy*v)/L,my+(dy*u+dx*v)/L,h];
    const edge=[];
    for(let u=-55;u<=55;u+=2.5){let b=2.5+3*Math.pow(Math.cos(u*Math.PI/D),2);edge.push(bp(u,b,z))}
    for(let u=55;u>=-55;u-=2.5){let b=2.5+3*Math.pow(Math.cos(u*Math.PI/D),2);edge.push(bp(u,-b,z))}
    let top=bp(0,2.9,z+m.dagang.tower_m),base=bp(0,0,0);
    const ribs=[[base,top],...[-45,-34,-23,-12,12,23,34,45].map(k=>[top,bp(k,k<0?-2.5:2.5,z+1)])];
    return {ring:edge,z,ribs};
  };
  window.khDagangGeom=dagangGeometry;
  const drawDagang=(project)=>{
    if(sceneDetail?.landmarks.some(x=>(x.layer||'bridge')==='bridge')){if(size>.20)drawLandmarks('bridge',project);else{const basic=dagangGeometry();if(basic)flip(project,basic.ring,'#f9f6eb');}return;}
    const row=dagangGeometry();if(!row)return;
    flip(project,row.ring,'#f9f6eb','#a8a394',.55);
    row.ribs.forEach((line,i)=>{linePath(line,project);ctx.lineWidth=i?Math.max(.32,size*.25):Math.max(.58,size*1.8);ctx.strokeStyle='#f9f6eb';ctx.stroke()});
  };
  const shadeHex=(hex,l)=>'#'+hex.slice(1).match(/../g).map(c=>Math.min(255,Math.round(parseInt(c,16)*l)).toString(16).padStart(2,'0')).join('');
  const useIndex=thematic.use?themeData?.current?.index:null;
  const drawUse=project=>{
   const d=themeData?.current;if(!d)return;
   if(d.image){
    const p=project(-X,Y),r=project(X,Y),b=project(-X,-Y);
    ctx.save();ctx.globalAlpha=.49;ctx.transform((r[0]-p[0])/d.image.width,(r[1]-p[1])/d.image.width,(b[0]-p[0])/d.image.height,(b[1]-p[1])/d.image.height,p[0],p[1]);
    ctx.drawImage(d.image,0,0);ctx.restore();
   }
   for(const o of d.rows||[])polyDetail(o.poly,project,([x,y])=>h(x,y)+.085,o.tint+'a8');
  };
  const drawPlans=project=>{
   const d=themeData?.planning;if(!d)return;
   const inside=[];
   for(const o of d.rows||[]){
    const q=project(o.cx,o.cy,0);
    if(q[0]<-o.span*size-100||q[1]<-o.span*size-120||q[0]>wid+o.span*size+100||q[1]>hei+o.span*size+120)continue;
    inside.push(o);
   }
   inside.sort((a,b)=>depth({x:b.cx,y:b.cy})-depth({x:a.cx,y:a.cy}));
   const rise=24,walls=T>.05&&size*rise*T>=2.4;
   for(const {poly,tint} of inside){
    if(walls)for(const r of poly)for(let k=0;k<r.length;k++){
     const a=r[k],b=r[(k+1)%r.length],za=h(...a)+.49,zb=h(...b)+.49;
     if(a[0]===b[0]&&a[1]===b[1])continue;
     flip(project,[[...a,za],[...b,zb],[...b,zb+rise],[...a,za+rise]],tint+'35');
    }
    polyDetail(poly,project,([x,y])=>h(x,y)+rise+.49,tint+(walls?'19':'32'));
    ctx.strokeStyle=tint+(walls?'a6':'ce');ctx.lineWidth=walls?.9:.78;ctx.lineJoin='round';
    for(const r of poly){
     linePath(r.map(([x,y])=>[x,y,h(x,y)+rise+.49]),project);
     ctx.closePath();ctx.stroke();
    }
   }
  };
  const drawBuildings=(key,project,colored)=>{
   if(!useIndex&&key==='build'&&size<.22){
    const img=districtAtlas(colored?'color':'clean');
    img.onload=nice;
    if(img.complete&&img.naturalWidth){
     ctx.save();const q=project(-X,Y),r=project(X,Y),b=project(-X,-Y);
     ctx.transform((r[0]-q[0])/img.width,(r[1]-q[1])/img.width,(b[0]-q[0])/img.height,(b[1]-q[1])/img.height,q[0],q[1]);
     ctx.drawImage(img,0,0);ctx.restore();
     // Keep the tallest silhouettes above the overview footprint raster.
     const tall=oldBuildings.filter(u=>u.relTop>=35&&u.fid===undefined).sort((a,b)=>depth(b)-depth(a));
     for(const u of tall)flip(project,u.pts.map(([x,y])=>[x,y,u.top]),colored?'#e7ba90':'#f3eee4');
     return;
    }
   }
   if(useIndex||size>=.22||zoom>2) detailedBuildings();
   const use=[];
   for(const u of buildings){
    const landmark=u.fid!==undefined;
    if(key==='facility'&&(!landmark||(pick>=0&&pick<over.facilities.length&&u.fid!==pick)))continue;
    if(key==='build'&&landmark)continue;
    const [px,py]=project(u.x,u.y,u.top);
    if(px<-100||px>wid+100||py<-120||py>hei+100)continue;
    if(size*.8<.12 && u.top-u.z<7 && u.pts.length<5 && !landmark)continue;
    use.push(u);
   }
   const faces=[];
   const cameraDepth=(x,y,z)=>T*(B*x+A*y)-Q*z;
   for(const u of use){
    const landmark=u.fid!==undefined;
    const rs=u.rings||[u.pts];
    const tint=useIndex?(window.KHThemes.buildingTint(useIndex,u)||'#ded7cc'):null;
    const roof=mode==='night'?'#404652':tint?shadeHex(tint,1.09):colored?(landmark?'#ffd09d':'#e7ba90'):'#f3eee4';
    const line=mode==='night'?null:key==='facility'?'#a75435':zoom>3?'#d0c9ba':null;
    if(T>.06)for(let fi=0;fi<rs.length;fi++){
     const ring=rs[fi];
     let area=0;for(let j=0;j<ring.length;j++){const [x,y]=ring[j],[a,b]=ring[(j+1)%ring.length];area+=x*b-a*y;}
     const front=(area>=0?1:-1)*(fi===0?1:-1);
     for(let j=0;j<ring.length;j++){
      const [x,y]=ring[j],[a,b]=ring[(j+1)%ring.length];
      const vx=a-x,vy=b-y;
      if(Math.hypot(vx,vy)<.05||(vy*B-vx*A)*front>=-.0001)continue;
      const side=(.58*vy+.82*vx)*front>=0;
      const tone=mode==='night'?(side?'#242c3a':'#303746'):tint?shadeHex(tint,side?.73:.89):colored?(landmark?(side?'#b55837':'#d46e47'):(side?'#ab805d':'#c49770')):(side?'#a69e90':'#c1b9ac');
      faces.push([cameraDepth((x+a)/2,(y+b)/2,(u.z+u.top)/2),[[x,y,u.z],[a,b,u.z],[a,b,u.top],[x,y,u.top]],tone]);
     }
    }
    faces.push([cameraDepth(u.x,u.y,u.top),null,roof,rs,u.top,line]);
   }
   faces.sort((a,b)=>b[0]-a[0]);
   for(const [_,surface,fill,rs,z,line] of faces){
    if(surface){flip(project,surface,fill);continue;}
    ctx.beginPath();for(const ring of rs){
     ctx.moveTo(...project(...ring[0],z));
     for(let i=1;i<ring.length;i++)ctx.lineTo(...project(...ring[i],z));
     ctx.closePath();
    }
    ctx.fillStyle=fill;ctx.fill('evenodd');
    if(line){ctx.strokeStyle=line;ctx.lineWidth=.46;ctx.stroke();}
   }
  };
  let nightDone=false;
  const drawNight=()=>{nightDone=true;
  if(mode==='night'){
   ctx.fillStyle='rgba(8,15,29,.79)';ctx.fillRect(0,0,wid,hei);
   if(flags.lamp&&sceneDetail?.chunks?.lamp){
    const lit=[], seen=new Set(),project=layerProj('lamp');
    for(const tile of sceneDetail.chunks.lamp.values()){
     const p=project(tile.x,tile.y,h(tile.x,tile.y)),m=size*310+23;
     if(p[0]<-m||p[0]>wid+m||p[1]<-m||p[1]>hei+m)continue;
     for(const [x,y,lampHeight] of tile.rows){
      const land=h(x,y)+.24,q=project(x,y,land),top=project(x,y,land+(lampHeight>0?lampHeight:7));
      if(q[0]<-18||q[0]>wid+18||q[1]<-18||q[1]>hei+18)continue;
      const k=Math.round(q[0]/(size>.40?2.5:6))+':'+Math.round(q[1]/(size>.40?2.5:6));
      if(seen.has(k))continue;seen.add(k);lit.push([q,top,lampHeight]);
     }
    }
    ctx.save();ctx.globalCompositeOperation='screen';
    for(const [q,top,ht] of lit){
     const radius=Math.max(1.9,Math.min(19,size*(ht>0?ht*.76:5)+2.25));
     const grad=ctx.createRadialGradient(q[0],q[1],0,q[0],q[1],radius);
     grad.addColorStop(0,'rgba(224,172,89,.32)');grad.addColorStop(.48,'rgba(226,163,75,.16)');grad.addColorStop(1,'rgba(228,136,44,0)');
     ctx.fillStyle=grad;ctx.beginPath();ctx.ellipse(q[0],q[1],radius,radius*Math.max(.38,Q),0,0,Math.PI*2);ctx.fill();
     if(size>.15){ctx.fillStyle='rgba(255,220,149,.83)';ctx.beginPath();ctx.arc(top[0],top[1],Math.max(.50,Math.min(1.4,size*.44+.5)),0,Math.PI*2);ctx.fill();}
    }
    ctx.restore();
   }
  }
  };
  if(mode==='explode'&&activeLayers.length>1){
   ctx.setLineDash([3,5]);ctx.strokeStyle='#65717b';ctx.lineWidth=.8;
   for(const corner of frame){const a=layerProj(activeLayers[0][0])(...corner), b=layerProj(activeLayers[activeLayers.length-1][0])(...corner);ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke()}
   ctx.setLineDash([]);
  }
  if(thematic.use&&!flags.terrain)drawUse(layerProj('terrain'));
  if(!flags.terrain)drawPopulation(layerProj('terrain'));
  for(const [key] of (mode==='clean'?[['terrain'],['water'],['open'],['park'],['road'],['path'],['sidewalk'],['median'],['marking'],['crosswalk'],['bridge'],['dagang'],['lamp'],['signal'],['rail'],['elevated'],['build'],['facility']].filter(d=>flags[d[0]]||(d[0]==='path'&&flags.road)):activeLayers)){
   const project=layerProj(key);
   if(mode==='explode'&&key!=='terrain'&&sep>3)flip(project,frame,'rgba(49,65,75,.12)','#75808a',.7);
   if(key==='terrain'){drawLand(project);if(thematic.use)drawUse(project);drawPopulation(project);}
   else if(key==='water')drawHydro(project);
   else if(key==='park'||key==='open'){drawParks(key,project);if(key==='open'&&size>.15)drawLandmarks(key,project);}
   else if(key==='road'||key==='bridge'||key==='path'){
    if(key==='bridge'&&sceneDetail?.enabled)drawBridgeDecks(project);else if(key==='road'&&sceneDetail?.enabled){drawNetwork(key,project);drawSurfaces(key,project);}else drawNetwork(key,project);
    if(key==='road'&&mode!=='clean')drawNetwork('path',project);

   }
   else if(key==='dagang')drawDagang(project);
   else if(key==='marking'||key==='crosswalk')drawMarkings(project,key==='crosswalk');
   else if(window.KHSceneDetail.styles[key])drawStreet(key,project);
   else if(key==='rail')drawNetwork(key,project);
   else if(key==='elevated')drawTracks(project,mode!=='clean');
   else {if(mode==='night'&&!nightDone)drawNight();ctx.globalAlpha=metrics?.showPopulation ? .46 : 1;drawBuildings(key,project,mode!=='clean'); if(key==='facility')drawLandmarks(key,project);ctx.globalAlpha=1;}
  }
  if(thematic.plan)drawPlans(layerProj('plan'));
  if(mode==='night'&&!nightDone)drawNight();
  drawTraffic(layerProj('measure'));
  const transit=window.KHTransit;
  seenTransit=[];
  if(transit&&sceneDetail?.transit){
   const proj=layerProj('transport');
   for(const [k,on] of Object.entries(transit.state)){
    if(!on)continue;
    const rows=sceneDetail.transit[k]||[], color=transit.styles[k][1], thin=k==='bus'||k==='bike';
    const seen=new Set();
    for(const [x,y,name] of rows){
     const [u,v]=proj(x,y,h(x,y)+2);
     if(u<0||v<0||u>wid||v>hei)continue;
     const key=Math.round(u/(thin?8:15))+':'+Math.round(v/(thin?8:15));
     if(seen.has(key))continue;seen.add(key);
     const r=thin?3.6:5.2;
     ctx.beginPath();ctx.arc(u,v,r,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();
     ctx.lineWidth=1.25;ctx.strokeStyle='#252e35';ctx.stroke();seenTransit.push([u,v,k,name]);
    }
   }
  }
  if(thematic.use&&themeData?.current){
   const msg='國土利用現況調查｜內政部國土測繪中心';ctx.save();ctx.font='11px system-ui';
   const len=ctx.measureText(msg).width;ctx.fillStyle='rgba(23,30,36,.88)';ctx.fillRect(9,hei-23,len+12,18);
   ctx.fillStyle='#f5f2ea';ctx.fillText(msg,15,hei-10);ctx.restore();
  }

 }
 const nice=()=>{if(!queued){queued=true;requestAnimationFrame(()=>draw())}};
 const bound=(v,a,b)=>Math.min(b,Math.max(a,v));
 const reset=(plan=false)=>{angle=plan?0:.30;pitch=plan?Math.PI/2:.83;zoom=1;ox=oy=focusX=focusY=0;top.setAttribute('aria-pressed',String(plan));nice()};
 document.getElementById('home').onclick=()=>reset();top.onclick=()=>reset(true);
 document.getElementById('plus').onclick=()=>{zoom=bound(zoom*1.35,.65,42);nice()};
 document.getElementById('minus').onclick=()=>{zoom=bound(zoom/1.35,.65,42);nice()};
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=bound(zoom*Math.exp(-e.deltaY*.0018),.65,42);nice()},{passive:false});
 const active=pointerActive;
 const getTransit=()=>window.KHTransit||null;
 let seenTransit=[];
 const hitTransit=(x,y)=>{
  const hit=seenTransit.map(v=>[Math.hypot(v[0]-x,v[1]-y),v]).filter(a=>a[0]<=17).sort((a,b)=>a[0]-b[0])[0];
  if(hit){const [u,v,k,name]=hit[1];getTransit()?.display(k,name,[u,v]);}
  else {getTransit()?.display('',null);setMeasureTap(x,y);}
 };
 getTransit()?.hook(()=>nice());
 const analysisPanel=document.getElementById('analysis-panel');if(analysisPanel&&window.KHAnalytics)analysisPanel.hidden=false;
 analysisPanel?.addEventListener('toggle',()=>{if(analysisPanel.open)for(const id of ['transit-panel','layers-panel','exports-panel'])document.getElementById(id).open=false;});
 window.KHAnalytics?.mount({onChange:()=>{const p=document.getElementById('measure-tip');if(p)p.hidden=true;nice();}});
 let tapped=null;
 canvas.addEventListener('pointerdown',e=>{tapped=[e.clientX,e.clientY,performance.now(),e.pointerId];},{passive:true});
 canvas.addEventListener('pointerup',e=>{if(tapped&&tapped[3]===e.pointerId&&Math.hypot(e.clientX-tapped[0],e.clientY-tapped[1])<7&&performance.now()-tapped[2]<450)hitTransit(e.clientX,e.clientY);tapped=null;},{passive:true});
 canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);active.set(e.pointerId,[e.clientX,e.clientY]);canvas.style.cursor='grabbing'});
 canvas.addEventListener('pointermove',e=>{
  const before=active.get(e.pointerId);if(!before)return;
  const other=Array.from(active).find(([k])=>k!==e.pointerId)?.[1];
  const dx=e.clientX-before[0],dy=e.clientY-before[1];
  if(other){
   const d=Math.hypot(before[0]-other[0],before[1]-other[1]),n=Math.hypot(e.clientX-other[0],e.clientY-other[1]);
   if(d>4)zoom=bound(zoom*n/d,.65,42);
   ox+=dx/2;oy+=dy/2;
  }else if(e.shiftKey){ox+=dx;oy+=dy}else{
   angle+=dx*.007;pitch=bound(pitch+dy*.006,.33,Math.PI/2);top.setAttribute('aria-pressed','false');
  }
  active.set(e.pointerId,[e.clientX,e.clientY]);nice();
 });
 for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{active.delete(e.pointerId);if(!active.size){canvas.style.cursor='grab';nice();}});
 window.addEventListener('resize',nice);reset();status.hidden=true;
 const panel=document.getElementById('layers-panel'),list=document.getElementById('layers-list'),choose=document.getElementById('facility-select');
 const gapui=document.getElementById('gap-ui'),slider=document.getElementById('gap');
 list.replaceChildren();choose.replaceChildren(new Option('全部',''));
 const siteTargets=[...over.facilities];
 if(m.dagang){
  const [u,v]=m.dagang.ends;siteTargets.push({name:'大港橋',x:((u[0]+v[0])/2-cx)*sx,y:((u[1]+v[1])/2-cy)*sy,detail:true});
 }
 siteTargets.push({name:'中央公園西側街道',x:(120.30005-cx)*sx,y:(22.62435-cy)*sy,detail:true});
 siteTargets.forEach((f,i)=>choose.append(new Option(f.name,String(i))));
 defs.forEach(([id,label,color])=>{
   const l=document.createElement('label'),input=document.createElement('input'), sw=document.createElement('i');input.type='checkbox';input.checked=flags[id];input.dataset.layer=id;sw.style.setProperty('--ink',color);
   l.append(input,sw,label);list.append(l);input.onchange=()=>{flags[id]=input.checked;if(id==='terrain')window.KHUI?.terrain(input.checked,false);nice()};
 });
 window.KHUI?.hook(on=>{flags.terrain=on;const pick=list.querySelector('[data-layer=terrain]');if(pick)pick.checked=on;nice()});
 slider.oninput=()=>{gap=Number(slider.value);nice()};
 choose.onchange=()=>{pick=choose.value===''?-1:Number(choose.value);if(pick===-1){reset();return}const f=siteTargets[pick];focusX=f.x;focusY=f.y;ox=oy=0;zoom=f.detail?(mode==='explode'?4.1:27):(mode==='explode'?2.1:5.5);if(f.detail&&mode!=='explode'){angle=-.58;pitch=.64;}nice()};
 const setMode=value=>{
  const prev=mode;mode=value;
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  panel.hidden=false;gapui.hidden=mode!=='explode';
  if(prev!==value&&(prev==='explode'||value==='explode')){reset();pick=-1;choose.value='';}
  if(mode==='explode')panel.open=false;
  nice();
 };
 document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
 const ep=document.getElementById('exports-panel'),estat=document.getElementById('export-status');
 panel.querySelector('summary').onclick=()=>{if(!panel.open){ep.open=false;document.getElementById('transit-panel').open=false;}};
 ep.querySelector('summary').onclick=()=>{if(!ep.open){panel.open=false;document.getElementById('transit-panel').open=false;}};
 const high=document.getElementById('restore-native');
 if(window.KH_FROM_NATIVE){high.hidden=false;high.onclick=()=>location.reload();}
 ep.hidden=false;let exporting=false;
 const showStatus=s=>{estat.hidden=!s;estat.textContent=s||'';};
 async function exportImage(plan){
   if(exporting)return;if(!Object.values(flags).some(Boolean)){showStatus('請至少保留一個圖層');return;}exporting=true;showStatus('產生圖面…');
   const old=[mode,angle,pitch,zoom,ox,oy,focusX,focusY];
   try{
    if(plan){if(mode==='explode')mode='color';angle=0;pitch=Math.PI/2;zoom=1;ox=oy=focusX=focusY=0;}
    const edge=Math.max(host.clientWidth,host.clientHeight), scale=3200/edge;
    draw(scale,true);
    const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));
    if(!blob)throw Error('無法輸出 PNG');
    window.KHExport.file(blob,plan?'高雄市區_平面圖.png':'高雄市區_目前視角.png');
    showStatus('PNG 已匯出');
   }catch(e){showStatus(e.message)}finally{[mode,angle,pitch,zoom,ox,oy,focusX,focusY]=old;exporting=false;nice();}
 }
 document.getElementById('export-png').onclick=()=>exportImage(false);
 document.getElementById('export-plan').onclick=()=>exportImage(true);
 document.getElementById('export-model').onclick=()=>{
   if(exporting)return;exporting=true;showStatus('產生所選模型…');
   setTimeout(async()=>{
     try{const flat=document.getElementById('export-flat').checked;
       const selected={...flags}, exportBuildings=(selected.build||selected.facility)?await window.KHDistrict.load():[];
       const details=await window.KHSceneDetail.layers();
       const themes={
        current:thematic.use?themeData?.current:null,
        planning:thematic.plan?themeData?.planning:null
       };
       const blob=window.KHExport.createDae({flags:selected,buildings:exportBuildings,over,details,h,X,Y,arches:{rail:rails,dagang:window.khDagangGeom?.()},themes,flat});
       window.KHExport.file(blob,flat?'高雄市區_平地所選模型.dae':'高雄市區_所選模型.dae');showStatus('模型已匯出');
     }catch(e){showStatus(e.message)}finally{exporting=false}
   },30);
 };
 setMode(window.KH_PENDING_MODE||'clean');
 if(state){
  focusX=bound(state.x,-X,X);focusY=bound(state.y,-Y,Y);zoom=bound(state.zoom,1,42);
  if(state.pitch) pitch=state.pitch;
  nice();
 }
 for(const [key,f] of [['use','current'],['plan','planning']]){
  const btn=document.getElementById('theme-'+key);
  if(!btn)continue;
  btn.hidden=false;
  btn.onclick=async()=>{
   if(thematic[key]){thematic[key]=false;btn.setAttribute('aria-pressed','false');window.KHThemes.legend(thematic,themeData);nice();return;}
   btn.disabled=true;btn.setAttribute('aria-busy','true');
   try{
    themeData=await window.KHThemes.load();
    if(!themeData[f])throw Error(key==='use'?'現況圖層載入失敗':'都市計畫圖層載入失敗');
    thematic[key]=true;btn.setAttribute('aria-pressed','true');window.KHThemes.legend(thematic,themeData);nice();
   }catch(err){window.KHThemes.error(err.message)}finally{btn.disabled=false;btn.removeAttribute('aria-busy');}
  };
  if(themeState===key)void btn.onclick();
 }
 if(window.KH_OPEN_PANEL){document.getElementById(window.KH_OPEN_PANEL).open=true;window.KH_OPEN_PANEL=null;}
 window.KH_VIEW={phase:'ready-canvas',buildings:buildings.length,rail:rails.length,mode:()=>mode,features:Object.fromEntries(Object.entries(over).map(([k,v])=>[k,v.length]))};
};
