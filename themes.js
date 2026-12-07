'use strict';
(()=>{
let pending;
async function load(){
 if(!pending)pending=(async()=>{
  const m=await fetch('themes.json').then(x=>{if(!x.ok)throw Error('用地圖層下載失敗');return x.json()});
  const build=async(d)=>{
   if(!d)return null;
   const rows=(d.rows||[]).map(([id,poly])=>{
    const ring=poly[0];let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
    for(const [x,y] of ring){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
    return {id,poly,tint:d.legend[id][1],x0,x1,y0,y1,cx:(x0+x1)/2,cy:(y0+y1)/2,span:Math.max(x1-x0,y1-y0)};
   });
   let image,cells;
   if(d.image){
    image=new Image();
    if(d.crossorigin)image.crossOrigin='anonymous';
    image.src=d.image;await image.decode();
    const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
    if(d.sample!==false)try{cells=ctx.getImageData(0,0,image.width,image.height).data;}catch(e){console.warn('Current map palette is unavailable',e);}
   }
   const cell=80,g=new Map(),key=(x,y)=>x+':'+y;
   const pointIn=(x,y,r)=>{let yes=false;for(let i=0,j=r.length-1;i<r.length;j=i++){
    const [a,b]=r[i],[c,d]=r[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)yes=!yes;
   }return yes};
   if(d.index!==false)for(const o of rows)for(let x=Math.floor(o.x0/cell);x<=Math.floor(o.x1/cell);x++)for(let y=Math.floor(o.y0/cell);y<=Math.floor(o.y1/cell);y++){
    const k=key(x,y);if(!g.has(k))g.set(k,[]);g.get(k).push(o);
   }
   const tintCache=new Map(), eligible=new Set(d.legend.filter(r=>r[2]!==false).map(r=>r[1].toLowerCase()));
   function sample(x,y){
    for(const o of g.get(key(Math.floor(x/cell),Math.floor(y/cell)))||[]){
     if(x<o.x0||x>o.x1||y<o.y0||y>o.y1)continue;
     if(pointIn(x,y,o.poly[0])&&!o.poly.slice(1).some(r=>pointIn(x,y,r)))return o.tint;
    }
    if(cells){
     const [X,Y]=m.frame,px=Math.floor((x+X)/(2*X)*image.width),py=Math.floor((Y-y)/(2*Y)*image.height);
     if(px<0||py<0||px>=image.width||py>=image.height)return null;
     const colors=new Map();
     for(const [dx,dy] of [[0,0],[-1,0],[1,0],[0,-1],[0,1]]){
      if(px+dx<0||px+dx>=image.width||py+dy<0||py+dy>=image.height)continue;
      const i=((py+dy)*image.width+px+dx)*4;if(cells[i+3]<220)continue;
      const c='#'+[cells[i],cells[i+1],cells[i+2]].map(v=>v.toString(16).padStart(2,'0')).join('');
      colors.set(c,(colors.get(c)||0)+1);
     }
     const compatible=[...colors].map(([c,n])=>[d.sourceColors?.[c]||c,n]).filter(([c])=>eligible.has(c)).sort((a,b)=>b[1]-a[1]);
     if(compatible[0]?.[1]>=2)return compatible[0][0];
    }
    return null;
   }
   const index=(x,y)=>{
    if(!cells)return sample(x,y);
    const [X,Y]=m.frame;
    const px=Math.floor((x+X)/(2*X)*image.width),py=Math.floor((Y-y)/(2*Y)*image.height),k=py*image.width+px;
    if(px<0||py<0||px>=image.width||py>=image.height)return null;
    if(tintCache.has(k))return tintCache.get(k);
    const v=sample(x,y);tintCache.set(k,v);return v;
   };
   return {rows,image,index,legend:d.legend,year:d.year};
  };
  const res=await Promise.allSettled([build(m.current),build(m.planning)]);
  return {current:res[0].value,planning:res[1].value};
 })().catch(e=>{pending=null;throw e});
 return pending;
}
function legend(state,data){
 const box=document.getElementById('theme-legend');box.replaceChildren();
 for(const [active,info,title] of [[state.use,data?.current,'現況利用'],[state.plan,data?.planning,'都市計畫']]){
  if(!active||!info)continue;
  const group=document.createElement('details');group.className='theme-group';
  const t=document.createElement('summary');t.textContent=title+(info.year?' · '+info.year:'');group.append(t);
  const grid=document.createElement('div');grid.className='theme-swatches';
  for(const [label,color] of info.legend){
   const r=document.createElement('span'),d=document.createElement('i');d.style.backgroundColor=color;r.append(d,document.createTextNode(label));grid.append(r);
  }
  group.append(grid);
  if(info===data.current){
   const a=document.createElement('a');a.target='_blank';a.rel='noopener';a.textContent='國土測繪中心｜現況地面圖例';a.href='https://maps.nlsc.gov.tw/pro/get_map_message.jsp';
   group.append(a);
  }
  box.append(group);
 }
 box.hidden=!box.childElementCount;
}
function error(msg){
 const box=document.getElementById('theme-legend');box.textContent=msg;box.hidden=false;
}
function buildingTint(index,u){
 const r=u.pts,rs=u.rings||[r];if(!r?.length)return index(u.x,u.y);
 const inside=(x,y,P)=>{let yes=false;for(let i=0,j=P.length-1;i<P.length;j=i++){
  const [a,b]=P[i],[c,d]=P[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)yes=!yes;
 }return yes};
 if(Object.hasOwn(u,'useTint'))return u.useTint;
 const pool=[[u.x,u.y]];
 const mid=[r.reduce((a,p)=>a+p[0],0)/r.length,r.reduce((a,p)=>a+p[1],0)/r.length];
 pool.push(mid);
 for(const k of [0,.25,.50,.75]){
  const a=r[Math.min(r.length-1,Math.floor(k*r.length))];
  pool.push([.32*a[0]+.68*mid[0],.32*a[1]+.68*mid[1]]);
 }
 const votes=new Map();let n=0;
 for(const [x,y] of pool)if(inside(x,y,r)&&!rs.slice(1).some(p=>inside(x,y,p))){
  const v=index(x,y);if(v){votes.set(v,(votes.get(v)||0)+1);n++;}
 }
 const a=[...votes].sort((a,b)=>b[1]-a[1]);
 return u.useTint=(a[0]&&a[0][1]>n/2?a[0][0]:null);
}
window.KHThemes={load,legend,error,buildingTint};
})();
