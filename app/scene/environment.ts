import * as T from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
/**
 * Studio lighting plus the ground/platform/ring set the desktop view stands on.
 * Meshes are added to `scene`; only the generated environment map needs an explicit dispose.
 */
export function createEnvironment(scene:T.Scene,renderer:T.WebGLRenderer){
 const pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment(),env=pmrem.fromScene(room,.04);scene.environment=env.texture;room.dispose();pmrem.dispose();
 scene.add(new T.HemisphereLight(0xffffff,0xa7acb2,1.05));
 const key=new T.DirectionalLight(0xfffaf4,2.3);key.position.set(-2,4,3);scene.add(key);
 const rim=new T.DirectionalLight(0xe9f0ff,1.8);rim.position.set(2,2,-3);scene.add(rim);
 const ground=new T.Mesh(new T.CircleGeometry(30,96),new T.MeshBasicMaterial({color:0x0b4a4f,toneMapped:false}));ground.rotation.x=-Math.PI/2;ground.position.y=-.019;scene.add(ground);
 const platform=new T.Mesh(new T.CylinderGeometry(.68,.7,.028,100),new T.MeshBasicMaterial({color:0x146168,toneMapped:false}));platform.position.y=-.016;scene.add(platform);
 const ring=new T.Mesh(new T.RingGeometry(.63,.632,128),new T.MeshBasicMaterial({color:0xffd45c,toneMapped:false,transparent:true,opacity:.9,side:T.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=.001;scene.add(ring);
 const innerRing=new T.Mesh(new T.RingGeometry(.55,.551,128),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.12,side:T.DoubleSide}));innerRing.rotation.x=-Math.PI/2;innerRing.position.y=.001;scene.add(innerRing);
 return {env,ground,platform,ring,innerRing};
}
