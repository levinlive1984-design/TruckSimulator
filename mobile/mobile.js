(function(g){'use strict';
let installed=false,releaseAll=()=>{};g.TruckMobileDrive={install({setInput,startAudio,blocked}){if(installed)return;installed=true;const owners=new Map();
function sync(button){const down=[...owners.values()].includes(button);setInput(button.dataset.key,down);button.classList.toggle('pressed',down)}
function begin(id,button){if(owners.has(id)||blocked())return;owners.set(id,button);sync(button);startAudio()}
function end(id){const button=owners.get(id);if(!button)return;owners.delete(id);sync(button)}
releaseAll=()=>{for(const id of [...owners.keys()])end(id)};
const noDefault=e=>{if(e.cancelable)e.preventDefault()};
for(const button of document.querySelectorAll('.touch [data-key]')){
 for(const type of ['contextmenu','selectstart','dragstart'])button.addEventListener(type,noDefault);
 button.addEventListener('touchstart',e=>{noDefault(e);const sel=g.getSelection?.();if(sel?.anchorNode&&button.contains(sel.anchorNode))sel.removeAllRanges();for(const t of e.changedTouches)begin('t'+t.identifier,button)},{passive:false});
 button.addEventListener('touchmove',noDefault,{passive:false});
 button.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'||e.button!==0)return;noDefault(e);if(blocked())return;begin('p'+e.pointerId,button);try{button.setPointerCapture(e.pointerId)}catch{}});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,e=>end('p'+e.pointerId));
}
for(const type of ['touchend','touchcancel'])document.addEventListener(type,e=>{let owned=false;for(const t of e.changedTouches){const id='t'+t.identifier;if(owners.has(id)){owned=true;end(id)}}if(owned)noDefault(e)},{capture:true,passive:false});
g.addEventListener('blur',releaseAll);g.addEventListener('pagehide',releaseAll);document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseAll()});
},release:()=>releaseAll(),diagnostics:()=>({installed})};})(window);
