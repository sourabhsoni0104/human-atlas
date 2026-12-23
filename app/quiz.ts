import type {Atlas,SystemId} from './anatomy';
export type QuizSetId='bones'|'muscles'|'organs';
/** What to ask, an everyday name for it, and the part names that count as right (without left/right). */
interface Question {name:string;also:string;parts:RegExp}
const q=(name:string,also:string,parts:RegExp=new RegExp(`^${name.toLowerCase()}$`)):Question=>({name,also,parts});
export const QUIZ:Record<QuizSetId,{title:string;systems:SystemId[];questions:Question[]}>={
 bones:{title:'Bones',systems:['skeletal'],questions:[
  q('Femur','thigh bone'),q('Tibia','shin bone'),q('Fibula','thin bone beside the shin bone'),q('Patella','kneecap'),q('Humerus','upper arm bone'),
  q('Radius','forearm bone on the thumb side'),q('Ulna','forearm bone on the little finger side'),q('Clavicle','collarbone'),q('Scapula','shoulder blade'),
  q('Sternum','breastbone',/^(body of sternum|manubrium|xiphoid process)$/),q('Mandible','lower jaw'),q('Sacrum','base of the spine'),q('Hip bone','side of the pelvis'),
  q('Calcaneus','heel bone'),q('Frontal bone','forehead')]},
 muscles:{title:'Muscles',systems:['muscular','skeletal','connective'],questions:[
  q('Deltoid','shoulder muscle',/ part of deltoid$/),q('Biceps brachii','front of the upper arm',/ head of biceps brachii$/),q('Triceps brachii','back of the upper arm',/ head of triceps brachii$/),
  q('Pectoralis major','large chest muscle',/ part of pectoralis major$/),q('Trapezius','upper back and neck',/ part of trapezius$/),q('Gluteus maximus','largest buttock muscle'),
  q('Rectus femoris','middle of the front of the thigh'),q('Sartorius','long strap across the thigh'),q('Vastus lateralis','outer side of the thigh'),q('Gastrocnemius','calf muscle',/ head of gastrocnemius$/),
  q('Tibialis anterior','front of the shin'),q('Sternocleidomastoid','side of the neck'),q('External oblique','side of the belly'),q('Brachioradialis','thumb side of the forearm'),q('Semitendinosus','back of the thigh')]},
 organs:{title:'Organs',systems:['cardiac','respiratory','digestive','urinary','endocrine','lymphatic'],questions:[
  q('Heart','',/^(wall of (ventricle|atrium)|cavity of (ventricle|atrium)|.*(valve))$/),q('Liver','',/(tributary of hepatic biliary tree|hepatic duct|caudate lobe of liver)$/),q('Stomach',''),q('Spleen',''),q('Kidney',''),q('Urinary bladder',''),q('Trachea','windpipe'),
  q('Gallbladder',''),q('Pancreas','',/^(pancreas|parenchyma of pancreas|pancreatic duct( tree)?)$/),q('Esophagus','food pipe'),q('Small intestine','',/^(duodenum|(proximal|middle|distal) part of (ileum|jejunum))$/),q('Large intestine','',/^(ascending|transverse|descending) colon$/)]},
};
export const plainName=(name:string)=>name.toLowerCase().replace(/\b(left|right)\b ?/g,'').trim();
export const answers=(atlas:Atlas,question:Question)=>atlas.parts.filter(p=>question.parts.test(plainName(p.name))).map(p=>p.id);
/** A shuffled round. Pass a random source to make it repeatable. */
export function newRound(set:QuizSetId,length=10,random:()=>number=Math.random){
 const order=QUIZ[set].questions.map((_,i)=>i);
 for(let i=order.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
 return order.slice(0,length);
}
