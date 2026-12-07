'use strict';
(()=>{
const styles={
 bike:['YouBike','#efd16e','單車'], bus:['公車站','#6bd3ad','公車'], mrt:['捷運站','#f69591','捷運'],
 lrt:['輕軌站','#a5aaf3','輕軌'], rail:['臺鐵站','#f1aa72','臺鐵']
};
const state=Object.fromEntries(Object.keys(styles).map(k=>[k,false]));let ready,initialized=false;const observers=new Set();const observations=k=>{for(const fn of observers)fn(k,state[k]);};
function load(){return ready ||= fetch('transit.json').then(r=>{if(!r.ok)throw Error('交通圖層讀取失敗');return r.json()}).catch(e=>{ready=null;throw e})}
function display(k,title,position){
 const p=document.getElementById('transit-tip');if(!p)return;
 p.hidden=!title;if(!title)return;
 p.replaceChildren();const titleNode=document.createElement('strong'),label=document.createElement('small');
 titleNode.textContent=title;label.textContent=styles[k][2];p.append(label,titleNode);
 if(position){const [x,y]=position;p.style.setProperty('--point-x',Math.max(94,Math.min(innerWidth-94,x))+'px');p.style.setProperty('--point-y',Math.max(166,y)+'px');}
 else{p.style.setProperty('--point-x','50%');p.style.setProperty('--point-y','170px');}
}
function hook(fn){
 observers.add(fn);
 const panel=document.getElementById('transit-panel');
 if(!initialized&&panel){
  initialized=true;
  panel.hidden=false;
  const list=document.getElementById('transit-list');
  const inputs=new Map();
  for(const [k,[label,col]] of Object.entries(styles)){
   const l=document.createElement('label'),ck=document.createElement('input'),dot=document.createElement('i'),count=document.createElement('span');
   ck.type='checkbox';ck.dataset.transit=k;ck.checked=state[k];dot.style.background=col;count.className='transit-count';
   l.append(ck,dot,document.createTextNode(label),count);list.append(l);inputs.set(k,[ck,count]);
   ck.onchange=()=>{state[k]=ck.checked;display(k,null);observations(k);};
  }
  panel.addEventListener('toggle',()=>{
   if(!panel.open)return;
   for(const id of ['exports-panel','layers-panel','analysis-panel'])document.getElementById(id).open=false;
   load().then(d=>{
    for(const [k,[ck,c]] of inputs){const n=d[k]?.length||0;c.textContent=String(n);ck.disabled=!n;}
   }).catch(console.error);
  });
 }
 return ()=>{observers.delete(fn)};
}
window.KHTransit={load,hook,state,styles,display};
})();
