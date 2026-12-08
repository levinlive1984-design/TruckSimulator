const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const T=require('../cabin/vendor/three.min.js');
test('truck wiper SVG reappears after K13 and never intercepts K13',()=>{
 const oldDoc=global.document,oldWindow=global.window;
 try{function el(){return {style:{},a:new Map(),append(){},setAttribute(k,v){this.a.set(k,v)},getAttribute(k){return this.a.get(k)},hasAttribute(k){return this.a.has(k)},removeAttribute(k){this.a.delete(k)}}}
 global.document={createElementNS:el,body:{classList:{contains:k=>k==='cabin3d-ready'}}};global.window={};let state={vehicleId:'truck',view:0},svg;const host=el();host.append=e=>svg=e;
 const mesh=new T.Mesh(new T.BoxGeometry(1,1,.1));mesh.position.z=-3;const button={kind:'wiper',mesh};const camera=new T.PerspectiveCamera(60,1,.1,100);
 const svc={physicalButtons:[button],camera,T,interactionCal:{convexHull:p=>p},worldW:800,worldH:400,mounts:{root:{visible:true}},ui:{},b:{snapshot:()=>state}};
 const w=require('../systems/WiperSystem/wiper-cabin.js').createWiperSystemCabin(svc);w.mount(host);
 for(const [vehicleId,view,hidden] of [['truck',0,false],['NissanMarch_K13',0,true],['truck',0,false],['truck',3,true],['truck',0,false]]){state={vehicleId,view};w.updateWiperHitPreview(state);assert.equal(svg.hasAttribute('hidden'),hidden);assert.equal(w.wiperTarget({target:w.surface()}),hidden?null:button);}
 assert.doesNotMatch(read('cabin/integration.js'),/WiperCabinInstance\(\)\.surface\(\)\.style\.display/);
 }finally{global.document=oldDoc;global.window=oldWindow;}
});
test('mobile tap flashes only a successful activation, not a cancelled drag',()=>{
 const handlers=new Map(),events=new Map(),surface={addEventListener:(k,v)=>handlers.set(k,v),setPointerCapture(){},hasPointerCapture(){return false}},wiper={...surface,addEventListener(){}},calls=[];
 const button={kind:'wiper',mode:'wheel',run:()=>calls.push('run')};const ctx={document:{querySelector:()=>null},performance:{now:()=>0},addEventListener:(k,v)=>events.set(k,v),TruckMobileConfig:{touchTarget:44}};ctx.window=ctx;vm.createContext(ctx);vm.runInContext(read('mobile/cabin-controls.js'),ctx);
 ctx.TruckMobileCabin.install({surface,wiper,b:{snapshot:()=>({view:0,difficultyMode:0}),point:()=>({x:1,y:1})},pick:()=>button,startShifterDrag:()=>false,flashButton:b=>{assert.equal(b,button);calls.push('flash')}});
 const ev={pointerId:1,currentTarget:surface,clientX:10,clientY:10,preventDefault(){}};handlers.get('pointerdown')(ev);events.get('pointerup')(ev);assert.deepEqual(calls,['flash','run']);handlers.get('pointerdown')(ev);events.get('pointercancel')(ev);assert.deepEqual(calls,['flash','run']);handlers.get('pointerdown')(ev);events.get('pointerup')({...ev,clientX:40});assert.deepEqual(calls,['flash','run']);
});
test('flash isolates material and restores the original; desktop and non-wheel controls stay untouched',()=>{
 const source=read('cabin/integration.js'),code=source.slice(source.indexOf('const mobileButtonFlashes='),source.indexOf('function add(parent,tag'));
 let mobile=true,id=0;const timers=new Map(),ctx={document:{body:{classList:{contains:k=>mobile&&k==='mobile-game'}}},setTimeout:f=>{timers.set(++id,f);return id},clearTimeout:n=>timers.delete(n)};vm.createContext(ctx);vm.runInContext(code,ctx);
 const material=new T.MeshStandardMaterial({color:'#73879a'}),mesh=new T.Mesh(new T.BoxGeometry(),material),other=new T.Mesh(new T.BoxGeometry(),material),button={mesh,kind:'wiper',mode:'wheel'};
 ctx.flashMobileButton(button);assert.notEqual(mesh.material,material);assert.equal(mesh.material.color.getHexString(),'58e4cf');assert.equal(other.material,material);ctx.flashMobileButton(button);assert.equal(timers.size,1);[...timers.values()][0]();assert.equal(mesh.material,material);mobile=false;ctx.flashMobileButton(button);assert.equal(mesh.material,material);mobile=true;ctx.flashMobileButton({...button,kind:'youtube'});assert.equal(mesh.material,material);ctx.flashMobileButton({...button,kind:'settings',mode:'door'});ctx.clearMobileButtonFlashes();assert.equal(mesh.material,material);assert.equal(timers.size,0);
});
