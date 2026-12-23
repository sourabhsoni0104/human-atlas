import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createExplosionLayout} from '../app/explosion-layout.ts';
import {PointerTap} from '../app/pointer-tap.ts';
import {atlasTools} from '../app/agent-tools.ts';
import {isolateDistance,isolateFrame,planFit} from '../app/scene/camera-fit.ts';
import {explodeOffset,fanAngle} from '../app/scene/explosion.ts';
import {correctSystems} from '../app/anatomy.ts';
import {QUIZ,answers,newRound} from '../app/quiz.ts';
import {findHoverTarget} from '../app/scene/hover-targets.ts';

for (const file of ['atlas.json']) {
  const atlas=JSON.parse(await readFile(new URL(`../public/models/${file}`,import.meta.url)));
  const groups=[atlas.parts,...[...new Set(atlas.parts.map(p=>p.system))].map(system=>atlas.parts.filter(p=>p.system===system))];
  for(const group of groups) for(const aspect of [.46,1,1.7]) {
    const layout=createExplosionLayout(group,aspect),cells=[...layout.cells.values()];
    assert.equal(cells.length,group.length);
    for(let i=0;i<cells.length;i++) {
      const a=cells[i];
      assert.ok(Math.abs(a.x)+a.width/2<=layout.width/2+1e-8);
      assert.ok(Math.abs(a.y)+a.height/2<=layout.height/2+1e-8);
      for(let j=i+1;j<cells.length;j++) {
        const b=cells[j];
        assert.ok(Math.abs(a.x-b.x)>=(a.width+b.width)/2-1e-8 || Math.abs(a.y-b.y)>=(a.height+b.height)/2-1e-8,'Exploded pieces overlap');
      }
    }
  }
  let selected=null;
  const [find,inspect]=atlasTools(atlas,c=>{selected=c;});
  const results=find.execute({query:'femur'});
  assert.ok(results.length>0);
  inspect.execute({id:results[0].id});
  const previous=selected;
  assert.throws(()=>inspect.execute({id:'nonexistent-structure'}));
  assert.equal(selected,previous);
  assert.throws(()=>find.execute({query:' '}));
  console.log(`${file}: packing at desktop/mobile aspect ratios and search/inspection contracts passed.`);
}
const tap=new PointerTap();
tap.down(1,10,10,5);assert.equal(tap.up(1,12,11),true);
tap.down(1,10,10,5);tap.move(1,40,10);assert.equal(tap.up(1,10,10),false);
tap.down(1,10,10,12);tap.down(2,20,20,12);assert.equal(tap.up(2,20,20),false);assert.equal(tap.up(1,10,10),false);
tap.down(1,10,10,5);tap.cancel(1);assert.equal(tap.up(1,10,10),false);
tap.down(1,10,10,5);assert.equal(tap.up(1,10,10),true);
assert.equal(createExplosionLayout([]).cells.size,0);
console.log('Tap, drag, multitouch, cancellation, and empty-view checks passed.');

const close=(a,b,message,tolerance=1e-9)=>assert.ok(Math.abs(a-b)<tolerance,`${message}: ${a} vs ${b}`);
// Assembled view: fixed framing distance, per-view direction, and the lower target the body view uses.
const desktop=planFit('front',0,{width:1400,height:900},34,1,1);
close(desktop.distance,4,'assembled desktop distance');
close(desktop.target.y,.68,'assembled desktop target height');
close(desktop.target.x,0,'assembled desktop target is centred');
assert.deepEqual([desktop.direction.x,desktop.direction.z],[0,1]);
assert.deepEqual([planFit('back',0,{width:1400,height:900},34,1,1).direction.z,planFit('side',0,{width:1400,height:900},34,1,1).direction.x],[-1,1]);
close(planFit('three-quarter',0,{width:1400,height:900},34,1,1).direction.length(),1,'three-quarter direction is normalized');
assert.ok(planFit('front',0,{width:390,height:780},34,1,1).distance>=4.5,'mobile pulls the camera back');
close(planFit('front',0,{width:390,height:780},34,1,1).target.y,.85,'mobile raises the target');
// Fully exploded: the packed sheet is framed head-on regardless of the requested view.
const exploded=planFit('side',1,{width:1400,height:900},34,3,2);
assert.deepEqual([exploded.direction.x,exploded.direction.z],[0,1],'a full explode always faces front');
close(exploded.target.x,-3*.12,'exploded desktop target shifts off the panel');
close(exploded.target.y,.85,'exploded target height');
assert.ok(planFit('front',1,{width:1400,height:900},34,3,4).distance>exploded.distance,'a taller packing needs more distance');
assert.ok(planFit('front',1,{width:1400,height:900},34,6,2).distance>exploded.distance,'a wider packing needs more distance');
assert.ok(planFit('front',1,{width:1400,height:900},34,.01,.01).distance>=.2,'exploded distance never collapses');
for(const extent of [0,.25,.5,.75,1]) assert.ok(planFit('front',extent,{width:1400,height:900},34,3,2).distance>0);
// Isolate framing reserves whatever the surrounding chrome occupies.
assert.deepEqual(isolateFrame({width:1400,height:900},false),{left:20,right:1380,top:110,bottom:730});
assert.equal(isolateFrame({width:390,height:800},false).top,175);
assert.deepEqual(isolateFrame({width:900,height:500},true),{left:20,right:565,top:100,bottom:375},'landscape keeps a side inspector clear');
assert.deepEqual(isolateFrame({width:1200,height:900},true),{left:285,right:830,top:110,bottom:730});
assert.equal(isolateFrame({width:1000,height:900},true).left,25,'narrow desktop keeps the left rail tight');
assert.deepEqual(isolateFrame({width:390,height:800},true,()=>({sheetTop:600,headerBottom:120})),{left:20,right:370,top:136,bottom:584},'the mobile sheet drives the frame');
assert.deepEqual(isolateFrame({width:390,height:800},true,()=>({})),{left:20,right:370,top:110,bottom:(800*.58-139)-16},'the mobile frame falls back when nothing is measured');
const frame=isolateFrame({width:1400,height:900},false);
assert.ok(isolateDistance({x:.1,y:.4,z:.1},{width:1400,height:900},frame,34,1400/900)>isolateDistance({x:.1,y:.2,z:.1},{width:1400,height:900},frame,34,1400/900),'a taller structure is framed from further away');
assert.equal(isolateDistance({x:0,y:0,z:0},{width:1400,height:900},frame,34,1400/900),.07,'isolate distance never goes below the minimum');
// Explode displacement: zero when assembled, continuous across the bloom/pack handover, exact at the layout cell.
const center={x:.1,y:1.2,z:.3},destination={x:-.4,y:.9,z:0},angle=fanAngle(1,15);
assert.deepEqual(explodeOffset(0,angle,center,destination),[0,0,0]);
assert.deepEqual(explodeOffset(1,angle,center,destination),[destination.x-center.x,destination.y-center.y,-center.z]);
const bloomEnd=explodeOffset(.45,angle,center,destination),packStart=explodeOffset(.4500001,angle,center,destination);
bloomEnd.forEach((v,i)=>close(v,packStart[i],'explode is continuous at the handover',1e-6));
close(bloomEnd[0],Math.sin(angle)*.48,'the bloom ends on the system fan radius');
close(explodeOffset(.225,angle,center,destination)[1],(center.y-.85)*.14,'the bloom lifts proportionally');
assert.equal(fanAngle(0,15),0);
assert.ok(fanAngle(14,15)>fanAngle(1,15));
// Hover hit-testing: inside beats near, and nothing outside the radius is reachable.
const hoverTargets=[{index:0,x:100,y:100,left:80,right:120,top:80,bottom:120},{index:1,x:200,y:100,left:150,right:250,top:60,bottom:140}];
assert.equal(findHoverTarget(hoverTargets,100,100,12),0);
assert.equal(findHoverTarget(hoverTargets,200,100,12),1);
assert.equal(findHoverTarget(hoverTargets,137,100,20),1,'the nearer box wins the gap');
assert.equal(findHoverTarget(hoverTargets,133,100,20),0);
assert.equal(findHoverTarget(hoverTargets,135,100,12),-1,'the gap is out of reach for a tight radius');
assert.equal(findHoverTarget(hoverTargets,400,400,12),-1);
assert.equal(findHoverTarget([],10,10,12),-1);
console.log('Camera fit, isolate framing, explode displacement, and hover hit-testing checks passed.');

// Quiz: every question has an answer the player can see, and no part answers two questions.
const fixed=correctSystems(JSON.parse(await readFile(new URL('../public/models/atlas.json',import.meta.url)))),systemOf=new Map(fixed.parts.map(p=>[p.id,p.system]));
const systemFor=name=>fixed.parts.find(p=>p.name.toLowerCase()===name)?.system;
assert.equal(systemFor('right tibialis anterior'),'muscular');assert.equal(systemFor('fourth ventricle'),'nervous');assert.equal(systemFor('right femur'),'skeletal');
for(const [id,set] of Object.entries(QUIZ)){
 const owner=new Map();
 for(const question of set.questions){const ids=answers(fixed,question);assert.ok(ids.length,`${id}: nothing matches ${question.name}`);
  for(const part of ids){assert.ok(set.systems.includes(systemOf.get(part)),`${question.name} is hidden in ${id}`);assert.ok(!owner.has(part),`${question.name} and ${owner.get(part)} share a part`);owner.set(part,question.name);}}
 const round=newRound(id);assert.equal(round.length,10);assert.equal(new Set(round).size,10);
}
console.log('Quiz answers and corrected systems passed.');
