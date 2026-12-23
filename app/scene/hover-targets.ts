import * as T from 'three';
import type {Part} from '../anatomy';
export interface HoverTarget {index:number;x:number;y:number;left:number;right:number;top:number;bottom:number}
/** Nearest screen-space part under (x,y) within `radius`, biased toward centred boxes. Pure. */
export function findHoverTarget(targets:HoverTarget[],x:number,y:number,radius:number){
 let best=-1,score=Infinity;
 for(const t of targets){const dx=Math.max(t.left-x,0,x-t.right),dy=Math.max(t.top-y,0,y-t.bottom),distance=Math.hypot(dx,dy);if(distance>radius)continue;const candidate=distance+Math.hypot(t.x-x,t.y-y)*.025;if(candidate<score){score=candidate;best=t.index;}}
 return best;
}
const projected=new T.Vector3();
export interface HoverTargetInputs {parts:Part[];centers:T.Vector3[];data:Float32Array;camera:T.Camera;width:number;height:number}
/** Project every visible part's bounding box to screen space so pointer hover can hit-test without raycasting. */
export function buildHoverTargets({parts,centers,data,camera,width,height}:HoverTargetInputs){
 const targets:HoverTarget[]=[];
 const hasSolid=parts.some((p,i)=>p.system!=='integumentary'&&data[i*4+3]>.5);
 parts.forEach((p,i)=>{
  if(data[i*4+3]<.5||(hasSolid&&p.system==='integumentary'))return;
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(let corner=0;corner<8;corner++){projected.set(p.bounds[(corner&1)?1:0][0]+data[i*4],p.bounds[(corner&2)?1:0][1]+data[i*4+1],p.bounds[(corner&4)?1:0][2]+data[i*4+2]).project(camera);const x=(projected.x+1)*width/2,y=(1-projected.y)*height/2;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
  projected.copy(centers[i]).add(new T.Vector3(data[i*4],data[i*4+1],data[i*4+2])).project(camera);if(projected.z< -1||projected.z>1)return;
  targets.push({index:i,x:(projected.x+1)*width/2,y:(1-projected.y)*height/2,left,right,top,bottom});
 });
 return targets;
}
