// El plan de origen (org) determina los permisos; leadOrg solo indica quién dirige.
const order=['iglesia','femenil','juvenil'];
const names={iglesia:'Iglesia en general',femenil:'Sociedad Femenil',juvenil:'Sociedad Juvenil'};
export const leadChoices=[
 ['','Automática (según actividad y responsable)'],
 ['iglesia',names.iglesia],['femenil',names.femenil],['juvenil',names.juvenil],
 ['iglesia+femenil','Iglesia y Femenil'],['iglesia+juvenil','Iglesia y Juvenil'],
 ['femenil+juvenil','Femenil y Juvenil'],['iglesia+femenil+juvenil','Iglesia, Femenil y Juvenil']
];
const labels=new Map(leadChoices.slice(1));
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
const participation=/\b(?:con (?:el |la )?(?:apoyo|participacion|colaboracion|ayuda|acompanamiento)\s+(?:de |del )?|con la presencia de |participan?\b|apoyan?\b|en colaboracion con |en coordinacion con |junto con )/;
function mentions(text){
 const t=norm(text),set=new Set();
 if(/\b(?:iglesia|consejo(?: local)?|local|diaconis[az]|diaconiz[az]|diaconos?|ancianos?|pastor(?:al)?)\b/.test(t)||/^general\.?$/.test(t))set.add('iglesia');
 if(/\b(?:femenil(?:es)?|vencedoras por cristo|sociedad de damas)\b/.test(t))set.add('femenil');
 if(/\b(?:juvenil(?:es)?|candeleros de oro|jovenes)\b/.test(t))set.add('juvenil');
 if(/\bsociedades\b/.test(t)){set.add('femenil');set.add('juvenil')}
 return order.filter(o=>set.has(o)).join('+');
}
function explicit(text){
 const t=norm(text);
 const marker=/\b(?:dirigid[ao]s? por|coordinad[ao]s? por|organizad[ao]s? por|bajo la direccion de|a cargo de|dirige[n]?|organiza[n]?|coordina[n]?)\s*[:\-]?\s*/g;
 const hits=[...t.matchAll(marker)];
 if(!hits.length)return '';
 const m=hits.at(-1),tail=t.slice(m.index+m[0].length).split(participation)[0];
 return mentions(tail);
}
function societyTitle(text){
 // Un título organizativo claro, no una mera aparición del nombre en una descripción.
 const t=norm(text).split(participation)[0];
 const m=t.match(/\b(?:aniversario|sesion|reunion|capacitacion|culto|retiro|convivencia|congreso|encuentro|actividad)\s+(?:(?:especial|anual)\s+)?(?:(?:de|del|para)\s+)?(?:(?:la|el)\s+)?(?:sociedad(?:es)?\s+)?(femenil(?:es)?|juvenil(?:es)?|de damas|de jovenes)\b/);
 if(!m)return '';
 return mentions(m[1].includes('damas')?'sociedad de damas':m[1]);
}
export function inferredLead(row={}){
 const activity=norm(row.activity),responsible=norm(row.responsible);
 const directed=explicit(responsible)||explicit(activity);
 if(directed)return directed;
 const assigned=mentions(responsible.split(participation)[0]);
 const named=societyTitle(activity);
 // Si el título identifica a una sociedad y la responsabilidad solo dice
 // "iglesia en general", la indicación genérica no reemplaza la sociedad.
 const generic=/^(?:iglesia(?:\s+(?:en\s+)?general)?|general)\.?$/.test(responsible);
 if(named&&(!assigned||generic))return named;
 return assigned||named||(order.includes(row.org)?row.org:'');
}
export function leadKey(row={}){return labels.has(row.leadOrg)?row.leadOrg:inferredLead(row)}
export function leadLabel(row={}){return labels.get(leadKey(row))||'Sin asignar'}
