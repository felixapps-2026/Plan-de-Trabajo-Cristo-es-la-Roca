import {leadKey,leadLabel} from './org-lead.js';
const order=['iglesia','femenil','juvenil'];
export const orgName={iglesia:'Iglesia en general',femenil:'Sociedad Femenil',juvenil:'Sociedad Juvenil'};
export const leadColor=r=>{const k=leadKey(r);return k.includes('+')?'#DCFCE7':({iglesia:'#DBEAFE',femenil:'#F3E8FF',juvenil:'#FEF3C7'}[k]||'#F1F5F9')};
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/0racion/g,'oracion').replace(/[^a-z0-9]+/g,' ').trim();
const compact=s=>norm(s).replace(/\s+/g,' ');
const unique=a=>[...new Set(a)];
function timeStart(value){
 const m=String(value??'').toLowerCase().replace(/\./g,'').match(/^\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
 if(!m)return null;let h=+m[1],min=+(m[2]||0);if(h>23||min>59||m[3]&&(h<1||h>12))return null;
 if(m[3])h=h%12+(m[3]==='pm'?12:0);else if(h<13)return null;
 return h*60+min;
}
function timeComparable(a,b){
 const x=timeStart(a),y=timeStart(b);return x!==null&&y!==null?x===y:!!compact(a)&&compact(a)===compact(b);
}
function key(row){
 let x=compact(row.activity);
 const leader=leadKey(row);
 if(x==='sesion consejo local'||x==='sesion del consejo local'||x==='sesion'&&/consejo local|directiva del consejo|directiva consejo|^local$/.test(compact(row.responsible)))return 'sesion consejo local';
 x=x.replace(/\bevangelismo en general\b/g,'evangelismo general').replace(/\bdia (?:de|del|de los) diezmos\b/g,'dia de diezmos').replace(/\bdia de mision(?:es)?\b/g,'dia de misiones').replace(/\bculto (?:por el|por) ano nuevo\b/g,'culto por ano nuevo').replace(/\belaboracion (?:del|de) plan de trabajo\b/g,'elaboracion plan de trabajo');
 x=x.replace(/^capacitacion (?:general )?(?:tema )?/,'capacitacion ');
 if(leader==='iglesia'){
  if(/^retiro(?: de la iglesia huehuetenango)?$/.test(x))x='retiro de iglesia huehuetenango';
  if(/^visita a misionero(?: buxup)?$/.test(x))x='visita a misionero buxup';
  if(/^dia del evangelismo global(?: tratados)?$/.test(x))x='dia del evangelismo global';
  if(/^dia (?:del pastor y de la familia pastoral|de la familia pastoral)$/.test(x))x='dia de la familia pastoral';
  if(/^dia (?:nacional de las iglesias c a|internacional de las iglesias centroamericanas)$/.test(x))x='dia iglesias centroamericanas';
 }
 return x;
}
const knownJoint=/^(?:sesion consejo local|sesion plenaria|semana de oracion|vigilia de oracion|ayuno de oracion|devocional|noche de alabanza|dia d(?:e|el) |dia iglesias |evangelismo general|capacitacion |retiro de iglesia huehuetenango|visita a misionero buxup|cumpleanos del pastor|primicia|escuelita biblica de vacaciones|elaboracion plan de trabajo|culto por ano nuevo)/;
function compatible(a,b,k,ambiguous){
 if(a.consolidateSeparate===true||b.consolidateSeparate===true||a.org===b.org||a.date!==b.date||!!a.undated!==!!b.undated||a.endDate&&b.endDate&&a.endDate!==b.endDate)return false;
 const ak=leadKey(a),bk=leadKey(b),sameLead=!!ak&&ak===bk;
 const union=unique([...ak.split('+'),...bk.split('+')]).filter(Boolean);
 const shared=union.includes('iglesia')&&(ak.includes('+')||bk.includes('+'));
 // A shared title is not enough when two societies have separately assigned events.
 if(!sameLead&&!shared){
  if(!(k==='sesion plenaria'&&union.includes('iglesia')&&a.org!==b.org))return false;
 }
 if(timeComparable(a.time,b.time))return true;
 if(ambiguous)return false;
 // Recurring services can legitimately occur twice on the same date.
 if(/^(?:devocional|vigilia de oracion|ayuno de oracion|noche de alabanza|evangelismo general)$/.test(k)&&timeStart(a.time)!==null&&timeStart(b.time)!==null)return false;
 // Only merge differing/unspecified times for known calendar activities
 // with compatible responsibility (or the explicit shared plenary).
 return knownJoint.test(k)&&(sameLead||shared||k==='sesion plenaria');
}
const cents=r=>{const n=Number(r?.budget);return Number.isFinite(n)?Math.round(n*100):0};
export const totalMoney=rs=>rs.reduce((sum,r)=>sum+cents(r),0)/100;
export const money=n=>'Q '+(Number(n)||0).toFixed(2);
function orderSources(list){
 // Prefer a manually assigned director, then the common director's plan.
 let keys=list.map(leadKey),manual=list.find(r=>r.leadOrg&&leadKey(r)===r.leadOrg);
 let key=manual?leadKey(manual):(keys.find(k=>k.includes('+'))||keys[0]||'iglesia');
 let primary=key.includes('+')?'iglesia':key;
 return [...list].sort((a,b)=>(a.org===primary?0:1)-(b.org===primary?0:1)||order.indexOf(a.org)-order.indexOf(b.org)||String(a.id).localeCompare(String(b.id)));
}
function distinctive(raw){
 return compact(raw).replace(/\b(?:sociedades?|iglesia|general|local|femenil(?:es)?|juvenil(?:es)?|vencedoras por cristo|candeleros de oro|en|de|del|la|el|y|las|los|e)\b/g,' ').replace(/\s+/g,' ').trim();
}
export function combinedResponsible(row){
 const label=leadLabel(row),lead=leadKey(row).split('+');
 const identifies={iglesia:/\b(?:iglesia|consejo local|local)\b/,femenil:/\b(?:femenil|vencedoras por cristo)\b/,juvenil:/\b(?:juvenil|candeleros de oro)\b/};
 const rawList=[String(row.responsible??''),...(row._sources||[]).map(r=>String(r.responsible??''))];
 const specific=[],signatures=[];
 const subset=(a,b)=>a.split(' ').every(token=>b.split(' ').includes(token));
 for(let raw of rawList){
  raw=raw.trim().replace(/\s*\n\s*/g,', ');
  const sig=distinctive(raw);if(!sig)continue;
  const same=signatures.indexOf(sig);
  if(same>=0){if(raw.length>specific[same].length)specific[same]=raw;continue}
  if(signatures.some(s=>subset(sig,s)))continue;
  for(let i=signatures.length-1;i>=0;i--)if(subset(signatures[i],sig)){signatures.splice(i,1);specific.splice(i,1)}
  signatures.push(sig);specific.push(raw);
 }
 if(!specific.length)return label;
 const first=compact(specific[0]);
 const communicatesLead=lead.every(o=>identifies[o]?.test(first));
 return (communicatesLead?'':label+' — ')+specific.join('; ');
}

function materialize(list){
 const ordered=orderSources(list),primary=ordered[0],out={...primary,_consolidated:true,_sources:ordered};
 // For a shared event prefer the lead's amount; if it has none, use the first
 // nonzero source amount. Never silently add potentially duplicated estimates.
 const budgetRow=cents(primary)!==0?primary:ordered.find(r=>cents(r)!==0)||primary;
 out.budget=cents(budgetRow)/100;
 if(!String(primary.time??'').trim())out.time=ordered.find(r=>String(r.time??'').trim())?.time||'';
 if(!primary.endDate)out.endDate=ordered.find(r=>r.endDate)?.endDate||'';
 const explicit=ordered.find(r=>r.leadOrg&&leadKey(r)===r.leadOrg);
 if(explicit)out.leadOrg=explicit.leadOrg;
 else{const shared=ordered.find(r=>leadKey(r).includes('+'));if(shared)out.leadOrg=leadKey(shared)}
 out._budgetConflict=unique(ordered.map(cents)).length>1;
 const times=ordered.map(r=>r.time).filter(v=>String(v??'').trim());
 out._timeConflict=times.length>1&&times.some(t=>!timeComparable(t,times[0]));
 out._budgetSource=budgetRow.org;
 return out;
}
export function consolidateRows(rows,compare){
 const buckets=new Map();
 for(const r of rows){const k=key(r),id=[r.date,k,!!r.undated].join('|');if(!buckets.has(id))buckets.set(id,{k,rs:[]});buckets.get(id).rs.push(r)}
 const out=[];
 for(const {k,rs} of buckets.values()){
  const groups=[],counts={};for(const r of rs)counts[r.org]=(counts[r.org]||0)+1;
  const ambiguous=Object.values(counts).some(n=>n>1);
  for(const r of [...rs].sort((a,b)=>order.indexOf(a.org)-order.indexOf(b.org)||String(a.id).localeCompare(String(b.id)))){
   const candidates=groups.filter(g=>g.every(t=>compatible(t,r,k,ambiguous)));
   if(candidates.length===1)candidates[0].push(r);else groups.push([r]);
  }
  out.push(...groups.map(materialize));
 }
 return out.sort(compare||((a,b)=>a.date.localeCompare(b.date)||(timeStart(a.time)??1440)-(timeStart(b.time)??1440)));
}
export function conflictNote(rs){
 const budget=rs.some(r=>r._budgetConflict),time=rs.some(r=>r._timeConflict);
 return [budget?'* Presupuestos distintos entre planes: se contabiliza únicamente el importe mostrado; revisar las fuentes.':'',time?'† Horarios distintos entre planes: se muestra el horario del plan principal; verificar.':''].filter(Boolean).join(' ');
}
export function sourceDescription(r){
 return (r._sources||[r]).map(s=>orgName[s.org]+': '+(s.time||'Sin hora')+' · '+money(cents(s)/100)).join('\n');
}
