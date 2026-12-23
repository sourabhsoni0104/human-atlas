import * as T from 'three';
import type {Part} from '../anatomy';
/** Displacement of one part at explode `amount`: a system-fanned bloom that resolves into the packed layout cell. Pure. */
export function explodeOffset(amount:number,angle:number,center:{x:number;y:number;z:number},destination:{x:number;y:number;z:number}):[number,number,number]{
 if(amount<=.45){const t=amount/.45;return [Math.sin(angle)*t*.48,(center.y-.85)*t*.28,Math.cos(angle)*t*.48];}
 const t=(amount-.45)/.55;
 return [T.MathUtils.lerp(Math.sin(angle)*.48,destination.x-center.x,t),T.MathUtils.lerp((center.y-.85)*.28,destination.y-center.y,t),T.MathUtils.lerp(Math.cos(angle)*.48,-center.z,t)];
}
/** Where a system sits on the explode fan. Pure. */
export const fanAngle=(index:number,count:number)=>index/count*Math.PI*2;
export interface ExplosionFrame {
 parts:Part[];centers:T.Vector3[];offsets:T.Vector3[];pickers:(T.Mesh|undefined)[];systems:{id:string}[];
 data:Float32Array;selectedData:Uint8Array;markerPositions:Float32Array;
 amount:number;isolate:boolean;visible:Set<string>;selection:Set<string>;
}
/** Write per-part offsets, visibility, selection and marker positions into the GPU-facing buffers. */
export function applyExplosion(f:ExplosionFrame){
 f.parts.forEach((p,i)=>{
  const c=f.centers[i],destination=f.offsets[i];
  const [dx,dy,dz]=explodeOffset(f.amount,fanAngle(f.systems.findIndex(sys=>sys.id===p.system),f.systems.length),c,destination);
  const selected=f.selection.has(p.id);f.data.set([dx,dy,dz,(f.isolate?selected:f.visible.has(p.system)||selected)?1:0],i*4);f.selectedData[i*4]=selected&&!f.isolate?255:0;
  f.markerPositions.set(f.data[i*4+3]>.5?[c.x+dx,c.y+dy,c.z+dz]:[10000,10000,10000],i*3);const mesh=f.pickers[i];if(mesh){mesh.position.set(dx,dy,dz);mesh.updateMatrix();mesh.updateMatrixWorld(true);}
 });
}
