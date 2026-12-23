import * as T from 'three';
import {SYSTEMS} from '../anatomy';
export interface PartStateTextures {partTexture:T.Texture;selectionTexture:T.Texture;width:number}
/**
 * One material per system. A vertex shader patch reads each part's explode offset, visibility and
 * selection out of the two state textures so per-part updates never touch geometry.
 */
export function createPartMaterial(system:string,state:PartStateTextures){
 const m=new T.MeshStandardMaterial({color:SYSTEMS.find(s=>s.id===system)?.color??'#aebbb8',metalness:.08,roughness:.53,side:T.DoubleSide,transparent:system==='integumentary',opacity:system==='integumentary'?.1:1,depthWrite:system!=='integumentary'});
 m.onBeforeCompile=shader=>{
  shader.uniforms.partState={value:state.partTexture};shader.uniforms.selectionState={value:state.selectionTexture};shader.uniforms.stateWidth={value:state.width};
  shader.vertexShader='attribute float partIndex; uniform sampler2D partState; uniform sampler2D selectionState; uniform float stateWidth; varying float partVisible; varying float partSelected;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvec2 stateUv = vec2((partIndex + 0.5) / stateWidth, 0.5); vec4 state = texture2D(partState, stateUv); transformed += state.xyz; partVisible = state.w; partSelected = texture2D(selectionState, stateUv).r;');
  shader.fragmentShader='varying float partVisible; varying float partSelected;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif (partVisible < 0.5) discard;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.36, 0.0), partSelected * 0.92);');
 };
 return m;
}
