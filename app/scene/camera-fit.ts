import * as T from 'three';
export interface ViewportMetrics {width:number;height:number}
export interface FitPlan {distance:number;direction:T.Vector3;target:T.Vector3}
export interface IsolateFrame {left:number;right:number;top:number;bottom:number}
export interface IsolateRects {sheetTop?:number;headerBottom?:number}
/** Camera placement for a named view at an explode extent. Pure: only reads the given metrics. */
export function planFit(view:string,extent:number,viewport:ViewportMetrics,fov:number,packingWidth:number,packingHeight:number):FitPlan{
 const mobile=viewport.width<768,normalDistance=mobile?Math.max(4.5,1.8*viewport.height/Math.max(160,viewport.height-350)/(2*Math.tan(T.MathUtils.degToRad(fov/2)))):4;
 const reservedHeight=mobile?350:270;const availableAspect=Math.max(.35,(viewport.width-(mobile?40:340))/Math.max(160,viewport.height-reservedHeight));const atlasDistance=Math.max(packingHeight,packingWidth/availableAspect)/(2*Math.tan(T.MathUtils.degToRad(fov/2)))*(viewport.height/Math.max(160,viewport.height-reservedHeight))*1.08;
 const distance=T.MathUtils.lerp(normalDistance,Math.max(.2,atlasDistance),extent);if(extent>.8)view='front';
 const direction=view==='front'?new T.Vector3(0,.02,1):view==='back'?new T.Vector3(0,.02,-1):view==='side'?new T.Vector3(1,.02,0):new T.Vector3(.35,.06,1).normalize();
 const target=new T.Vector3(extent>.1&&viewport.width>767?-packingWidth*.12:0,extent>.1||mobile?.85:.68,0);
 return {distance,direction,target};
}
/** Move the orbit camera onto the plan above. */
export function applyFit(camera:T.PerspectiveCamera,controls:{target:T.Vector3;update:()=>void},viewport:ViewportMetrics,packingWidth:number,packingHeight:number,view:string,extent:number){
 const plan=planFit(view,extent,viewport,camera.fov,packingWidth,packingHeight);
 controls.target.copy(plan.target);camera.position.copy(plan.target).addScaledVector(plan.direction,plan.distance);controls.update();
}
/** Screen rectangle the isolated structure must fit inside, given the surrounding chrome. Pure when `rects` is. */
export function isolateFrame(viewport:ViewportMetrics,inspectorOpen:boolean,rects?:()=>IsolateRects):IsolateFrame{
 const w=viewport.width,h=viewport.height,mobile=w<768,landscape=w>h&&h<=600;
 let left=20,right=w-20,top=mobile?175:110,bottom=h-170;
 if(inspectorOpen){
  if(landscape){right=w-335;top=100;bottom=h-125;}
  else if(mobile){const measured=rects?.()??{};top=(measured.headerBottom??94)+16;bottom=(measured.sheetTop??h*.58-139)-16;}
  else{right=w-370;left=w>1100?285:25;}
 }
 return {left,right,top,bottom};
}
/** Orbit distance that fits `size` into the framed rectangle. Pure. */
export function isolateDistance(size:{x:number;y:number;z:number},viewport:ViewportMetrics,frame:IsolateFrame,fov:number,aspect:number){
 const availableWidth=Math.max(150,frame.right-frame.left),availableHeight=Math.max(40,frame.bottom-frame.top);
 return Math.max(.07,Math.max(size.y*viewport.height/availableHeight,size.x*viewport.width/availableWidth/aspect,size.z)/(2*Math.tan(T.MathUtils.degToRad(fov/2)))*1.35);
}
