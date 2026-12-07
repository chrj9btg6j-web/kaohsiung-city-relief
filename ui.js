'use strict';
(()=>{
const main=document.querySelector('main'),eye=document.getElementById('hide-ui'),earth=document.getElementById('toggle-terrain');
const open='<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>';
const closed='<path d="M3 10c2 3 5 4.5 9 4.5S19 13 21 10M6 13.3l-1.3 2M12 14.5V17m6-3.7 1.3 2"/>';
let hidden=false,on=true,handler;
function setHide(value){
 hidden=value;main.classList.toggle('hidden-controls',hidden);
 eye.setAttribute('aria-pressed',String(hidden));
 eye.setAttribute('aria-label',hidden?'顯示操作介面':'隱藏操作介面');
 eye.title=hidden?'顯示操作介面（H）':'隱藏操作介面（H）';
 eye.querySelector('svg').innerHTML=hidden?closed:open;
 if(hidden){
  for(const e of main.querySelectorAll('details[open]'))e.open=false;
  document.getElementById('transit-tip').hidden=true;
  const m=document.getElementById('measure-tip');if(m)m.hidden=true;
 }
}
function terrain(value,notify=true){
 on=value;const next=on?'切換平面底':'切換起伏地形';earth.setAttribute('aria-pressed',String(on));earth.setAttribute('aria-label',next);earth.title=next+'（T）';earth.querySelector('span').textContent=on?'地形':'平面底';
 if(notify)handler?.(on);
}
eye.onclick=()=>setHide(!hidden);earth.onclick=()=>terrain(!on);
window.addEventListener('keydown',e=>{
 if(e.metaKey||e.ctrlKey||e.altKey||e.repeat||e.target?.matches('input,select,textarea,[contenteditable]'))return;
 if(e.key.toLowerCase()==='h')setHide(!hidden);
 if(e.key.toLowerCase()==='t')terrain(!on);
});
window.KHUI={terrain,terrainOn:()=>on,hook:fn=>{handler=fn;fn(on);}};
})();
