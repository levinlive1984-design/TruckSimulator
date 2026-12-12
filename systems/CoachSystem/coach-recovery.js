/* RC18: isolated articulated-vehicle recovery search. No changes to game physics. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.TruckCoachRecovery=api;})(globalThis,function(){'use strict';
const DT=1/60, LIMIT=(Math.PI/2+1e-9), MAX_TICKS=40000;
const BOUNDS={NS2:[-24,76,-8,105],NS5:[-115,100,-30,130],DC3:[-110,100,-320,110]};
const abs=Math.abs, hypot=Math.hypot;
function append(out,n,u,g,t,b){if(n<=0)return;const last=out.at(-1);if(last&&last[1]===u&&last[2]===g&&last[3]===t&&last[4]===b)last[0]+=n;else out.push([n,u,g,t,b]);}
function samePose(P,a,b){return hypot(a.x-b.x,a.z-b.z)<1e-7&&abs(P.angle(a.a-b.a))<1e-7&&abs(P.angle(a.b-b.b))<1e-7&&abs(a.v-b.v)<1e-7&&abs(a.steer-b.steer)<1e-7&&JSON.stringify(a.coupling||null)===JSON.stringify(b.coupling||null)&&!!a.couplingHold===!!b.couplingHold;}
function replay(P,start,commands,park=true){let s={...start},ticks=0;for(const [n,u,g,t,b] of commands){if(!Number.isInteger(n)||n<1||![-1,0,1].includes(g)||!Number.isFinite(u)||abs(u)>1.000001||!Number.isFinite(t)||t<0||t>1||typeof b!=='boolean'||ticks+n>MAX_TICKS)return null;for(let i=0;i<n;i++){if(g&&abs(s.v)>.18&&Math.sign(s.v)!==g)return null;s=P.advance(s,{gear:g,steer:u,throttle:t,brake:b},DT);if(P.collision(s,0))return null;}ticks+=n;}return !park||P.parked(s,0)?{s,ticks}:null;}
// Worker receives the live target/occupied bays/obstacles. Exact 60 Hz motion is reused;
// geometry mirrors the three original flat stages; the host independently checks every tick.
function snapshotPhysics(base,mission,c){const bounds=BOUNDS[c.stageId];if(!bounds)throw Error('目前關卡未支援動態搜尋');const out=c.mission?.route==='out';const g=c.goal, angle=base.angle;
const axes=o=>({...o,sn:Math.sin(o.a),cs:Math.cos(o.a),hw:o.w/2,hl:o.l/2});const obstacles=c.obstacles.map(axes);
function overlap(a,b){const dx=b.x-a.x,dz=b.z-a.z,C=abs(a.cs*b.cs+a.sn*b.sn),S=abs(a.sn*b.cs-a.cs*b.sn);return abs(dx*a.cs-dz*a.sn)<a.hw+b.hw*C+b.hl*S&&abs(dx*a.sn+dz*a.cs)<a.hl+b.hw*S+b.hl*C&&abs(dx*b.cs-dz*b.sn)<b.hw+a.hw*C+a.hl*S&&abs(dx*b.sn+dz*b.cs)<b.hl+a.hw*S+a.hl*C;}
function inside(r){const ex=abs(r.cs)*r.hw+abs(r.sn)*r.hl,ez=abs(r.sn)*r.hw+abs(r.cs)*r.hl;return r.x-ex>=bounds[0]&&r.x+ex<=bounds[1]&&r.z-ez>=bounds[2]&&r.z+ez<=bounds[3];}
function hit(r){return !inside(r)||obstacles.some(o=>overlap(r,o));}
const motion=mission.create(base).physics.advance;
function collision(s){const a=axes(base.tractor(s));if(hit(a))return true;if(s.coupling){const b=axes(base.trailer(s)),h=base.hitch(s),dx=h.x-s.coupling.pin.x,dz=h.z-s.coupling.pin.z,yaw=abs(angle(s.a-s.coupling.a));return overlap(a,b)&&(dx*Math.sin(s.coupling.a)+dz*Math.cos(s.coupling.a)<-.001||abs(dx*Math.cos(s.coupling.a)-dz*Math.sin(s.coupling.a))>.35||yaw>12*Math.PI/180);}
return abs(angle(s.a-s.b))>LIMIT||base.cabCargoContact(s)||hit(axes(base.trailer(s)));}
function parked(s){if(s.coupling||abs(s.v)>=.12||abs(angle(s.a-s.b))>.12)return false;if(out){if(collision(s))return false;return [base.tractor(s),base.trailer(s)].every(o=>base.corners(o).every(p=>{const x=p.x-g.x,z=p.z-g.z,f=x*Math.sin(g.a)+z*Math.cos(g.a),r=x*Math.cos(g.a)-z*Math.sin(g.a);return f>=-1e-6&&f<=g.l+1e-6&&abs(r)<=g.w/2+1e-6;}));}const r=base.rear(s),tol=c.stageId==='NS2'?[.43,.6]:c.stageId==='NS5'?[.6,.35]:[.6,.43];return abs(r.x-g.x)<tol[0]&&abs(r.z-g.z)<tol[1]&&abs(angle(s.b-g.a))<.063;}
return {...base,advance:motion,collision,parked,goal:()=>g,start:()=>c.start};}
class Heap{constructor(){this.q=[];}push(n){let q=this.q,i=q.length;q.push(n);while(i){let p=(i-1)>>1;if(q[p].f<=n.f)break;q[i]=q[p];i=p;}q[i]=n;}pop(){let q=this.q,r=q[0],v=q.pop();if(q.length){let i=0;while(i*2+1<q.length){let j=i*2+1;if(j+1<q.length&&q[j+1].f<q[j].f)j++;if(q[j].f>=v.f)break;q[i]=q[j];i=j;}q[i]=v;}return r;}get length(){return this.q.length;}}
const profileCache=new Map();
function profile(d,g){const key=d+':'+g;if(profileCache.has(key))return profileCache.get(key);const max=g===1?1.65:.8,acc=(g===1?1.7:1.25)*DT,dec=5*DT;function dist(n,t){let v=0,m=0;for(let i=0;i<n;i++){let q=Math.min(t,v+acc);m+=(q+v)*DT/2;v=q;}while(v>0){let q=Math.max(0,v-dec);m+=(q+v)*DT/2;v=q;}return m;}let n=Math.max(1,Math.ceil(d/max/DT));while(dist(n,max)<d)n++;let lo=0,hi=max;for(let i=0;i<36;i++){let mid=(lo+hi)/2;if(dist(n,mid)<d)lo=mid;else hi=mid;}const v=(lo+hi)/2,result={n,t:v/(g===1?7:2.65),brake:Math.ceil(v/dec)+1};profileCache.set(key,result);return result;}
function edgeCommands(s,edge){const {d,u,g}=edge,p=profile(d,g),out=[];append(out,Math.ceil(abs(s.steer-u*.59)/(u?.75:1.05)/DT)+1,u,g,0,true);append(out,p.n,u,g,p.t,false);append(out,p.brake,u,g,0,true);return out;}
function spatial(P,s,edge){let q=s;const st=edge.u*.59,n=Math.ceil(edge.d/.16);for(let i=0;i<n;i++){q=P.advance({...q,v:edge.g,steer:st},{gear:edge.g,steer:edge.u,throttle:1/(edge.g===1?7:2.65),brake:false},edge.d/n);if(P.collision(q,0))return null;}return {...q,v:0,steer:st};}
function reconstruct(P,start,node){let edges=[];while(node.parent){edges.push(node.edge);node=node.parent;}let s=start,out=[];for(const edge of edges.reverse()){const cmds=edgeCommands(s,edge),r=replay(P,s,cmds,false);if(!r)return null;s=r.s;for(const cmd of cmds)append(out,...cmd);}return {s,commands:out};}
function sampleReference(P,fixed,start,commands){if(!commands?.length||!replay(P,start,commands))return [];const runs=fixed.trajectory(P,start,commands),samples=[];for(let i=0;i<runs.length;i++){const r=runs[i];let prev=-Infinity;for(let j=0;j<r.points.length;j++){const p=r.points[j];if(p.d-prev<.8&&j!==r.points.length-1)continue;prev=p.d;samples.push({p,i,j,runs});}}return samples;}
function suffix(P,fixed,s,ref){const r=ref.runs[ref.i],d=ref.p.d;const tail=[{...r,length:r.length-d,points:r.points.slice(ref.j).map(p=>({...p,d:p.d-d}))},...ref.runs.slice(ref.i+1)].filter(r=>r.length>1e-6);try{const commands=fixed.follow(P,0,s,tail);return replay(P,s,commands)?commands:null;}catch{return null;}}
function metrics(P,s,p){return hypot(s.x-p.x,s.z-p.z)+3*abs(P.angle(s.a-p.a))+5*abs(P.angle(s.b-p.b));}
function goalPoses(P,c){const g=c.goal;if(c.mission?.route==='out'){const center=P.at(g.x,g.z,g.a,g.l/2);return [g.a,P.angle(g.a+Math.PI)].map(a=>({...P.at(center.x,center.z,a,3.3),a,b:a}));}return [{...P.at(g.x,g.z,g.a,11.8),a:g.a,b:g.a}];}
// Near a goal use the same closed-loop articulated tracking controller as the
// original coach. The reference is a straight final approach, not a pose assignment.
function straightFinish(P,fixed,s,goal){const dx=goal.x-s.x,dz=goal.z-s.z,d=dx*Math.sin(goal.a)+dz*Math.cos(goal.a),r=dx*Math.cos(goal.a)-dz*Math.sin(goal.a);if(abs(d)<.05||abs(d)>16||abs(r)>.8||abs(P.angle(s.a-goal.a))>.35||abs(P.angle(s.b-goal.b))>.22)return null;const n=Math.ceil(abs(d)/.12),points=[];for(let i=0;i<=n;i++){const f=-d*(1-i/n);points.push({...P.at(goal.x,goal.z,goal.a,f),a:goal.a,b:goal.b,d:abs(d)*i/n,k:0});}try{const cmds=fixed.follow(P,0,s,[{gear:Math.sign(d),length:abs(d),points}]);return replay(P,s,cmds)?cmds:null;}catch{return null;}}
function solve(request,base,mission,fixed){const c=request.context,P=snapshotPhysics(base,mission,c),initial=request.state;const deadline=Date.now()+Math.min(20000,request.budgetMs||12000);let s={...initial},prefix=[],expanded=0;function fail(reason){return {reason,expanded};}function finish(cmds){const all=prefix.concat(cmds);return replay(P,initial,all)?{commands:all,expanded}:null;}
if(P.collision(s,0))return fail('當前車身已超出安全範圍');
let original=[];try{original=fixed.plan(P,0,c);}catch{}if(samePose(P,s,c.start)&&original.length){const result=finish(original);if(result)return result;}
if(abs(s.v)>1e-8){const stop=[[Math.ceil(abs(s.v)/5/DT)+1,s.steer/.59,0,0,true]],r=replay(P,s,stop,false);if(!r)return fail('目前速度下無法安全煞停');prefix.push(...stop);s=r.s;}
if(s.coupling||s.couplingHold){let ticks=0;while(s.coupling&&ticks++<1200){const r=replay(P,s,[[1,0,-1,.28,false]],false);if(!r)return fail('貨櫃銜接角度無法安全修正');s=r.s;append(prefix,1,0,-1,.28,false);}ticks=0;while(s.couplingHold&&ticks++<180){s=P.advance(s,{gear:0,steer:0,throttle:0,brake:true},DT);append(prefix,1,0,0,0,true);}if(s.coupling||s.couplingHold)return fail('未找到安全銜接路線');}
if(P.parked(s,0))return finish([[90,0,0,0,true]])||fail('停靠確認未通過');
const goals=goalPoses(P,c);for(const goal of goals){const q=straightFinish(P,fixed,s,goal);if(q){const result=finish(q);if(result)return result;}}
// First reuse the existing witness, if the current pose can actually follow it.
const refs=sampleReference(P,fixed,c.start,original);const ranked=refs.map(ref=>({ref,score:metrics(P,s,ref.p)})).sort((a,b)=>a.score-b.score);for(const {ref,score} of ranked.slice(0,7)){if(score>4||Date.now()>deadline)break;const q=suffix(P,fixed,s,ref);if(q){const result=finish(q);if(result)return result;}}
// Hybrid A*: continuous tractor and trailer headings; discretized visited states;
// forward/reverse motion primitives, costs for shifts and excessive articulation.
const nearest=ranked[0]?.ref;const refTargets=[];if(nearest){for(const {ref,score} of ranked){if(score>35||refTargets.length>=7)break;if(refTargets.every(q=>hypot(q.p.x-ref.p.x,q.p.z-ref.p.z)>2.5||abs(P.angle(q.p.a-ref.p.a))>.4))refTargets.push(ref);}}
const targets=goals.map(p=>({p,goal:true})).concat(refTargets.map(ref=>({p:ref.p,ref})));
// A folded truck may need to pull away from the bay before reversing. Search
// for aligned approach poses too, but only accept a fully verified final stop.
for(const goal of goals)for(const d of [3,5,8,12]){const p={...P.at(goal.x,goal.z,goal.a,d),a:goal.a,b:goal.b,v:0,steer:0};if(!P.collision(p,0))targets.push({p,goal:true,final:goal});}
const goalDistance=Math.min(...goals.map(p=>hypot(s.x-p.x,s.z-p.z)));const targetSet=goalDistance<28?targets:targets.filter(t=>!t.goal);if(!targetSet.length)targetSet.push(...targets);
function score(q){let v=Infinity;for(const t of targetSet)v=Math.min(v,metrics(P,q,t.p)+(t.goal?0:1));return v;}
const heap=new Heap(),seen=new Map();let root={s,g:0,f:score(s)*2,dir:0,parent:null};heap.push(root);const maxNodes=90000;
function key(q,dir,h){const res=h<6?.30:h<17?.55:1.0,rot=h<6?.075:.14;return [Math.round(q.x/res),Math.round(q.z/res),Math.round(P.angle(q.a)/rot),Math.round(P.angle(q.b)/rot),dir,res].join(',');}
while(heap.length&&expanded<maxNodes&&Date.now()<deadline){const node=heap.pop(),q=node.s,h=score(q);expanded++;if(expanded%64===0&&Date.now()>deadline)break;
let end=null,chosen=null;for(const t of targetSet){const m=metrics(P,q,t.p);if(t.goal&&(P.parked(q,0)||m<2.5)||!t.goal&&m<1.35){if(!end)end=reconstruct(P,s,node);if(!end)break;let tail=null;if(t.goal){if(P.parked(end.s,0))tail=[];else tail=straightFinish(P,fixed,end.s,t.final||t.p);}else tail=suffix(P,fixed,end.s,t.ref);if(tail){chosen=finish(end.commands.concat(tail));if(chosen)return chosen;}}}
const lengths=h<2.5?[.35,.8,1.6]:h<7?[.65,1.5,3]:[1.5,3,5];const turns=h<4?[-1,-.6,-.3,0,.3,.6,1]:[-1,-.5,0,.5,1];for(const g of [1,-1])for(const d of lengths)for(const u of turns){const edge={g,d,u},next=spatial(P,q,edge);if(!next)continue;const nh=score(next),cost=node.g+d*(1+(g<0?.06:0)+.13*abs(P.angle(next.a-next.b)))+(node.dir&&node.dir!==g?2.5:0)+.13*abs(u)+.12;const k=key(next,g,nh);if((seen.get(k)??Infinity)<=cost)continue;seen.set(k,cost);heap.push({s:next,g:cost,f:cost+2.7*nh,dir:g,parent:node,edge});}}
return fail('搜尋上限內未找到可驗證的安全路線，請手動修正後再試');}
return Object.freeze({solve,snapshotPhysics,replay,samePose});});
