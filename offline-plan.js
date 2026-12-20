import {clone,equal,merge3,read,store,downloadJSON,connectStatus,locked} from './offline-core.js';
const KEY='plan-offline-queue-v981-', KNOWN='plan-offline-known-v981';
const DELETED=Symbol('delete-field');
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const copy=v=>clone(v);
const setPath=(target,path,value)=>{const parts=path.split('.');let cur=target;for(const k of parts.slice(0,-1)){if(!obj(cur[k]))cur[k]={};cur=cur[k]}const k=parts.at(-1);if(value===DELETED)delete cur[k];else cur[k]=clone(value)};
const getPath=(source,path)=>path.split('.').reduce((x,k)=>x?.[k],source);
function mergeFields(target,source){
 for(const [k,v] of Object.entries(source)){if(v===DELETED)delete target[k];else if(obj(v)&&Object.keys(v).length){if(!obj(target[k]))target[k]={};mergeFields(target[k],v)}else target[k]=clone(v)}
 return target;
}
export function mutate(before,op){
 if(op.kind==='delete')return null;
 if(op.kind==='update'&&!before)throw Error('No existe el documento que desea modificar.');
 if(op.kind==='update'){const out=clone(before);for(const [k,v] of Object.entries(op.value))setPath(out,k,v);return out}
 if(op.options?.mergeFields){const out=clone(before||{});for(const k of op.options.mergeFields)setPath(out,k,getPath(op.value,k));return out}
 if(op.options?.merge)return mergeFields(clone(before||{}),op.value);
 return clone(op.value);
}
export function createOfflinePlans({db,auth,can,remoteTransaction,doc,refresh,statusEl,onError}){
 const server=new Map(),known=new Set(read(KNOWN,[])),live=new Set(),active=new Set();
 let syncing=false,problem='',lastFailure='',timer,storageError=false;
 const uid=()=>auth()?.currentUser?.uid;
 const key=()=>uid()?KEY+uid():null;
 const queue=()=>key()?read(key(),[]):[];
 const pending=()=>queue().length;
 const orgOf=path=>path.split('/')[1];
 const allowed=path=>/^planes\/(iglesia|femenil|juvenil)\/actividades\/[^/]+$/.test(path)&&can(orgOf(path));
 function status(){
  let text,type='info';if(storageError){text='No se pudo guardar localmente. Descargue un respaldo.';type='error'}
  else if(problem&&pending()){text='Conflicto · '+problem+' · borrador conservado';type='error'}
  else if(pending()){text=(navigator.onLine?'Guardado en este dispositivo':'Sin conexión')+' · '+pending()+' operación(es) pendientes'+(lastFailure?' · '+lastFailure:'');type='pending'}
  else if(!navigator.onLine||live.size<3){text=known.size?'Copia local · '+(!navigator.onLine?'sin conexión':'esperando conexión a Firebase'):'Esperando primera descarga de documentos';type='pending'}
  else text='Documentos sincronizados con Firebase';
  connectStatus(statusEl,text,type);backup.hidden=!pending();discard.hidden=!problem||!pending();retry.hidden=!pending();
 }
 const backup=document.createElement('button');backup.type='button';backup.textContent='Respaldo pendiente';backup.hidden=true;
 const discard=document.createElement('button');discard.type='button';discard.textContent='Resolver conflicto';discard.hidden=true;
 const retry=document.createElement('button');retry.type='button';retry.textContent='Sincronizar ahora';retry.hidden=true;
 statusEl.insertAdjacentElement('afterend',backup);backup.after(retry,discard);
 const saveBackup=()=>downloadJSON('plan-trabajo-pendiente.json',{uid:uid(),operations:queue()});
 backup.onclick=saveBackup;retry.onclick=()=>{lastFailure='';problem='';status();sync()};
 discard.onclick=()=>{if(!pending())return;saveBackup();if(confirm('Se inició la descarga de una copia de los cambios pendientes. Compruebe que se guardó. ¿Quitar el borrador local y volver a los documentos publicados?')){localStorage.removeItem(key());problem='';lastFailure='';refresh();status()}};
 function snapshot(o,snap){
  if(snap.metadata.fromCache&&!known.has(o)&&snap.empty)return false;
  if(!snap.metadata.fromCache){known.add(o);live.add(o);try{store(KNOWN,[...known])}catch{}}
  else live.delete(o);
  for(const path of server.keys())if(orgOf(path)===o)server.delete(path);
  for(const d of snap.docs)server.set('planes/'+o+'/actividades/'+d.id,clone(d.data()));
  active.add(o);status();return true;
 }
 function view(){
  const map=new Map(server);for(const entry of queue())for(const c of entry.changes)if(allowed(c.path)){if(c.after===null)map.delete(c.path);else map.set(c.path,clone(c.after))}
  return map;
 }
 function docs(o){return [...view()].filter(([p])=>orgOf(p)===o).map(([p,d])=>({id:p.split('/').at(-1),data:()=>clone(d)}))}
 async function add(build){
  const identity=uid();if(!identity)throw Error('Inicie sesión como administrador.');
  let result;
  await locked('felix-plan-queue-'+identity,async()=>{
   if(identity!==uid())throw Error('Cambió la sesión. Vuelva a intentar.');
   const working=view(),changes=new Map();
   const api={
    get:async ref=>{if(!allowed(ref.path)||!active.has(orgOf(ref.path)))throw Error('Descargue primero los documentos de esta organización.');const data=clone(working.get(ref.path)??null);return {exists:()=>data!==null,data:()=>clone(data??undefined)}},
    set:(ref,value,options)=>append({kind:'set',ref,value,options}),
    update:(ref,value)=>append({kind:'update',ref,value}),
    delete:ref=>append({kind:'delete',ref})
   };
   function append(op){const p=op.ref.path;if(!allowed(p)||!active.has(orgOf(p)))throw Error('No hay autorización o copia local de esta organización.');
    const prior=clone(working.get(p)??null),after=mutate(prior,op);
    changes.set(p,{path:p,before:changes.has(p)?changes.get(p).before:prior,after});
    if(after===null)working.delete(p);else working.set(p,after);return api;
   }
   result=await build(api);
   const changed=[...changes.values()].filter(c=>!equal(c.before,c.after));
   if(!changed.length)return;
   if(identity!==uid())throw Error('Cambió la sesión. Vuelva a intentar.');
   const entry={id:crypto.randomUUID(),created:new Date().toISOString(),changes:changed};
   try{store(KEY+identity,[...read(KEY+identity,[]),entry]);storageError=false}catch(e){storageError=true;status();downloadJSON('plan-cambios-no-guardados.json',entry);throw Error('No hay espacio para guardar los cambios. Se descargó un respaldo.')}
   refresh();status();
  });
  clearTimeout(timer);timer=setTimeout(sync,300);return result;
 }
 function writeBatch(){const ops=[],api={set:(...a)=>{ops.push(['set',a]);return api},update:(...a)=>{ops.push(['update',a]);return api},delete:(...a)=>{ops.push(['delete',a]);return api},commit:()=>add(tx=>{for(const [m,args] of ops)tx[m](...args)})};return api}
 async function sync(){
  if(syncing||!navigator.onLine||!uid()||!pending()||problem)return;
  const identity=uid();syncing=true;
  try{await locked('felix-plan-sync-'+identity,async()=>{
   while(navigator.onLine&&uid()===identity){
    const entry=read(KEY+identity,[])[0];if(!entry)break;
    if(entry.changes.some(c=>!allowed(c.path)))throw Error('Permisos de la organización pendientes de verificar.');
    const merged=await remoteTransaction(db(),async tx=>{
     if(uid()!==identity)throw Error('Cambió la sesión.');
     const refs=entry.changes.map(c=>doc(db(),c.path));const snaps=await Promise.all(refs.map(r=>tx.get(r)));
     const values=entry.changes.map((c,i)=>merge3(c.before,c.after,snaps[i].exists()?snaps[i].data():null,c.path));
     if(uid()!==identity)throw Error('Cambió la sesión.');
     values.forEach((v,i)=>{if(v===null)tx.delete(refs[i]);else tx.set(refs[i],v)});
     return values;
    });
    await locked('felix-plan-queue-'+identity,async()=>{
     entry.changes.forEach((c,i)=>{if(merged[i]===null)server.delete(c.path);else server.set(c.path,merged[i])});
     store(KEY+identity,read(KEY+identity,[]).filter(e=>e.id!==entry.id));
    });
    lastFailure='';if(uid()===identity){refresh();status()}
   }
  })}catch(e){if(e.code==='felix-conflict')problem=e.message;else lastFailure=e.code||e.message;status();onError?.(e)}
  finally{syncing=false;status()}
 }
 function changedAccount(startSync=true){problem='';lastFailure='';refresh();status();if(startSync)sync()}
 window.addEventListener('offline',()=>{live.clear();status()});window.addEventListener('online',()=>{status();sync()});
 window.addEventListener('storage',e=>{if(e.key===key()){refresh();status();sync()}});
 setInterval(sync,12000);status();
 return {snapshot,docs,active,pending,changedAccount,sync,setDoc:(...a)=>add(tx=>tx.set(...a)),updateDoc:(...a)=>add(tx=>tx.update(...a)),deleteDoc:(...a)=>add(tx=>tx.delete(...a)),deleteField:()=>DELETED,writeBatch,runTransaction:(_db,fn)=>add(fn)};
}
