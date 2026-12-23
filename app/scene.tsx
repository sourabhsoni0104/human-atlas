import {forwardRef,useEffect,useImperativeHandle,useRef} from 'react';
import * as T from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {createExplosionLayout} from './explosion-layout';
import {decodeModelResponse} from './model-download';
import {PointerTap} from './pointer-tap';
import {SYSTEMS,explanation,type Atlas,type SceneState} from './anatomy';
import {applyFit,isolateDistance,isolateFrame} from './scene/camera-fit';
import {createEnvironment} from './scene/environment';
import {applyExplosion} from './scene/explosion';
import {buildHoverTargets,findHoverTarget,type HoverTarget} from './scene/hover-targets';
import {createPartMaterial} from './scene/materials';
import {createXRSession,xrSessionError} from './xr/session';
import {createXRControllers,createXRHands,rayFromController,type XRControllerInput} from './xr/input';
import {pickAnatomy,type AnatomyPickingContext} from './xr/picking';
import {createAtlasManipulator,type AtlasManipulator} from './xr/manipulation';
import {createXRSpatialUI,type XRUIAction} from './xr/ui';
import {createXRDiagnostics} from './xr/diagnostics';
import type {ImmersiveXRMode} from './xr/types';
interface Props {atlas:Atlas;state:SceneState;onSelect:(id:string)=>void;onProgress:(n:number)=>void;onError:(s:string)=>void;onXRError:(s:string)=>void;onXRSessionStart:(mode:ImmersiveXRMode)=>void;onXRSessionEnd:()=>void;onXRAction:(action:XRUIAction)=>void}
export interface AnatomySceneHandle {enterXR:(mode:ImmersiveXRMode)=>Promise<void>;exitXR:()=>Promise<void>;switchXR:(mode:ImmersiveXRMode)=>Promise<void>;resetXRPlacement:()=>void}
const AnatomyScene=forwardRef<AnatomySceneHandle,Props>(function AnatomyScene({atlas,state,onSelect,onProgress,onError,onXRError,onXRSessionStart,onXRSessionEnd,onXRAction},ref){
 const host=useRef<HTMLDivElement>(null),latest=useRef(state),select=useRef(onSelect),xrError=useRef(onXRError),xrStart=useRef(onXRSessionStart),xrEnd=useRef(onXRSessionEnd),xrAction=useRef(onXRAction);
 const enterXR=useRef<(mode:ImmersiveXRMode)=>Promise<void>>(async()=>{throw new Error('The anatomy scene is not ready.');}),exitXR=useRef<()=>Promise<void>>(async()=>{}),switchXR=useRef<(mode:ImmersiveXRMode)=>Promise<void>>(async()=>{}),resetXRPlacement=useRef<()=>void>(()=>{});
 latest.current=state;select.current=onSelect;xrError.current=onXRError;xrStart.current=onXRSessionStart;xrEnd.current=onXRSessionEnd;xrAction.current=onXRAction;
 useImperativeHandle(ref,()=>({enterXR:mode=>enterXR.current(mode),exitXR:()=>exitXR.current(),switchXR:mode=>switchXR.current(mode),resetXRPlacement:()=>resetXRPlacement.current()}),[]);
 useEffect(()=>{
  const el=host.current!;let disposed=false,frame=0,dirty=true,ready=false,lastView='',lastReset=-1,lastIsolate='',layoutKey='',amount=0,xrMode:ImmersiveXRMode|null=null,xrSession:XRSession|null=null,xrStarting=false;
  let lastState:SceneState|null=null;
  const abort=new AbortController();
  let renderer:T.WebGLRenderer;
  try{renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});}catch{onError('This browser could not start the 3D viewer. Please try a browser with WebGL enabled.');return;}
  renderer.xr.enabled=true;renderer.setPixelRatio(Math.min(devicePixelRatio,innerWidth<768?1.5:2));renderer.setClearColor('#0b4a4f',1);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;el.appendChild(renderer.domElement);
  renderer.domElement.setAttribute('aria-label','Interactive human anatomy. Drag to orbit, pinch or scroll to zoom, and tap a structure to inspect it.');
  const scene=new T.Scene(),atlasRoot=new T.Group(),camera=new T.PerspectiveCamera(34,1,.005,100),controls=new OrbitControls(camera,renderer.domElement),diagnostics=createXRDiagnostics(el);atlasRoot.name='atlasRoot';scene.add(atlasRoot);
  camera.position.set(1.4,1.05,3.6);controls.target.set(0,.85,0);controls.enableDamping=true;controls.dampingFactor=.085;controls.minDistance=.07;controls.maxDistance=40;controls.maxPolarAngle=Math.PI*.96;controls.addEventListener('change',()=>{dirty=true;});
  const {env,ground,platform,ring,innerRing}=createEnvironment(scene,renderer);
  const width=T.MathUtils.ceilPowerOfTwo(atlas.parts.length),data=new Float32Array(width*4),partTexture=new T.DataTexture(data,width,1,T.RGBAFormat,T.FloatType);partTexture.needsUpdate=true;
  const selectedData=new Uint8Array(width*4),selectionTexture=new T.DataTexture(selectedData,width,1);selectionTexture.needsUpdate=true;
  const materials:T.Material[]=[],geometries:T.BufferGeometry[]=[],pickers:(T.Mesh|undefined)[]=[],centers=atlas.parts.map(p=>new T.Vector3().fromArray(p.bounds[0]).add(new T.Vector3().fromArray(p.bounds[1])).multiplyScalar(.5));
  const offsets:T.Vector3[]=[],bounds=atlas.parts.map(p=>new T.Box3(new T.Vector3().fromArray(p.bounds[0]),new T.Vector3().fromArray(p.bounds[1])));
  let packingWidth=1,packingHeight=1;
  const markerPositions=new Float32Array(atlas.parts.length*3),markerGeometry=new T.BufferGeometry();markerGeometry.setAttribute('position',new T.BufferAttribute(markerPositions,3));
  const markerMaterial=new T.PointsMaterial({color:0xffffff,size:5,sizeAttenuation:false,transparent:true,opacity:.72,depthTest:false});
  markerMaterial.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif (distance(gl_PointCoord, vec2(0.5)) > 0.5) discard;');};
  const markers=new T.Points(markerGeometry,markerMaterial);markers.frustumCulled=false;markers.renderOrder=10;markers.visible=false;atlasRoot.add(markers);
  const hover=document.createElement('div');hover.className='part-hover';hover.setAttribute('role','tooltip');hover.hidden=true;el.appendChild(hover);
  let targets:HoverTarget[]=[];
  const findTarget=(x:number,y:number,radius:number)=>findHoverTarget(targets,x,y,radius);
  const materialFor=(system:string)=>{const m=createPartMaterial(system,{partTexture,selectionTexture,width});materials.push(m);return m;};
  const mats=new Map(SYSTEMS.map(s=>[s.id,materialFor(s.id)]));
  let loaded=0;
  const loadChunk=async(ci:number)=>{
   if(typeof DecompressionStream==='undefined')throw new Error('This browser is too old to load the 3D anatomy. Please update to a current version of Chrome, Safari, Firefox, or Edge.');
   const chunk=atlas.chunks[ci];if(!chunk.gzip)throw new Error('An anatomy file is missing from the manifest.');
   const response=await fetch(chunk.gzip,{signal:abort.signal});const buffer=await decodeModelResponse(response,chunk.bytes);if(disposed)return;
   const groups=new Map<string,T.BufferGeometry[]>();
   atlas.parts.forEach((p,i)=>{
    if(p.chunk!==ci)return;
    const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(buffer,p.positions,p.vertexCount*3),3));
    // GPU normalized signed-short normals keep the complete atlas compact in memory.
    g.setAttribute('normal',new T.BufferAttribute(new Int16Array(buffer,p.normals,p.vertexCount*3),3,true));g.setIndex(new T.BufferAttribute(new Uint32Array(buffer,p.indices,p.indexCount),1));
    g.boundingBox=bounds[i].clone();g.computeBoundingSphere();const pick=new T.Mesh(g);pick.matrixAutoUpdate=false;pickers[i]=pick;geometries.push(g);
    g.setAttribute('partIndex',new T.BufferAttribute(new Float32Array(p.vertexCount).fill(i),1));
    const list=groups.get(p.system)??[];list.push(g);groups.set(p.system,list);
   });
   groups.forEach((gs,system)=>{const geometry=mergeGeometries(gs,false);if(!geometry)throw new Error('Could not assemble anatomy geometry.');geometries.push(geometry);const mesh=new T.Mesh(geometry,mats.get(system as never));mesh.frustumCulled=false;atlasRoot.add(mesh);});
   lastState=null;loaded++;onProgress(Math.round(loaded/atlas.chunks.length*100));dirty=true;
  };
  (async()=>{try{let cursor=0;await Promise.all(Array.from({length:3},async()=>{while(cursor<atlas.chunks.length){const i=cursor++;await loadChunk(i);}}));if(!disposed){ready=true;dirty=true;}}catch(e){if(!disposed)onError(e instanceof Error&&e.message?e.message:'Could not load the anatomy.');}})();
  const fit=(view:string,extent=0)=>{applyFit(camera,controls,{width:el.clientWidth,height:el.clientHeight},packingWidth,packingHeight,view,extent);dirty=true;};
  const resize=()=>{if(renderer.xr.isPresenting)return;layoutKey='';lastState=null;renderer.setPixelRatio(Math.min(devicePixelRatio,el.clientWidth<768||el.clientHeight<600?1.5:2));camera.aspect=el.clientWidth/el.clientHeight;camera.updateProjectionMatrix();renderer.setSize(el.clientWidth,el.clientHeight);fit(latest.current.view,amount);};const observer=new ResizeObserver(resize);observer.observe(el);
  const raycaster=new T.Raycaster(),pointer=new T.Vector2(),tap=new PointerTap(),picking:AnatomyPickingContext={parts:atlas.parts,pickers,bounds,partState:data,atlasRoot};
  const down=(e:PointerEvent)=>{hover.hidden=true;tap.down(e.pointerId,e.clientX,e.clientY,e.pointerType==='touch'?12:5);};
  const move=(e:PointerEvent)=>{tap.move(e.pointerId,e.clientX,e.clientY);if(e.buttons||amount<.5||e.pointerType==='touch'){hover.hidden=true;return;}const rect=el.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top,index=findTarget(x,y,12);hover.hidden=index<0;renderer.domElement.style.cursor=index<0?'grab':'pointer';if(index>=0){hover.textContent=atlas.parts[index].name;hover.style.left=`${Math.max(8,Math.min(x+14,el.clientWidth-260))}px`;hover.style.top=`${Math.max(8,Math.min(y+18,el.clientHeight-55))}px`;}};
  const cancel=(e:PointerEvent)=>tap.cancel(e.pointerId);
  const up=(e:PointerEvent)=>{
   const validTap=tap.up(e.pointerId,e.clientX,e.clientY);if(!validTap||!ready)return;const rect=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);raycaster.setFromCamera(pointer,camera);
   let found=pickAnatomy(raycaster.ray,picking)?.index??-1;
   if(found<0&&amount>.45)found=findTarget(e.clientX-rect.left,e.clientY-rect.top,e.pointerType==='touch'?24:16);if(found>=0){hover.hidden=true;select.current(atlas.parts[found].id);}
  };
  renderer.domElement.addEventListener('pointerdown',down);renderer.domElement.addEventListener('pointermove',move);renderer.domElement.addEventListener('pointerup',up);renderer.domElement.addEventListener('pointercancel',cancel);
  const controllerRay=new T.Ray(),spatialUI=createXRSpatialUI(scene),partIndices=new Map(atlas.parts.map((part,index)=>[part.id,index]));let xrHover=-1,manipulator:AtlasManipulator;
  const setXRHover=(index:number)=>{if(index===xrHover)return;if(xrHover>=0)selectedData[xrHover*4]=latest.current.selected.includes(atlas.parts[xrHover].id)?255:0;xrHover=index;if(index>=0&&selectedData[index*4]===0)selectedData[index*4]=128;selectionTexture.needsUpdate=true;dirty=true;};
  const inputHit=(input:XRControllerInput)=>{const ray=rayFromController(input.targetRay,controllerRay),ui=spatialUI.pick(ray);return {ui,anatomy:ui||!ready?null:pickAnatomy(ray,picking)};};
  const activateInput=(input:XRControllerInput)=>{const hit=inputHit(input);if(hit.ui){xrAction.current(hit.ui.action);return;}if(hit.anatomy){setXRHover(-1);select.current(atlas.parts[hit.anatomy.index].id);}};
  const handGrabbing=[false,false];
  const startHandGrab=(input:XRControllerInput)=>{handGrabbing[input.index]=true;input.grabbing=true;manipulator.start(input);};
  const onHandPinchStart=(input:XRControllerInput)=>{if(manipulator.active()){startHandGrab(input);return;}const hit=inputHit(input);if(hit.ui){xrAction.current(hit.ui.action);return;}if(hit.anatomy){setXRHover(-1);select.current(atlas.parts[hit.anatomy.index].id);return;}startHandGrab(input);};
  const onHandPinchEnd=(input:XRControllerInput)=>{if(!handGrabbing[input.index])return;handGrabbing[input.index]=false;input.grabbing=false;manipulator.end(input);};
  const controllers=createXRControllers(renderer,scene,{onSelect:activateInput,onGrabStart:input=>manipulator.start(input),onGrabEnd:input=>manipulator.end(input)}),hands=createXRHands(renderer,scene,controllers,{onPinchStart:onHandPinchStart,onPinchEnd:onHandPinchEnd});manipulator=createAtlasManipulator(atlasRoot);
  const updateXRControllers=()=>{let hovered=-1,uiHover:XRUIAction|null=null;controllers.inputs.forEach(input=>{if(!input.connected)return;if(input.grabbing){input.rayLine.visible=false;return;}input.rayLine.visible=true;const hit=inputHit(input);input.rayLine.scale.z=hit.ui?.distance??hit.anatomy?.distance??1.8;if(!uiHover&&hit.ui)uiHover=hit.ui.action;if(hovered<0&&!hit.ui&&hit.anatomy)hovered=hit.anatomy.index;});spatialUI.setHover(uiHover);setXRHover(hovered);};
  /** Recompute packing cells whenever the visible set or aspect changes, then refill the state buffers. */
  const updateExplosion=(s:SceneState)=>{
   const visible=new Set(s.visible),selection=new Set(s.selected);
   const visibleParts=atlas.parts.filter(p=>s.isolate?selection.has(p.id):visible.has(p.system)||selection.has(p.id));
   const nextLayoutKey=visibleParts.map(p=>p.id).join(',')+':'+camera.aspect.toFixed(3);
   if(nextLayoutKey!==layoutKey){const layout=createExplosionLayout(visibleParts,camera.aspect);packingWidth=layout.width;packingHeight=layout.height;atlas.parts.forEach((p,i)=>{const cell=layout.cells.get(p.id);offsets[i]=cell?new T.Vector3(cell.x,cell.y+.85,0):centers[i].clone();});layoutKey=nextLayoutKey;if(amount>.05&&!s.isolate)fit(s.view,Math.max(0,(amount-.3)/.7));}
   applyExplosion({parts:atlas.parts,centers,offsets,pickers,systems:SYSTEMS,data,selectedData,markerPositions,amount,isolate:s.isolate,visible,selection});
   if(xrHover>=0&&selectedData[xrHover*4]===0)selectedData[xrHover*4]=128;
   partTexture.needsUpdate=true;selectionTexture.needsUpdate=true;markerGeometry.attributes.position.needsUpdate=true;lastState=s;dirty=true;
  };
  /** Frame the isolated selection inside the screen area the surrounding UI leaves free. */
  const frameIsolated=(s:SceneState)=>{
   const box=new T.Box3();atlas.parts.forEach((p,i)=>{if(s.selected.includes(p.id))box.union(bounds[i].clone().translate(new T.Vector3(data[i*4],data[i*4+1],data[i*4+2])));});
   if(box.isEmpty())return;
   const center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3());const w=el.clientWidth,h=el.clientHeight;
   const viewport={width:w,height:h},f=isolateFrame(viewport,!!s.inspectorOpen,()=>({sheetTop:document.querySelector('.detail-sheet')?.getBoundingClientRect().top,headerBottom:document.querySelector('.identity')?.getBoundingClientRect().bottom}));
   camera.setViewOffset(w,h,w/2-(f.left+f.right)/2,h/2-(f.top+f.bottom)/2,w,h);
   const distance=isolateDistance(size,viewport,f,camera.fov,camera.aspect);
   controls.maxDistance=Math.max(40,distance*2);controls.target.copy(center);camera.position.copy(center).add(new T.Vector3(.2,.1,1).normalize().multiplyScalar(distance));controls.update();dirty=true;
  };
  const clock=new T.Clock();let lastExtent=-1;
  const tick=(immersive=false)=>{
   if(disposed)return;const dt=Math.min(clock.getDelta(),.05),s=latest.current;
   const changed=lastState?.visible!==s.visible||lastState?.selected!==s.selected||lastState?.isolate!==s.isolate;
   const moving=Math.abs(amount-s.explode)>.0001;
   if(moving){amount=T.MathUtils.damp(amount,s.explode,8,dt);dirty=true;}
   if(changed||moving||lastExtent<0){updateExplosion(s);lastExtent=amount;}
   if(immersive){manipulator.update();hands.update();const selectedIndex=s.selected[0]?partIndices.get(s.selected[0]):-1,selectedPart=selectedIndex===undefined||selectedIndex<0?undefined:atlas.parts[selectedIndex];spatialUI.update({mode:xrMode??'mr',selectedName:selectedPart?.name,selectedSystem:SYSTEMS.find(system=>system.id===selectedPart?.system)?.name,selectedDescription:selectedPart?explanation(selectedPart.name,selectedPart.system):undefined,isolated:s.isolate});updateXRControllers();}
   if(!immersive&&(s.view!==lastView||s.reset!==lastReset)){fit(s.view,amount);lastView=s.view;lastReset=s.reset;}
   if(!immersive&&moving&&!s.isolate)fit(amount>.5?'front':s.view,Math.max(0,(amount-.3)/.7));
   const isolateKey=s.isolate?s.selected.join(',')+':'+s.reset+':'+s.inspectorOpen+':'+camera.aspect:'';
   if(!immersive&&(isolateKey!==lastIsolate||(s.isolate&&moving))){
    if(s.isolate)frameIsolated(s);
    else if(lastIsolate){camera.clearViewOffset();fit(s.view,amount);}
    lastIsolate=isolateKey;
   }
   controls.enabled=!immersive;controls.enableRotate=amount<.8;controls.mouseButtons.LEFT=amount<.8?T.MOUSE.ROTATE:T.MOUSE.PAN;controls.touches.ONE=amount<.8?T.TOUCH.ROTATE:T.TOUCH.PAN;ground.visible=xrMode!=='mr'&&amount<.5&&!s.isolate;platform.visible=ring.visible=innerRing.visible=xrMode!=='mr'&&amount<.5&&!s.isolate;markers.visible=amount>.75;controls.autoRotate=!immersive&&s.rotate&&!s.isolate&&amount<.4;controls.autoRotateSpeed=.65;controls.update();if(controls.autoRotate)dirty=true;
   if(dirty||immersive){renderer.render(scene,camera);if(immersive)diagnostics.frame({renderer,mode:xrMode??'desktop',loadedChunks:loaded,totalChunks:atlas.chunks.length,visibleSystems:s.isolate&&s.selected.length?1:s.visible.length});targets=!immersive&&amount>.45?buildHoverTargets({parts:atlas.parts,centers,data,camera,width:el.clientWidth,height:el.clientHeight}):[];dirty=false;}
  };
  const animate=()=>{if(disposed||xrSession)return;frame=requestAnimationFrame(animate);tick(false);};
  const resetPlacement=()=>{manipulator.clear();atlasRoot.position.set(0,0,-1.8);atlasRoot.rotation.set(0,0,0);atlasRoot.scale.setScalar(1);atlasRoot.updateMatrixWorld(true);dirty=true;};resetXRPlacement.current=()=>{/* Only a headset session moves the body; on a screen it stands at the origin. */if(xrSession)resetPlacement();};
  const restoreDesktop=()=>{renderer.setAnimationLoop(null);setXRHover(-1);controllers.reset();hands.reset();manipulator.clear();handGrabbing[0]=handGrabbing[1]=false;spatialUI.group.visible=false;xrMode=null;atlasRoot.position.set(0,0,0);atlasRoot.rotation.set(0,0,0);atlasRoot.scale.setScalar(1);renderer.setClearColor('#0b4a4f',1);controls.enabled=true;clock.start();resize();fit(latest.current.view,amount);dirty=true;animate();};
  const sessionEnded=()=>{if(!xrSession)return;xrSession=null;if(!disposed){restoreDesktop();xrEnd.current();}};
  enterXR.current=async(mode)=>{if(disposed||xrStarting||xrSession)return;xrStarting=true;try{const session=await createXRSession(mode);if(disposed){await session.end();return;}cancelAnimationFrame(frame);frame=0;xrSession=session;xrMode=mode;session.addEventListener('end',sessionEnded,{once:true});renderer.xr.setReferenceSpaceType('local-floor');renderer.xr.setFramebufferScaleFactor(.85);await renderer.xr.setSession(session);renderer.xr.setFoveation(.5);resetPlacement();spatialUI.group.visible=true;renderer.setClearColor(mode==='mr'?0x000000:0x171a1d,mode==='mr'?0:1);hover.hidden=true;clock.start();renderer.setAnimationLoop(()=>tick(true));dirty=true;xrStart.current(mode);}catch(error){if(xrSession){xrSession.removeEventListener('end',sessionEnded);const failed=xrSession;xrSession=null;await failed.end().catch(()=>{});restoreDesktop();}xrError.current(xrSessionError(mode,error));}finally{xrStarting=false;}};
  exitXR.current=async()=>{if(xrSession)await xrSession.end();};
  switchXR.current=async mode=>{if(xrMode===mode)return;if(xrSession)await xrSession.end();await enterXR.current(mode);};
  animate();
  const contextLost=(e:Event)=>{e.preventDefault();onError('The 3D session was paused by your device. Reload to continue.');};renderer.domElement.addEventListener('webglcontextlost',contextLost);
  return()=>{disposed=true;abort.abort();enterXR.current=async()=>{};exitXR.current=async()=>{};switchXR.current=async()=>{};resetXRPlacement.current=()=>{};cancelAnimationFrame(frame);renderer.setAnimationLoop(null);if(xrSession)void xrSession.end();observer.disconnect();diagnostics.dispose();spatialUI.dispose();hands.dispose();controllers.dispose();manipulator.clear();handGrabbing[0]=handGrabbing[1]=false;controls.dispose();geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());scene.traverse(o=>{if(o instanceof T.Mesh&&!geometries.includes(o.geometry)){o.geometry.dispose();const ms=Array.isArray(o.material)?o.material:[o.material];ms.forEach(m=>m.dispose());}});env.dispose();partTexture.dispose();selectionTexture.dispose();markerGeometry.dispose();markerMaterial.dispose();hover.remove();renderer.dispose();renderer.domElement.remove();};
 },[atlas]);
 return <div className="scene" ref={host}/>;
});
export default AnatomyScene;
