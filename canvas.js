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
 function h(x,y){const col=Math.max(0,Math.min(hc-1,Math.round((x+X)/(2*X)*(hc-1)))),row=Math.max(0,Math.min(hr-1,Math.round((Y-y)/(2*Y)*(hr-1))));return a[row*hc+col]/10}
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
 let sceneDetail=null;
 window.KHSceneDetail.layers().then(x=>{sceneDetail=x;nice()});
 let angle=.30,pitch=.83,zoom=1,ox=0,oy=0,queued=false,mode='clean',gap=64,pick=-1,focusX=0,focusY=0;
 const defs=[['terrain','地形','#bdc3a3'],['water','水體','#76a2b8'],['park','公園','#70a080'],['open','開放空間','#b1ba85'],['road','道路','#4f6c7f'],['marking','路口標線','#e6d7a7'],['bridge','道路橋梁','#859eb7'],['rail','平面輕軌／鐵道','#ba93ae'],['elevated','高架捷運／輕軌','#dc9a72'],['build','一般房屋','#d2a16e'],['facility','知名設施','#ed8054']];
 const flags=Object.fromEntries(defs.map(d=>[d[0],true])), paint={park:'#70a080',open:'#b1ba85',road:'#5f7989',bridge:'#7697b0',rail:'#976d8c'};
 const topo=document.createElement('canvas');topo.width=raster.width;topo.height=raster.height;
 const tc=topo.getContext('2d',{willReadFrequently:true});tc.drawImage(raster,0,0);
 const land=tc.getImageData(0,0,raster.width,raster.height).data;
 const shade=(x,y,l=1)=>{
   const i=(Math.max(0,Math.min(raster.height-1,Math.round((Y-y)/(2*Y)*raster.height)))*raster.width+Math.max(0,Math.min(raster.width-1,Math.round((x+X)/(2*X)*raster.width))))*4;
   return 'rgb('+[land[i],land[i+1],land[i+2]].map(c=>Math.min(255,Math.round(c*l))).join(',')+')';
 };
 const flatWaterMask=new Path2D();
 for(const rr of over.water||[])for(const r of rr){
   if(!r.length)continue; const pixel=([x,y])=>[(x+X)/(2*X)*raster.width,(Y-y)/(2*Y)*raster.height];
   flatWaterMask.moveTo(...pixel(r[0]));for(const q of r.slice(1))flatWaterMask.lineTo(...pixel(q));flatWaterMask.closePath();
 }
 const bufferLand=document.createElement('canvas');bufferLand.width=raster.width;bufferLand.height=raster.height;
 const ld=bufferLand.getContext('2d');ld.drawImage(raster,0,0);ld.fillStyle='#d4d1c4';ld.fill(flatWaterMask,'nonzero');
 const hills=[];
 for(let j=0;j<103;j++)for(let i=0;i<75;i++){
    const x=-X+i*2*X/75,x1=x+2*X/75,y=-Y+j*2*Y/103,y1=y+2*Y/103;
    const p=[[x,y,Math.max(0,h(x,y))],[x1,y,Math.max(0,h(x1,y))],[x1,y1,Math.max(0,h(x1,y1))],[x,y1,Math.max(0,h(x,y1))]];
    if(p.every(v=>v[2]<18))continue;
    const mx=(x+x1)/2,my=(y+y1)/2;hills.push({p,x:mx,y:my,c:shade(mx,my)});
 }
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
  const dpr=multiplier||Math.min(1.6,devicePixelRatio||1);if(canvas.width!==Math.round(wid*dpr)||canvas.height!==Math.round(hei*dpr)){canvas.width=Math.round(wid*dpr);canvas.height=Math.round(hei*dpr)}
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
   ctx.drawImage(bufferLand,0,0);ctx.restore();
   hills.sort((a,b)=>depth(b)-depth(a));
   for(const {p,c} of hills)flip(project,p,c,c,.55);
  };
  const linePath=(points,project)=>{
   ctx.beginPath();ctx.moveTo(...project(...points[0]));
   for(let i=1;i<points.length;i++)ctx.lineTo(...project(...points[i]));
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
    if(key==='path'&&zoom<1.8)continue; const thick=key==='rail'?(cls===3?4:5):[1.2,3,6,10,15][cls];
    const z=key==='bridge'?(cls>=2?5:2.4):(key==='rail'?1.5:0.8);
    linePath(ls.map(([x,y])=>[x,y,h(x,y)+z]),project);
    ctx.strokeStyle=mode==='clean'?(key==='path'?'rgba(240,237,224,.85)':key==='bridge'?'#a8a699':key==='rail'?'#938874':'rgba(92,90,83,.47)'):(paint[key]||'#ece7d5');ctx.lineWidth=Math.max(key==='road'||key==='path'?.24:.70,size*thick);ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke();
    if(key==='road'&&cls>=3&&size>.22){ctx.strokeStyle=mode==='clean'?'rgba(222,215,201,.77)':'#a9afa8';ctx.lineWidth=Math.max(.35,size*(thick-3));ctx.stroke();}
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
    const f=window.KHSceneDetail.surfaceTone(row.category,mode!=='clean');
    for(const rings of row.polys){
     if(!rings[0]?.length)continue;
     const q=project(...rings[0][0],0);
     if(size>.5&&(q[0]<-500||q[0]>wid+500||q[1]<-500||q[1]>hei+500))continue;
     polyDetail(rings,project,([x,y])=>isBridge&&Number.isFinite(row.z)?Math.max(h(x,y)+2,row.z):h(x,y)+.23,f)
    }
   }
  };
  const drawMarkings=project=>{
   if(!sceneDetail?.markings.length)return;
   for(const [ink,kind,ring] of sceneDetail.markings)polyDetail([ring],project,([x,y])=>h(x,y)+.38,ink==='yellow'?'#e7b452':'#f9f7ef');
  };
  const drawLandmarks=(key,project)=>{
   const tris=[];
   for(const g of sceneDetail?.landmarks||[]){
    if((g.layer||'bridge')!==key)continue;
    const c=mode==='clean'?'#eee9dc':g.color||'#f7f3e8';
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
  const drawBuildings=(key,project,colored)=>{
   if(key==='build'&&size<.22){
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
   if(size>=.22||zoom>2) detailedBuildings();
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
   use.sort((a,b)=>depth(b)-depth(a));
   for(const u of use){
    const landmark=u.fid!==undefined;
    const r=u.pts;
    if(T>.06)for(let j=0;j<r.length;j++){
     const [x,y]=r[j],[a,b]=r[(j+1)%r.length];
     if(Math.abs(a-x)+Math.abs(b-y)<2)continue;
     const side=(B*(a-x)+A*(b-y))>0;
     const tone=colored?(landmark?(side?'#b55837':'#d46e47'):(side?'#ab805d':'#c49770')):(side?'#a69e90':'#bfb6a7');
     flip(project,[[x,y,u.z],[a,b,u.z],[a,b,u.top],[x,y,u.top]],tone);
    }
    const roof=colored?(landmark?'#ffd09d':'#e7ba90'):'#f3eee4', line=key==='facility'?'#a75435':zoom>3?'#d7cfc0':null;
    if(u.rings?.length>1){
     ctx.beginPath();for(const ring of u.rings){ctx.moveTo(...project(...ring[0],u.top));for(let i=1;i<ring.length;i++)ctx.lineTo(...project(...ring[i],u.top));ctx.closePath();}
     ctx.fillStyle=roof;ctx.fill('evenodd');if(line){ctx.strokeStyle=line;ctx.lineWidth=.45;ctx.stroke();}
    } else flip(project,r.map(([x,y])=>[x,y,u.top]),roof,line,.52);
   }
  };
  if(mode==='explode'&&activeLayers.length>1){
   ctx.setLineDash([3,5]);ctx.strokeStyle='#65717b';ctx.lineWidth=.8;
   for(const corner of frame){const a=layerProj(activeLayers[0][0])(...corner), b=layerProj(activeLayers[activeLayers.length-1][0])(...corner);ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke()}
   ctx.setLineDash([]);
  }
  for(const [key] of (mode==='clean'?[['terrain'],['water'],['open'],['park'],['road'],['path'],['marking'],['bridge'],['rail'],['elevated'],['build'],['facility']].filter(d=>flags[d[0]]||(d[0]==='path'&&flags.road)):activeLayers)){
   const project=layerProj(key);
   if(mode==='explode'&&key!=='terrain'&&sep>3)flip(project,frame,'rgba(49,65,75,.12)','#75808a',.7);
   if(key==='terrain')drawLand(project);
   else if(key==='park'||key==='open'||key==='water'){drawParks(key,project);if(key==='open'&&size>.15)drawLandmarks(key,project);}
   else if(key==='road'||key==='bridge'||key==='path'){
    if(key!=='path'&&sceneDetail?.enabled)drawSurfaces(key,project);else drawNetwork(key,project);
    if(key==='road'&&mode!=='clean')drawNetwork('path',project);
    if(key==='bridge')drawDagang(project);
   }
   else if(key==='marking')drawMarkings(project);
   else if(key==='rail')drawNetwork(key,project);
   else if(key==='elevated')drawTracks(project,mode!=='clean');
   else {drawBuildings(key,project,mode!=='clean'); if(key==='facility')drawLandmarks(key,project);}
  }

 }
 const nice=()=>{if(!queued){queued=true;requestAnimationFrame(()=>draw())}};
 const bound=(v,a,b)=>Math.min(b,Math.max(a,v));
 const reset=(plan=false)=>{angle=plan?0:.30;pitch=plan?Math.PI/2:.83;zoom=1;ox=oy=focusX=focusY=0;top.setAttribute('aria-pressed',String(plan));nice()};
 document.getElementById('home').onclick=()=>reset();top.onclick=()=>reset(true);
 document.getElementById('plus').onclick=()=>{zoom=bound(zoom*1.35,.65,42);nice()};
 document.getElementById('minus').onclick=()=>{zoom=bound(zoom/1.35,.65,42);nice()};
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=bound(zoom*Math.exp(-e.deltaY*.0018),.65,42);nice()},{passive:false});
 const active=new Map();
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
 for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{active.delete(e.pointerId);if(!active.size)canvas.style.cursor='grab'});
 window.addEventListener('resize',nice);reset();status.hidden=true;
 const panel=document.getElementById('layers-panel'),list=document.getElementById('layers-list'),choose=document.getElementById('facility-select');
 const gapui=document.getElementById('gap-ui'),slider=document.getElementById('gap');
 list.replaceChildren();choose.replaceChildren(new Option('全部',''));
 const siteTargets=[...over.facilities];
 if(m.dagang){
  const [u,v]=m.dagang.ends;siteTargets.push({name:'大港橋',x:((u[0]+v[0])/2-cx)*sx,y:((u[1]+v[1])/2-cy)*sy,detail:true});
 }
 siteTargets.forEach((f,i)=>choose.append(new Option(f.name,String(i))));
 defs.forEach(([id,label,color])=>{
   const l=document.createElement('label'),input=document.createElement('input'), sw=document.createElement('i');input.type='checkbox';input.checked=flags[id];input.dataset.layer=id;sw.style.setProperty('--ink',color);
   l.append(input,sw,label);list.append(l);input.onchange=()=>{flags[id]=input.checked;nice()};
 });
 slider.oninput=()=>{gap=Number(slider.value);nice()};
 choose.onchange=()=>{pick=choose.value===''?-1:Number(choose.value);if(pick===-1){reset();return}const f=siteTargets[pick];focusX=f.x;focusY=f.y;ox=oy=0;zoom=f.detail?(mode==='explode'?4.1:27):(mode==='explode'?2.1:5.5);if(f.detail&&mode!=='explode'){angle=-.58;pitch=.64;}nice()};
 const setMode=value=>{
  const prev=mode;mode=value;
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  panel.hidden=false;gapui.hidden=mode!=='explode';
  if(prev!==value){reset();pick=-1;choose.value='';}
  if(mode==='explode')panel.open=false;
  nice();
 };
 document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
 const ep=document.getElementById('exports-panel'),estat=document.getElementById('export-status');
 panel.querySelector('summary').onclick=()=>{if(!panel.open)ep.open=false;};
 ep.querySelector('summary').onclick=()=>{if(!ep.open)panel.open=false;};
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
       const blob=window.KHExport.createDae({flags:selected,buildings:exportBuildings,over,details,h,X,Y,arches:{rail:rails,dagang:window.khDagangGeom?.()},flat});
       window.KHExport.file(blob,flat?'高雄市區_平地所選模型.dae':'高雄市區_所選模型.dae');showStatus('模型已匯出');
     }catch(e){showStatus(e.message)}finally{exporting=false}
   },30);
 };
 setMode(window.KH_PENDING_MODE||'clean');
 if(window.KH_OPEN_PANEL){document.getElementById(window.KH_OPEN_PANEL).open=true;window.KH_OPEN_PANEL=null;}
 window.KH_VIEW={phase:'ready-canvas',buildings:buildings.length,rail:rails.length,mode:()=>mode,features:Object.fromEntries(Object.entries(over).map(([k,v])=>[k,v.length]))};
};
