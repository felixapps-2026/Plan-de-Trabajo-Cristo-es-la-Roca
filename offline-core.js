// Comparación y conciliación de documentos JSON, sin reemplazar cambios independientes.
export const clone=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k);
export function equal(a,b){
 if(a===b)return true;
 if(Array.isArray(a)&&Array.isArray(b))return a.length===b.length&&a.every((v,i)=>equal(v,b[i]));
 if(!object(a)||!object(b))return false;
 const ak=Object.keys(a),bk=Object.keys(b);return ak.length===bk.length&&ak.every(k=>own(b,k)&&equal(a[k],b[k]));
}
export function merge3(base,local,remote,path='documento'){
 if(equal(local,base))return clone(remote);
 if(equal(remote,base)||equal(local,remote))return clone(local);
 if(object(local)&&object(remote)&&(base===undefined||object(base))){
  const out={};for(const k of new Set([...Object.keys(base||{}),...Object.keys(local),...Object.keys(remote)])){
   const v=merge3(base?.[k],local[k],remote[k],path+'/'+k);if(v!==undefined)Object.defineProperty(out,k,{value:v,enumerable:true,writable:true,configurable:true});
  }return out;
 }
 throw Object.assign(new Error('Conflicto en '+path),{code:'felix-conflict'});
}
export function read(key,fallback){try{const raw=localStorage.getItem(key);return raw===null?fallback:JSON.parse(raw)}catch{return fallback}}
export function store(key,value){localStorage.setItem(key,JSON.stringify(value));}
export function downloadJSON(name,value){const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500)}
export function connectStatus(el,message,type='info'){if(!el)return;el.textContent=message;el.dataset.state=type;el.style.color=type==='error'?'#b42318':type==='pending'?'#956000':'inherit';}
export function locked(name,fn){return navigator.locks?.request?navigator.locks.request(name,fn):fn()}
