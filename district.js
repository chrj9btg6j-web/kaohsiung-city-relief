'use strict';
(()=>{
let pending;
function load(){
 if(pending)return pending;
 pending=fetch('district-buildings.bin').then(async r=>{
  if(!r.ok)throw Error('房屋圖層下載失敗');
  const data=await r.arrayBuffer(), v=new DataView(data);
  if(v.getUint32(0,false)!==0x4b484232)throw Error('房屋圖層格式異常');
  let j=8;const rows=[], num=v.getUint32(4,true);
  for(let i=0;i<num;i++){
   const relTop=v.getInt16(j,true)*.1,relBase=v.getInt16(j+2,true)*.1,source=v.getUint8(j+4), idx=v.getUint8(j+5), ringCt=v.getUint8(j+6);j+=7;
   const rings=[];let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
   for(let k=0;k<ringCt;k++){
    const len=v.getUint16(j,true);j+=2;
    const ring=[];for(let ni=0;ni<len;ni++){
     const x=v.getInt16(j,true)*.25,y=v.getInt16(j+2,true)*.25;
     if(k===0){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
     ring.push([x,y]);j+=4;
    }
    rings.push(ring);
   }
   if(rings.length&&rings[0].length>=3)rows.push({pts:rings[0],rings,x:(x0+x1)/2,y:(y0+y1)/2,fid:idx===255?undefined:idx,source,relTop,relBase});
  }
  if(j!==v.byteLength)throw Error('房屋圖層不完整');
  return rows;
 }).catch(e=>{pending=null;throw e});
 return pending;
}
const image=(name)=>{const i=new Image();i.src=name;return i};
const atlas={clean:image('district-clean.webp'),color:null};
const more=(url)=>fetch(url).then(r=>{if(!r.ok)throw Error(url+': '+r.status);return r.json()});
const lazies={};
window.KHDistrict={load,atlas:(key)=>atlas[key]??(atlas[key]=image('district-'+key+'.webp')),data:key=>(lazies[key]??=more(key))};
})();
