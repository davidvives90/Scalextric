{
// ================= Configuración =================
const SB_URL='https://qglbfkdllorvozaswxbr.supabase.co';
const SB_KEY='sb_publishable_dROecGh3w-SFD_ND_zyimg_sRQd-QQF';
const BUCKET='slot-media';
const sb=supabase.createClient(SB_URL,SB_KEY);
const CAP=window.Capacitor&&window.Capacitor.Plugins||{};
if(!CanvasRenderingContext2D.prototype.roundRect)CanvasRenderingContext2D.prototype.roundRect=function(x,y,w,h){this.rect(x,y,w,h)};

// ================= Utilidades =================
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LS={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const fmt=ms=>{if(ms==null||!isFinite(ms))return '–';const s=ms/1000;if(s<60)return s.toFixed(3);const m=Math.floor(s/60);return m+':'+(s-m*60).toFixed(3).padStart(6,'0')};
const fmtL=ms=>{const s=Math.max(0,ms)/1000;if(s<60)return s.toFixed(1);const m=Math.floor(s/60);return m+':'+(s-m*60).toFixed(1).padStart(4,'0')};
const fmtD=ms=>ms==null?'':(ms>0?'+':'−')+Math.abs(ms/1000).toFixed(3);
const say=ms=>(ms/1000).toFixed(2).replace('.',',');
const toast=t=>{const e=$('#toast');e.textContent=t;e.style.display='block';clearTimeout(toast.h);toast.h=setTimeout(()=>e.style.display='none',2800)};
const pubUrl=p=>p?sb.storage.from(BUCKET).getPublicUrl(p).data.publicUrl:null;
const LANES=['int','ext'],LN={int:'Interior',ext:'Exterior'},OTHER={int:'ext',ext:'int'};
const FREEZE=4000;
const MODOS={vueltas:'Gana quien complete antes las vueltas.',tiempo:'Gana quien dé más vueltas cuando acabe el tiempo.',clasif:'Gana la vuelta más rápida antes de que acabe el tiempo.'};

let coches=[],pilotos=[],camps=[],race=null,laps=[],records=[],viewId=null,view='carrera',newMode=false,isJudge=false,modo='vueltas';
let offs=[];const offset=()=>isJudge||!offs.length?0:Math.min(...offs);
const jnow=()=>Date.now()-offset();
const seen={int:{id:null,at:0},ext:{id:null,at:0}};
let voz=LS.get('voz',false);

// ================= Modal =================
function modal(t,html){$('#mT').textContent=t;$('#mB').innerHTML=html;$('#modal').classList.remove('hide')}
const closeModal=()=>{$('#modal').classList.add('hide');$('#mB').innerHTML=''};
$('#mX').onclick=closeModal;$('#modal').onclick=e=>{if(e.target.id==='modal')closeModal()};

// ================= Voz =================
let lastSay='';
async function speak(t){
 if(!voz||!t||t===lastSay)return;lastSay=t;setTimeout(()=>{if(lastSay===t)lastSay=''},3000);
 try{if(CAP.TextToSpeech){await CAP.TextToSpeech.speak({text:t,lang:'es-ES',rate:1.05});return}}catch(e){}
 try{const u=new SpeechSynthesisUtterance(t);u.lang='es-ES';speechSynthesis.speak(u)}catch(e){}
}
function vozUI(){$('#tVoz').classList.toggle('on',voz);$('#tVozTxt').textContent=voz?'Comentarista activado':''}
$('#tVoz').onclick=()=>{voz=!voz;LS.set('voz',voz);vozUI();if(voz)speak('Comentarista activado')};vozUI();

// ================= Navegación =================
function show(v){view=v;for(const b of $$('nav button'))b.classList.toggle('on',b.dataset.v===v);
 for(const s of ['carrera','juez','garaje','hist'])$('#v-'+s).classList.toggle('hide',s!==v);
 if(v==='hist')loadHist();if(v==='garaje')renderGaraje();renderRace();scrollTo(0,0)}
for(const b of $$('nav button'))b.onclick=()=>{if(b.dataset.v==='carrera'&&viewId){viewId=null;loadRace()}show(b.dataset.v)};

// ================= Datos =================
async function loadBase(){
 const [a,b,c]=await Promise.all([sb.from('slot_coches').select('*').order('creado'),sb.from('slot_pilotos').select('*').order('nombre'),sb.from('slot_campeonatos').select('*').order('creado',{ascending:false})]);
 if(a.error)return toast('Sin conexión con la base de datos');
 coches=a.data;pilotos=b.data||[];camps=c.data||[];fillSel();renderRace();if(view==='garaje')renderGaraje();
}
async function loadRecords(){const {data}=await sb.from('slot_records').select('*');if(data)records=data}
async function loadRace(){
 let q=sb.from('slot_carreras').select('*');
 q=viewId?q.eq('id',viewId):q.order('creado',{ascending:false}).limit(1);
 const {data,error}=await q;if(error)return toast('Sin conexión con la base de datos');
 race=data[0]||null;
 if(race){const r=await sb.from('slot_vueltas').select('*').eq('carrera_id',race.id).order('num');laps=r.data||[]}else laps=[];
 await loadRecords();renderRace();judgeSync();
}
const car=id=>coches.find(c=>c.id===id);
const pil=id=>pilotos.find(p=>p.id===id);
const activeCamp=()=>camps.find(c=>c.activo);
const lapsOf=l=>laps.filter(x=>x.carril===l).sort((a,b)=>a.num-b.num);
const clean=x=>!x.manual&&!x.boxes&&!x.sin_combustible;
function recordOf(l){
 const cid=race&&race['coche_'+l];if(!cid)return null;
 const r=records.find(x=>x.coche_id===cid&&x.carril===l);
 const v=[...(r?[r.record_ms]:[]),...lapsOf(l).filter(clean).map(x=>x.tiempo_ms)];return v.length?Math.min(...v):null;
}
const avatar=(p,cls='av')=>p&&p.foto?`<img class="${cls}" src="${esc(p.foto)}" alt="">`:`<span class="${cls}">${esc((p?.nombre||'?')[0].toUpperCase())}</span>`;

// ================= Tiempo real =================
const ch=sb.channel('slot',{config:{broadcast:{self:false}}});
ch.on('broadcast',{event:'tick'},({payload})=>{if(isJudge||!payload||!payload.t)return;offs.push(Date.now()-payload.t);if(offs.length>30)offs.shift()})
.on('broadcast',{event:'luces'},({payload})=>{if(!isJudge&&payload)showLights(payload.n,payload.fs)})
.on('postgres_changes',{event:'*',schema:'public',table:'slot_vueltas'},p=>{
  const r=p.new&&p.new.carrera_id?p.new:p.old;
  if(!race||(r.carrera_id&&r.carrera_id!==race.id)){if(p.eventType==='DELETE')loadRace();return}
  if(p.eventType==='INSERT'){if(!laps.some(x=>x.id===p.new.id))laps.push(p.new)}
  else if(p.eventType==='UPDATE'){const i=laps.findIndex(x=>x.id===p.new.id);if(i>=0)laps[i]=p.new}
  else if(p.eventType==='DELETE')laps=laps.filter(x=>x.id!==p.old.id);
  renderRace();
}).on('postgres_changes',{event:'*',schema:'public',table:'slot_carreras'},p=>{
  if(viewId&&p.new&&p.new.id!==viewId)return;
  if(race&&p.new&&p.new.id===race.id){const before=race;race=p.new;onRaceChange(before);renderRace();judgeSync()}else if(!viewId)loadRace();
}).on('postgres_changes',{event:'*',schema:'public',table:'slot_coches'},loadBase)
.on('postgres_changes',{event:'*',schema:'public',table:'slot_pilotos'},loadBase)
.on('postgres_changes',{event:'*',schema:'public',table:'slot_campeonatos'},loadBase)
.subscribe(s=>{const on=s==='SUBSCRIBED';$('#net').classList.toggle('on',on);$('#net span').textContent=on?'En directo':'Reconectando';if(on)loadRace()});
const bc=(event,payload)=>{try{ch.send({type:'broadcast',event,payload})}catch(e){}};
setInterval(()=>{if(isJudge)bc('tick',{t:Date.now()})},1000);

function onRaceChange(b){
 if(!b)return;
 if(race.estado==='cuenta'&&b.estado!=='cuenta'&&!isJudge)showLights(0);
 if(race.estado!=='cuenta')hideLightsSoon();
 for(const l of LANES)if(race['falsa_'+l]&&!b['falsa_'+l])speak('Salida nula en el carril '+LN[l].toLowerCase());
 if(race.ganador&&!b.ganador){const c=car(race['coche_'+race.ganador]),p=pil(race['piloto_'+race.ganador+'_id']);speak('¡Bandera a cuadros! Gana '+(p?p.nombre+' con ':'')+(c?c.nombre:'el carril '+LN[race.ganador].toLowerCase()))}
}

// ================= Semáforo =================
function showLights(n,fs){
 const L=$('#lights');L.classList.remove('hide');const all=$$('#lights .col');
 all.forEach((c,i)=>c.querySelectorAll('i').forEach(x=>x.classList.toggle('on',n>0&&i<n)));
 $('#lightsTxt').textContent=n===-1?'¡YA!':n>0?'':'Preparados';$('#lightsTxt').style.color=n===-1?'var(--pb)':'';
 if(fs)$('#lightsFs').textContent=fs;
 if(n===-1)hideLightsSoon();
}
function hideLightsSoon(){clearTimeout(hideLightsSoon.h);hideLightsSoon.h=setTimeout(()=>{$('#lights').classList.add('hide');$('#lightsFs').textContent=''},1300)}

// ================= Preparación =================
function fillSel(){
 const oc='<option value="">Sin coche</option>'+coches.map(c=>`<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join('');
 const op='<option value="">Sin piloto</option>'+pilotos.map(p=>`<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join('');
 for(const [id,o] of [['#sCi',oc],['#sCe',oc],['#sPi',op],['#sPe',op]]){const s=$(id),v=s.value;s.innerHTML=o;s.value=v}
 const last=LS.get('setup2',null);
 if(last&&!fillSel.done&&coches.length){fillSel.done=1;for(const k in last){const e=$('#'+k);if(!e)continue;if(e.type==='checkbox')e.checked=last[k];else if(e.tagName!=='SELECT'||[...e.options].some(o=>o.value===last[k]))e.value=last[k]}if(last.modo)setModo(last.modo)}
 if(!last&&!fillSel.def&&coches.length){fillSel.def=1;$('#sCi').value=coches[0]?.id||'';$('#sCe').value=coches[1]?.id||'';$('#sPi').value=pilotos[0]?.id||'';$('#sPe').value=pilotos[1]?.id||''}
 const ac=activeCamp();$('#campBox').classList.toggle('hide',!ac);if(ac)$('#campName').textContent=ac.nombre;
}
function setModo(m){modo=m;for(const b of $$('#sModo button'))b.classList.toggle('on',b.dataset.m===m);$('#boxV').classList.toggle('hide',m!=='vueltas');$('#boxT').classList.toggle('hide',m==='vueltas');$('#modoHelp').textContent=MODOS[m]}
for(const b of $$('#sModo button'))b.onclick=()=>setModo(b.dataset.m);setModo('vueltas');
for(const b of $$('[data-st]'))b.onclick=()=>{const i=$('#'+b.dataset.st);i.value=Math.min(+i.max,Math.max(1,(+i.value||1)+ +b.dataset.d))};
async function crear(){
 const ids=['sCi','sCe','sPi','sPe','sV','sT','sE','sLi','sLe','sFV','sFP','sFuel','sCamp'],set={modo};
 for(const k of ids){const e=$('#'+k);set[k]=e.type==='checkbox'?e.checked:e.value}
 LS.set('setup2',set);
 const pn=id=>pil(id)?.nombre||'';const ac=activeCamp();
 const row={modo,coche_int:set.sCi||null,coche_ext:set.sCe||null,piloto_int_id:set.sPi||null,piloto_ext_id:set.sPe||null,piloto_int:pn(set.sPi),piloto_ext:pn(set.sPe),
  vueltas_objetivo:Math.min(500,Math.max(1,+set.sV||10)),duracion_s:modo==='vueltas'?null:Math.min(600,Math.max(1,+set.sT||3))*60,
  escala:Math.min(200,Math.max(1,+set.sE||32)),largo_int_m:Math.max(.1,+set.sLi||5),largo_ext_m:Math.max(.1,+set.sLe||5),
  combustible_vueltas:set.sFuel?Math.min(500,Math.max(1,+set.sFV||8)):null,parada_s:Math.min(60,Math.max(0,+set.sFP||3)),
  campeonato_id:ac&&set.sCamp?ac.id:null};
 const {error}=await sb.from('slot_carreras').insert(row);
 if(error)return toast('No se pudo crear: '+error.message);viewId=null;newMode=false;loadRace();
}

// ================= Estadísticas =================
function stats(l){
 const ls=lapsOf(l),cl=ls.filter(x=>!x.sin_combustible),n=cl.length,cln=ls.filter(x=>!x.boxes&&!x.sin_combustible);
 const largo=+race['largo_'+l+'_m'],tot=cl.reduce((a,x)=>a+x.tiempo_ms,0);
 const best=cln.length?Math.min(...cln.map(x=>x.tiempo_ms)):null,avg=cln.length?cln.reduce((a,x)=>a+x.tiempo_ms,0)/cln.length:null;
 const start=race['inicio_'+l+'_ms']??null,last=ls[ls.length-1]||null,prev=ls[ls.length-2]||null;
 let fuel=null;if(race.combustible_vueltas){let since=0;for(let i=ls.length-1;i>=0&&!ls[i].boxes;i--)if(!ls[i].sin_combustible)since++;fuel=Math.max(0,race.combustible_vueltas-since)}
 const done=race.modo==='vueltas'&&n>=race.vueltas_objetivo;
 return {ls,n,last,prev,best,avg,tot,rec:recordOf(l),fuel,done,kmh:n?largo*n/(tot/1000)*3.6:null,bestKmh:best?largo/(best/1000)*3.6:null,
  lastMark:last?last.marca_ms:start,lastCounted:cl.length?cl[cl.length-1].marca_ms:null};
}
const racing=x=>!x.boxes&&!x.sin_combustible;
function dPrev(ls,i){const x=ls[i];if(!x||!racing(x))return null;for(let j=i-1;j>=0;j--)if(racing(ls[j]))return x.tiempo_ms-ls[j].tiempo_ms;return null}
const lapClass=(x,S)=>clean(x)&&x.tiempo_ms===S.rec?'rec':!x.boxes&&!x.sin_combustible&&x.tiempo_ms===S.best?'pbc':'';
function leader(S){const a=S.int,b=S.ext;
 if(race.modo==='clasif'){if(!a.best&&!b.best)return null;if(!b.best)return 'int';if(!a.best)return 'ext';return a.bestKmh>=b.bestKmh?'int':'ext'}
 if(!a.n&&!b.n)return null;if(a.n!==b.n)return a.n>b.n?'int':'ext';return a.lastCounted<=b.lastCounted?'int':'ext'}

// ================= Pantalla de carrera =================
function renderRace(){
 const has=!!race&&race.estado!=='cancelada';
 const showSetup=!viewId&&(!has||(race.estado==='terminada'&&newMode));
 $('#setup').classList.toggle('hide',!showSetup);$('#race').classList.toggle('hide',showSetup||!race);
 renderDock(showSetup);
 if(showSetup||!race)return;
 const S={int:stats('int'),ext:stats('ext')},lead=leader(S),obj=race.vueltas_objetivo,M=race.modo;
 const est={preparada:'Esperando la salida',cuenta:'Semáforo',en_curso:'En carrera',terminada:'Terminada',cancelada:'Cancelada'}[race.estado];
 $('#estado span').textContent=est;$('#estado').className=race.estado;
 const tit=M==='vueltas'?obj+' vueltas':(M==='tiempo'?'Carrera de ':'Clasificación · ')+Math.round(race.duracion_s/60)+' min';
 const camp=race.campeonato_id&&camps.find(c=>c.id===race.campeonato_id);
 $('#rTit').textContent=(viewId?new Date(race.creado).toLocaleDateString('es-ES',{day:'numeric',month:'short'})+' · ':'')+tit;
 $('#clockLb').textContent=(camp?camp.nombre+' · ':'')+(M==='vueltas'?'Tiempo':'Restante');
 $('#tRep').classList.toggle('hide',!race.repeticion);
 $('#lanes').innerHTML=LANES.map(l=>{const s=S[l],c=car(race['coche_'+l]),p=pil(race['piloto_'+l+'_id']),o=S[OTHER[l]];
  const gap=s.n&&o.n&&s.n===o.n?s.tot-o.tot:null,F=race.combustible_vueltas;
  return `<div class="lane ${l}"><div class="pad">
  <div class="top"><b>${LN[l]}</b>${race['falsa_'+l]?'<span class="tag fs">Salida nula</span>':''}${race.ganador===l?'<span class="tag win">Ganador</span>':lead?`<span class="pos ${lead===l?'p1':''}">P${lead===l?1:2}</span>`:''}</div>
  <h2><i class="dot" style="background:${esc(c?.color||'#555')}"></i><span>${esc(c?c.nombre:'Sin coche')}</span></h2>
  <div class="pil">${p?(p.foto?`<img src="${esc(p.foto)}" alt="">`:'')+esc(p.nombre):esc(race['piloto_'+l])}</div>
  <div class="lapc"><span class="num">${s.n}</span><small>${M==='vueltas'?'/ '+obj:'vueltas'}</small></div>
  ${M==='vueltas'?`<div class="prog"><i style="width:${Math.min(100,s.n/obj*100)}%"></i></div>`:''}
  ${F?`<div class="fuel ${s.fuel===0?'out':s.fuel<=2?'low':''}"><span>⛽</span><div><i style="width:${s.fuel/F*100}%"></i></div><span>${s.fuel===0?'¡A boxes!':s.fuel+' v'}</span></div>`:''}
  </div>
  <div class="live" id="lv-${l}"><span class="lb">–</span><span class="t">0.000</span><span class="dl"></span></div>
  <div class="kv">
   <div><span>Mejor</span><b class="${s.best&&s.best===s.rec?'rec':''}">${fmt(s.best)}</b></div>
   <div><span>Récord coche</span><b class="rec">${fmt(s.rec)}</b></div>
   <div><span>Media</span><b>${fmt(s.avg)}</b></div>
   <div><span>Vel. media</span><b>${s.kmh?s.kmh.toFixed(1):'–'}</b> <small>km/h</small></div>
   <div><span>A escala 1:${race.escala}</span><b>${s.kmh?Math.round(s.kmh*race.escala):'–'}</b> <small>km/h</small></div>
   <div><span>Diferencia</span><b>${gap==null?'–':fmtD(gap)}</b></div>
  </div></div>`}).join('');
 // vuelta nueva: congelar crono y comentar
 for(const l of LANES){const s=S[l],x=s.last;
  if(x&&x.id!==seen[l].id){const age=jnow()-x.marca_ms,fresh=age<FREEZE;seen[l]={id:x.id,at:fresh?Date.now()-Math.max(0,age):0};if(fresh&&seen.ready)comment(l,s,x)}
  if(!x)seen[l]={id:null,at:0}}
 seen.ready=true;
 tickLive();
 // tabla
 const max=Math.max(S.int.ls.length,S.ext.ls.length);
 if(!max)$('#tabla').innerHTML='<p class="mut">Aún no hay vueltas.</p>';
 else{let h=`<table class="tbl ltb"><thead><tr><th>Vuelta</th><th style="color:var(--int)">Interior</th><th style="color:var(--ext)">Exterior</th></tr></thead><tbody>`;
  for(let i=max;i>=1;i--){h+='<tr><td>'+i+'</td>'+LANES.map(l=>{const ls=S[l].ls,x=ls[i-1];if(!x)return '<td></td>';const d=dPrev(ls,i-1);
   const mk=(x.manual?' ✎':'')+(x.boxes?' ⛽':'')+(x.foto?' ▣':'');
   return `<td class="${x.foto?'ph':''}" data-foto="${esc(x.foto||'')}" data-n="${x.num}" data-l="${l}"><b class="${lapClass(x,S[l])}" style="${x.sin_combustible?'text-decoration:line-through;opacity:.5':''}">${fmt(x.tiempo_ms)}${mk}</b><em class="${d==null?'mut':d>0?'up':'dn'}">${x.sin_combustible?'sin combustible':x.boxes?'parada':d==null?'·':fmtD(d)}</em></td>`}).join('')+'</tr>'}
  $('#tabla').innerHTML=h+'</tbody></table>';
  for(const td of $$('#tabla td.ph'))td.onclick=()=>modal('Vuelta '+td.dataset.n+' · '+LN[td.dataset.l],`<img src="${esc(pubUrl(td.dataset.foto))}" alt="Foto del cronómetro"><p class="mut">Pantalla del cuentavueltas medio segundo después de cruzar la meta. Tiempo de la cámara: <b>${fmt(S[td.dataset.l].ls[td.dataset.n-1]?.tiempo_ms)}</b></p>`)}
 drawChart(S);
}
function comment(l,s,x){
 const c=car(race['coche_'+l]),who=c?c.nombre:LN[l];let t=who+', '+say(x.tiempo_ms);
 const k=lapClass(x,s);if(k==='rec')t+='. ¡Nuevo récord!';else if(k==='pbc'&&s.n>1)t+='. Mejor vuelta.';
 if(x.boxes)t=who+' sale de boxes. Depósito lleno.';
 if(x.sin_combustible)t=who+' sin combustible. ¡A boxes!';
 else if(s.fuel===1)t+='. Combustible para una vuelta.';
 if(race.modo==='vueltas'&&s.n===race.vueltas_objetivo-1)t+='. ¡Última vuelta!';
 speak(t);
}
function tickLive(){
 if(!race||view!=='carrera'||$('#race').classList.contains('hide'))return;
 for(const l of LANES){const el=$('#lv-'+l);if(!el)continue;const s=stats(l);
  const lb=el.querySelector('.lb'),t=el.querySelector('.t'),dl=el.querySelector('.dl');
  const running=race.estado==='en_curso'&&!s.done&&s.lastMark!=null;
  const x=s.last,frozen=x&&(!running||Date.now()-seen[l].at<FREEZE);
  el.classList.toggle('frz',!!frozen);
  if(frozen){const cls=lapClass(x,s),d=dPrev(s.ls,s.ls.length-1);
   el.style.setProperty('--k',x.sin_combustible?'var(--int)':cls==='rec'?'var(--rec)':cls==='pbc'?'var(--pb)':d!=null&&d>0?'var(--slow)':'var(--ink)');
   lb.textContent=(s.done?'Vuelta final':'Vuelta '+x.num)+(x.boxes?' · boxes':x.sin_combustible?' · no cuenta':cls==='rec'?' · récord':cls==='pbc'&&s.n>1?' · mejor vuelta':'');
   t.textContent=fmt(x.tiempo_ms);dl.className='dl '+(d==null?'':d>0?'up':'dn');dl.textContent=d==null?'':fmtD(d)+' vs anterior';
  }else if(running){const e=jnow()-s.lastMark;lb.textContent='Vuelta '+((x?x.num:0)+1)+' en curso';t.textContent=e<60000?(e/1000).toFixed(2):fmtL(e);
   const ref=s.best;dl.className='dl '+(ref&&e>ref?'up':'');dl.textContent=ref?(e>ref?'+'+((e-ref)/1000).toFixed(1)+' sobre la mejor':'Mejor: '+fmt(ref)):'';
  }else{el.style.removeProperty('--k');
   lb.textContent=race.estado==='en_curso'?'En parrilla':race.estado==='cuenta'?'Semáforo':race.estado==='terminada'?'Sin vueltas':'Preparado';t.textContent='0.000';dl.textContent=''}
 }
 const c=$('#clock'),dur=(race.duracion_s||0)*1000;
 let e=0;if(race.salida_ms){if(race.estado==='en_curso')e=jnow()-race.salida_ms;else if(race.estado==='terminada')e=Math.max(0,...laps.map(x=>x.marca_ms),race.fin_ms||0)-race.salida_ms}
 c.textContent=race.modo==='vueltas'?fmtL(e):fmtL(Math.max(0,dur-(race.estado==='terminada'?dur:e)));
}
setInterval(tickLive,50);

function renderDock(setup){
 const d=$('#dockIn');let h='';
 if(view==='carrera'&&!document.body.classList.contains('tv')){
  if(setup)h='<button class="btn" id="bCrear">Crear carrera</button>';
  else if(viewId)h='<button class="btn ghost" id="rBack">Volver a la carrera actual</button><button class="btn" id="rShare">Compartir</button>';
  else if(race){
   if(race.estado==='preparada')h='<button class="btn ghost" id="rCan" style="flex:0 0 auto">Cancelar</button><button class="btn go" id="rGo">Dar la salida</button>';
   else if(race.estado==='en_curso'||race.estado==='cuenta')h='<button class="btn ghost" id="rEnd">Terminar carrera</button>';
   else if(race.estado==='terminada')h='<button class="btn ghost" id="rShare" style="flex:0 0 auto">Compartir</button><button class="btn ghost" id="rRep" style="flex:0 0 auto">Revancha</button><button class="btn" id="rNew">Nueva</button>';
  }
 }
 if(d.dataset.h!==h){d.innerHTML=h;d.dataset.h=h;$('#dock').classList.toggle('hide',!h)}
 const on=(id,f)=>{const e=$('#'+id);if(e)e.onclick=f};
 on('bCrear',crear);
 on('rGo',()=>upd({estado:'cuenta'}));
 on('rEnd',()=>{const e=$('#rEnd');if(e.dataset.ok)finish();else{e.dataset.ok=1;e.textContent='Pulsa otra vez para terminar';setTimeout(()=>{if(e.isConnected){delete e.dataset.ok;e.textContent='Terminar carrera'}},3000)}});
 on('rCan',()=>upd({estado:'cancelada'}));
 on('rNew',()=>{newMode=true;renderRace();scrollTo(0,0)});
 on('rShare',shareResult);
 on('rRep',async()=>{const r=race;const {id,creado,estado,salida_ms,fin_ms,ganador,inicio_int_ms,inicio_ext_ms,falsa_int,falsa_ext,repeticion,...k}=r;
  const row={...k,coche_int:r.coche_ext,coche_ext:r.coche_int,piloto_int:r.piloto_ext,piloto_ext:r.piloto_int,piloto_int_id:r.piloto_ext_id,piloto_ext_id:r.piloto_int_id};
  const {error}=await sb.from('slot_carreras').insert(row);if(error)toast(error.message);else toast('Revancha con los carriles cambiados');newMode=false;loadRace()});
 on('rBack',()=>{viewId=null;loadRace()});
}
async function upd(p){if(!race)return;const {error}=await sb.from('slot_carreras').update(p).eq('id',race.id);if(error)toast(error.message);else Object.assign(race,p)}
async function finish(){if(!race)return;const S={int:stats('int'),ext:stats('ext')};const p={estado:'terminada',fin_ms:Math.round(jnow())};
 if(!race.ganador){const w=leader(S);if(w)p.ganador=w}await upd(p);renderRace();loadRecords()}

$('#tRep').onclick=()=>{modal('Repetición de la llegada',`<video id="repV" src="${esc(pubUrl(race.repeticion))}" controls playsinline autoplay muted loop></video><div class="seg" style="margin-top:10px" id="repS"><button data-r=".25">×0,25</button><button data-r=".5" class="on">×0,5</button><button data-r="1">×1</button></div>`);
 const v=$('#repV');v.playbackRate=.5;for(const b of $$('#repS button'))b.onclick=()=>{v.playbackRate=+b.dataset.r;for(const x of $$('#repS button'))x.classList.toggle('on',x===b)}};

// pantalla grande
$('#tTv').onclick=async()=>{document.body.classList.add('tv');$('#tvExit').classList.remove('hide');renderRace();try{await document.documentElement.requestFullscreen();await screen.orientation.lock('landscape')}catch(e){}};
$('#tvExit').onclick=async()=>{document.body.classList.remove('tv');$('#tvExit').classList.add('hide');try{screen.orientation.unlock();await document.exitFullscreen()}catch(e){}renderRace()};

function drawChart(S){
 const svg=$('#chart'),W=svg.clientWidth||600,H=170,pl=40;svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
 const pts=l=>S[l].ls.filter(x=>!x.boxes&&!x.sin_combustible);
 const all=[...pts('int'),...pts('ext')].map(x=>x.tiempo_ms);
 if(!all.length){svg.innerHTML=`<text x="${W/2}" y="${H/2}" text-anchor="middle" fill="#8b919c" font-size="13">Se dibuja al completar vueltas</text>`;return}
 const n=Math.max(S.int.ls.length,S.ext.ls.length,2),lo=Math.min(...all)*.98,hi=Math.max(...all)*1.02;
 const x=i=>pl+(i-1)/(n-1)*(W-pl-12),y=v=>12+(hi-v)/(hi-lo||1)*(H-40);
 let g='';for(const v of [lo,(lo+hi)/2,hi])g+=`<line x1="${pl}" x2="${W-12}" y1="${y(v)}" y2="${y(v)}" stroke="#262a32"/><text x="${pl-6}" y="${y(v)+4}" text-anchor="end" font-size="11" fill="#8b919c">${(v/1000).toFixed(2)}</text>`;
 for(const l of LANES){const P=pts(l);if(!P.length)continue;const c=l==='int'?'#ff3b3b':'#2f7bff';
  g+=`<polyline points="${P.map(q=>x(q.num)+','+y(q.tiempo_ms)).join(' ')}" fill="none" stroke="${c}" stroke-width="2.5" stroke-linejoin="round"/>`+P.map(q=>{const k=lapClass(q,S[l]);return `<circle cx="${x(q.num)}" cy="${y(q.tiempo_ms)}" r="${k?5:3.5}" fill="${k==='rec'?'#b36bff':k==='pbc'?'#2fd27a':c}" stroke="#131519" stroke-width="1.5"/>`}).join('')}
 g+=`<text x="${pl}" y="${H-6}" font-size="11" fill="#8b919c">vuelta 1</text><text x="${W-12}" y="${H-6}" text-anchor="end" font-size="11" fill="#8b919c">vuelta ${n}</text>`;
 svg.innerHTML=g;
}
new ResizeObserver(()=>{if(race&&view==='carrera')drawChart({int:stats('int'),ext:stats('ext')})}).observe($('#chart'));

// ================= Compartir resultado =================
async function shareResult(){
 if(!race)return;let data;try{data=await drawResult(true)}catch(e){data=await drawResult(false)}
 try{
  if(CAP.Filesystem&&CAP.Share){const w=await CAP.Filesystem.writeFile({path:'resultado.png',data:data.split(',')[1],directory:'CACHE'});await CAP.Share.share({title:'Resultado de la carrera',files:[w.uri],dialogTitle:'Compartir resultado'});return}
 }catch(e){if(String(e).includes('cancel'))return}
 modal('Resultado',`<img src="${data}" alt="Resultado de la carrera"><p class="mut">Mantén pulsada la imagen para guardarla o compartirla.</p>`);
}
async function drawResult(withLogo){
 const S={int:stats('int'),ext:stats('ext')};
 const W=1080,H=1350,cv=document.createElement('canvas');cv.width=W;cv.height=H;const g=cv.getContext('2d');
 g.fillStyle='#0a0b0d';g.fillRect(0,0,W,H);
 const sq=36;for(let i=0;i<W/sq;i++)for(let j=0;j<2;j++){g.fillStyle=(i+j)%2?'#f2f3f5':'#0a0b0d';g.fillRect(i*sq,j*sq,sq,sq)}
 const logo=withLogo&&await new Promise(r=>{const im=new Image();im.onload=()=>r(im);im.onerror=()=>r(null);im.src='logo.png'});
 if(logo){g.save();g.beginPath();g.roundRect(70,130,110,110,24);g.clip();g.drawImage(logo,70,130,110,110);g.restore()}
 const F=(w,s)=>w+' '+s+'px "Barlow Condensed", "Arial Narrow", sans-serif';
 g.fillStyle='#f2f3f5';g.font=F(700,84);g.fillText('Resultado',210,212);
 g.fillStyle='#8b919c';g.font='500 34px Inter, sans-serif';
 const M=race.modo,tit=M==='vueltas'?race.vueltas_objetivo+' vueltas':(M==='tiempo'?'Carrera de ':'Clasificación · ')+Math.round(race.duracion_s/60)+' min';
 g.fillText(new Date(race.creado).toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'})+' · '+tit,72,300);
 const order=race.ganador?[race.ganador,OTHER[race.ganador]]:LANES;
 order.forEach((l,i)=>{const s=S[l],c=car(race['coche_'+l]),p=pil(race['piloto_'+l+'_id']),y=370+i*440;
  g.fillStyle='#131519';g.beginPath();g.roundRect(60,y,W-120,400,28);g.fill();
  g.fillStyle=l==='int'?'#ff3b3b':'#2f7bff';g.fillRect(60,y,12,400);
  g.fillStyle=i===0&&race.ganador?'#e8c547':'#8b919c';g.font=F(700,64);g.fillText(i===0&&race.ganador?'1º':'2º',110,y+90);
  g.fillStyle='#f2f3f5';g.font=F(600,64);g.fillText((c?c.nombre:'Sin coche').slice(0,26),210,y+90);
  g.fillStyle='#8b919c';g.font='500 32px Inter, sans-serif';g.fillText((p?p.nombre+' · ':race['piloto_'+l]?race['piloto_'+l]+' · ':'')+'Carril '+LN[l].toLowerCase(),210,y+140);
  const kv=[['Vueltas',String(s.n)],['Mejor vuelta',fmt(s.best)],['Media',fmt(s.avg)],['Vel. media',s.kmh?s.kmh.toFixed(1)+' km/h':'–']];
  kv.forEach(([k,v],j)=>{const x=110+(j%2)*440,yy=y+220+Math.floor(j/2)*110;g.fillStyle='#8b919c';g.font='500 28px Inter, sans-serif';g.fillText(k,x,yy);g.fillStyle=k==='Mejor vuelta'&&s.best&&s.best===s.rec?'#b36bff':'#f2f3f5';g.font=F(600,60);g.fillText(v,x,yy+60)});
 });
 g.fillStyle='#8b919c';g.font='500 28px Inter, sans-serif';g.fillText('Control de carrera',72,H-60);
 return cv.toDataURL('image/png');
}

// ================= Garaje =================
let gTab='coches';
for(const b of $$('#gTabs button'))b.onclick=()=>{gTab=b.dataset.g;for(const x of $$('#gTabs button'))x.classList.toggle('on',x===b);renderGaraje()};
let allRaces=[],allRes=[];
async function loadAll(){const [a,b]=await Promise.all([sb.from('slot_carreras').select('*').eq('estado','terminada').order('creado'),sb.from('slot_resumen').select('*')]);if(!a.error){allRaces=a.data;allRes=b.data||[]}}
const resOf=(rid,l)=>allRes.find(x=>x.carrera_id===rid&&x.carril===l);
async function renderGaraje(){
 for(const t of ['coches','pilotos','camp'])$('#g-'+t).classList.toggle('hide',t!==gTab);
 await Promise.all([loadRecords(),loadAll()]);
 if(gTab==='coches'){
  $('#cars').innerHTML=coches.length?coches.map(c=>{const r=l=>records.find(x=>x.coche_id===c.id&&x.carril===l);
   let n=0,w=0;for(const r of allRaces)for(const l of LANES)if(r['coche_'+l]===c.id){n++;if(r.ganador===l)w++}
   return `<div class="car" data-car="${esc(c.id)}"><span class="sw" style="background:${esc(c.color)}"></span><div><h3>${esc(c.nombre)}</h3>${c.notas?`<div class="mut">${esc(c.notas)}</div>`:''}
   <div class="recs"><div>Récord interior<b>${fmt(r('int')?.record_ms)}</b></div><div>Récord exterior<b>${fmt(r('ext')?.record_ms)}</b></div></div>
   <div class="mut" style="margin-top:4px">${n?n+' carreras · '+w+' victorias':'Sin carreras todavía'}</div></div><span class="chev">›</span></div>`}).join(''):'<p class="mut" style="margin:0">Todavía no hay coches. Añade los que tengas para elegirlos en cada carrera.</p>';
  for(const e of $$('[data-car]'))e.onclick=()=>carDetail(e.dataset.car);
  if(!coches.length)$('#addCar').open=true;
 }else if(gTab==='pilotos'){
  const st=pilotStats(allRaces);
  const list=[...pilotos].sort((a,b)=>(st[b.id]?.w||0)-(st[a.id]?.w||0)||(st[b.id]?.n||0)-(st[a.id]?.n||0));
  $('#pils').innerHTML=list.length?'<h3 class="h3" style="margin-bottom:4px">Clasificación general</h3>'+list.map((p,i)=>{const s=st[p.id]||{n:0,w:0,best:0};
   return `<div class="pl"><span class="num" style="font-size:22px;width:24px;color:${i===0&&s.w?'var(--gold)':'var(--mut)'}">${i+1}</span>${avatar(p)}<div><h3>${esc(p.nombre)}</h3><div class="mut">${s.n} carreras · ${s.w} victorias${s.best?' · punta '+s.best.toFixed(1)+' km/h':''}</div></div><button class="del" data-delp="${esc(p.id)}">Borrar</button></div>`}).join(''):'<p class="mut" style="margin:0">Añade pilotos con su foto para elegirlos en cada carrera.</p>';
  for(const b of $$('[data-delp]'))b.onclick=()=>confirmDel(b,()=>sb.from('slot_pilotos').delete().eq('id',b.dataset.delp));
  if(!pilotos.length)$('#addPil').open=true;
 }else renderCamp();
}
function pilotStats(races){const st={};
 for(const r of races)for(const l of LANES){const id=r['piloto_'+l+'_id'];if(!id)continue;const s=st[id]||(st[id]={n:0,w:0,best:0,pts:0});s.n++;if(r.ganador===l)s.w++;
  const x=resOf(r.id,l);if(x&&x.mejor_ms){const k=r['largo_'+l+'_m']/(x.mejor_ms/1000)*3.6;if(k>s.best)s.best=k}}
 return st}
function confirmDel(b,f){if(!b.dataset.ok){b.dataset.ok=1;b.textContent='¿Seguro?';b.style.color='var(--int)';return}f().then(({error})=>{if(error)toast(error.message)})}
function renderCamp(){
 const ac=activeCamp();
 if(!ac){$('#campCard').innerHTML='<p class="mut" style="margin:0">No hay ningún campeonato en marcha. Crea uno y marca "Puntúa para el campeonato" al preparar cada carrera.</p>'+(camps.length?'<label for="kSel">Ver uno anterior</label><select id="kSel"><option value="">Elegir…</option>'+camps.map(c=>`<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join('')+'</select>':'');
  const s=$('#kSel');if(s)s.onchange=()=>s.value&&standings(camps.find(c=>c.id===s.value));if(!camps.length)$('#addCamp').open=true;return}
 standings(ac);
}
function standings(k){
 const races=allRaces.filter(r=>r.campeonato_id===k.id),pts={};
 const add=(r,l,v)=>{const id=r['piloto_'+l+'_id']||('n:'+(r['piloto_'+l]||LN[l]));const s=pts[id]||(pts[id]={id,pts:0,w:0,n:0,fl:0});s.pts+=v;return s};
 for(const r of races){const sp={};for(const l of LANES){const x=resOf(r.id,l);sp[l]=x&&x.mejor_ms?r['largo_'+l+'_m']/(x.mejor_ms/1000)*3.6:0;const s=add(r,l,0);s.n++}
  if(r.ganador){add(r,r.ganador,10).w++;const o=OTHER[r.ganador];if(resOf(r.id,o))add(r,o,6)}
  const fl=sp.int>=sp.ext?'int':'ext';if(sp[fl])add(r,fl,1).fl++}
 const rows=Object.values(pts).sort((a,b)=>b.pts-a.pts||b.w-a.w);
 const nm=id=>id.startsWith('n:')?{nombre:id.slice(2)}:pil(id)||{nombre:'Piloto borrado'};
 $('#campCard').innerHTML=`<div class="row" style="justify-content:space-between"><h3 class="h3">${esc(k.nombre)}</h3><span class="mut">${races.length} carreras</span></div>`+
  (rows.length?`<table class="tbl st" style="margin-top:8px"><thead><tr><th>Pos</th><th style="text-align:left">Piloto</th><th>Victorias</th><th>V. rápidas</th><th>Puntos</th></tr></thead><tbody>${rows.map((r,i)=>{const p=nm(r.id);return `<tr><td class="num" style="font-size:20px;color:${i===0?'var(--gold)':'var(--mut)'}">${i+1}</td><td><span class="row" style="flex-wrap:nowrap;gap:8px">${avatar(p,'av')}${esc(p.nombre)}</span></td><td>${r.w}</td><td>${r.fl}</td><td>${r.pts}</td></tr>`}).join('')}</tbody></table>`:'<p class="mut">Todavía no hay carreras puntuables. Marca "Puntúa para el campeonato" al crear una carrera.</p>')+
  (k.activo?'<button class="btn sm ghost" id="kEnd" style="margin-top:12px">Cerrar campeonato</button>':'');
 const e=$('#kEnd');if(e)e.onclick=()=>confirmDel(e,()=>sb.from('slot_campeonatos').update({activo:false}).eq('id',k.id));
}
async function carDetail(id){
 const c=car(id);if(!c)return;
 const races=allRaces.filter(r=>r.coche_int===id||r.coche_ext===id);
 modal(c.nombre,'<p class="mut">Cargando análisis…</p>');
 const ids=races.map(r=>r.id).slice(-60);let lp=[];
 if(ids.length){const {data}=await sb.from('slot_vueltas').select('carrera_id,carril,tiempo_ms,manual,boxes,sin_combustible').in('carrera_id',ids).limit(5000);lp=data||[]}
 const per=LANES.map(l=>{const rs=races.filter(r=>r['coche_'+l]===id);const L=lp.filter(x=>x.carril===l&&rs.some(r=>r.id===x.carrera_id)&&clean(x));
  const rec=L.length?Math.min(...L.map(x=>x.tiempo_ms)):null;
  const cv=rs.map(r=>{const t=L.filter(x=>x.carrera_id===r.id).map(x=>x.tiempo_ms);if(t.length<3)return null;const m=t.reduce((a,b)=>a+b)/t.length;return Math.sqrt(t.reduce((a,b)=>a+(b-m)**2,0)/t.length)/m*100}).filter(v=>v!=null);
  const largo=rs.length?+rs[rs.length-1]['largo_'+l+'_m']:null;
  return {l,n:rs.length,w:rs.filter(r=>r.ganador===l).length,rec,kmh:rec&&largo?largo/(rec/1000)*3.6:null,cons:cv.length?cv.reduce((a,b)=>a+b)/cv.length:null,
   evo:rs.slice(-10).map(r=>({d:r.creado,b:resOf(r.id,l)?.mejor_ms})).filter(x=>x.b)}});
 const tot=per[0].n+per[1].n,win=per[0].w+per[1].w;
 let h=`<div class="kpi"><div><span>Carreras</span><b>${tot}</b></div><div><span>Victorias</span><b>${win}${tot?' <small class="mut">('+Math.round(win/tot*100)+'%)</small>':''}</b></div></div>`;
 for(const p of per){if(!p.n)continue;const mx=Math.max(...p.evo.map(x=>x.b)),mn=Math.min(...p.evo.map(x=>x.b));
  h+=`<h3 class="h3" style="margin-top:14px;color:var(--${p.l})">Carril ${LN[p.l].toLowerCase()}</h3>
  <div class="kpi"><div><span>Récord</span><b class="rec">${fmt(p.rec)}</b></div><div><span>Velocidad punta</span><b>${p.kmh?p.kmh.toFixed(1)+' km/h':'–'}</b></div>
  <div><span>Constancia</span><b>${p.cons==null?'–':p.cons<2?'Muy alta':p.cons<4?'Alta':p.cons<7?'Media':'Baja'}</b>${p.cons==null?'':'<span>variación ±'+p.cons.toFixed(1)+'% entre vueltas</span>'}</div><div><span>Carreras / victorias</span><b>${p.n} / ${p.w}</b></div></div>
  ${p.evo.length?'<p class="mut" style="margin:4px 0">Mejor vuelta en las últimas carreras (barra más corta = más rápido)</p><div class="bars" style="--c:var(--'+p.l+')">'+p.evo.map(x=>`<div><span>${new Date(x.d).toLocaleDateString('es-ES',{day:'numeric',month:'short'})}</span><i style="width:${mx===mn?100:40+60*(x.b-mn)/(mx-mn)}%"></i><b>${fmt(x.b)}</b></div>`).join('')+'</div>':''}`}
 if(!tot)h+='<p class="mut">Este coche aún no ha corrido ninguna carrera terminada.</p>';
 h+=`<button class="btn sm ghost" id="delCar" style="margin-top:16px">Borrar coche</button>`;
 $('#mB').innerHTML=h;const b=$('#delCar');b.onclick=()=>confirmDel(b,()=>sb.from('slot_coches').delete().eq('id',id).then(r=>{closeModal();return r}));
}
$('#bCoche').onclick=async()=>{const n=$('#cN').value.trim();if(!n)return toast('Ponle un nombre');
 const {error}=await sb.from('slot_coches').insert({nombre:n,color:$('#cC').value,notas:$('#cT').value.trim()});
 if(error)return toast(error.message);$('#cN').value='';$('#cT').value='';toast('Coche añadido')};
$('#bPil').onclick=async()=>{const n=$('#pN').value.trim();if(!n)return toast('Ponle un nombre');
 let foto=null;const f=$('#pF').files[0];
 if(f){foto=await new Promise(r=>{const im=new Image();im.onload=()=>{const s=160,cv=document.createElement('canvas');cv.width=cv.height=s;const m=Math.min(im.width,im.height);cv.getContext('2d').drawImage(im,(im.width-m)/2,(im.height-m)/2,m,m,0,0,s,s);r(cv.toDataURL('image/jpeg',.8))};im.onerror=()=>r(null);im.src=URL.createObjectURL(f)})}
 const {error}=await sb.from('slot_pilotos').insert({nombre:n,foto});if(error)return toast(error.message);$('#pN').value='';$('#pF').value='';toast('Piloto añadido')};
$('#bCamp').onclick=async()=>{const n=$('#kN').value.trim();if(!n)return toast('Ponle un nombre');
 await sb.from('slot_campeonatos').update({activo:false}).eq('activo',true);
 const {error}=await sb.from('slot_campeonatos').insert({nombre:n});if(error)return toast(error.message);$('#kN').value='';$('#addCamp').open=false;toast('Campeonato en marcha')};

// ================= Historial =================
async function loadHist(){
 await loadAll();const list=[...allRaces].reverse().slice(0,100);
 if(!list.length)return $('#hist').innerHTML='<div class="card"><p class="mut" style="margin:0">Cuando terminéis carreras aparecerán aquí.</p></div>';
 $('#hist').innerHTML=list.map(r=>{
  const ln=l=>{const c=car(r['coche_'+l]),p=pil(r['piloto_'+l+'_id']),s=resOf(r.id,l);
   return `<div class="ln"><i style="background:var(--${l})"></i><span><b>${esc(c?c.nombre:'Sin coche')}</b>${r.ganador===l?' <span class="tag win">Ganador</span>':''}<br><span class="mut">${esc(p?p.nombre+' · ':'')}${s?s.vueltas+' vueltas · media '+fmt(s.media_ms):'sin vueltas'}</span></span><span class="t" style="font-size:20px;font-weight:600">${s?fmt(s.mejor_ms):'–'}</span></div>`};
  const M=r.modo,t=M==='vueltas'?r.vueltas_objetivo+' vueltas':(M==='tiempo'?'Tiempo ':'Clasificación ')+Math.round(r.duracion_s/60)+' min';
  return `<button class="hr" data-r="${esc(r.id)}"><div class="row"><b>${new Date(r.creado).toLocaleString('es-ES',{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</b><span class="mut">${t} · mejor vuelta</span></div>${ln('int')}${ln('ext')}</button>`}).join('');
 for(const b of $$('[data-r]'))b.onclick=()=>{viewId=b.dataset.r;loadRace();show('carrera')};
}

// ================= JUEZ =================
const video=$('#cam'),ov=$('#ov'),octx=ov.getContext('2d');
const work=document.createElement('canvas'),wctx=work.getContext('2d',{willReadFrequently:true});
const SZ=24;work.width=SZ;work.height=SZ*2;
let roi=LS.get('roi',{int:null,ext:null,crono:null}),marking=null,drag=null,actx=null,stream=null;
const det={int:{bg:null,act:false,lvl:0,last:0,quiet:0},ext:{bg:null,act:false,lvl:0,last:0,quiet:0}};
const busy={int:false,ext:false};
const sens=$('#sens'),minLap=$('#minLap');
sens.value=LS.get('sens',18);minLap.value=LS.get('minLap',2);
for(const [id,k,d] of [['firstStart','firstStart',true],['optRep','optRep',true]]){$('#'+id).checked=LS.get(k,d);$('#'+id).onchange=e=>LS.set(k,e.target.checked)}
const upMin=()=>$('#minLapV').textContent=(+minLap.value).toFixed(1);upMin();
sens.oninput=()=>LS.set('sens',+sens.value);minLap.oninput=()=>{LS.set('minLap',+minLap.value);upMin()};

function beep(f=1200,d=.08){try{actx=actx||new AudioContext();const o=actx.createOscillator(),g=actx.createGain();o.frequency.value=f;o.connect(g);g.connect(actx.destination);g.gain.setValueAtTime(.3,actx.currentTime);g.gain.exponentialRampToValueAtTime(.001,actx.currentTime+d);o.start();o.stop(actx.currentTime+d)}catch(e){}}

$('#bCam').onclick=async()=>{
 try{actx=actx||new AudioContext()}catch(e){}
 try{
  stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:640},height:{ideal:480},frameRate:{ideal:60}}});
  video.srcObject=stream;await video.play();isJudge=true;offs=[];
  if(LS.get('voz',null)===null){voz=true;LS.set('voz',true);vozUI()}
  $('#judge').classList.remove('hide');$('#judgeIntro').classList.add('hide');$('#camErr').textContent='';
  try{await navigator.wakeLock.request('screen')}catch(e){}
  const fr=stream.getVideoTracks()[0].getSettings().frameRate;$('#fps').textContent='Cámara a '+(fr?Math.round(fr):'?')+' fps · precisión ±'+(fr?Math.round(1000/fr):'?')+' ms';
  sizeOv();loop();startReplayBuffer();judgeSync();
 }catch(e){$('#camErr').textContent='No se pudo abrir la cámara: '+e.message+'. Comprueba que la app tiene permiso de cámara (Ajustes del móvil → Aplicaciones → Control de carrera → Permisos).'}
};
function sizeOv(){ov.width=ov.clientWidth*devicePixelRatio;ov.height=ov.clientHeight*devicePixelRatio;drawOv()}
new ResizeObserver(()=>{if(video.srcObject)sizeOv()}).observe($('#camWrap'));

const ROIC={int:'#ff3b3b',ext:'#2f7bff',crono:'#e8c547'},ROIN={int:'el carril interior',ext:'el carril exterior',crono:'la pantalla del cuentavueltas'};
for(const b of $$('[data-mk]'))b.onclick=()=>{const k=b.dataset.mk;marking=marking===k?null:k;for(const x of $$('[data-mk]'))x.classList.toggle('on',x.dataset.mk===marking);
 $('#mHelp').textContent=marking?'Arrastra el dedo sobre la imagen para cubrir '+ROIN[k]+(k==='crono'?' (los números de tiempo).':' justo en la meta, de borde a borde.'):'Toca un botón y arrastra sobre la imagen para marcar su zona.'};
const pt=e=>{const r=ov.getBoundingClientRect(),t=e.touches?e.touches[0]:e;return{x:Math.min(1,Math.max(0,(t.clientX-r.left)/r.width)),y:Math.min(1,Math.max(0,(t.clientY-r.top)/r.height))}};
const down=e=>{if(!marking)return;e.preventDefault();const p=pt(e);drag={x0:p.x,y0:p.y,x1:p.x,y1:p.y}};
const move=e=>{if(!drag)return;e.preventDefault();const p=pt(e);drag.x1=p.x;drag.y1=p.y;drawOv()};
const up=()=>{if(!drag)return;const r={x:Math.min(drag.x0,drag.x1),y:Math.min(drag.y0,drag.y1),w:Math.abs(drag.x1-drag.x0),h:Math.abs(drag.y1-drag.y0)};
 if(r.w>.01&&r.h>.01){roi[marking]=r;LS.set('roi',roi);if(det[marking])det[marking].bg=null}drag=null;marking=null;for(const x of $$('[data-mk]'))x.classList.remove('on');$('#mHelp').textContent='Toca un botón y arrastra sobre la imagen para marcar su zona.';drawOv()};
ov.addEventListener('touchstart',down,{passive:false});ov.addEventListener('touchmove',move,{passive:false});ov.addEventListener('touchend',up);
ov.addEventListener('mousedown',down);ov.addEventListener('mousemove',move);addEventListener('mouseup',up);

function drawOv(){const W=ov.width,H=ov.height;octx.clearRect(0,0,W,H);octx.lineWidth=2*devicePixelRatio;
 for(const k of ['int','ext','crono']){const r=roi[k];if(!r)continue;const c=ROIC[k];octx.strokeStyle=c;octx.fillStyle=det[k]&&det[k].act?c+'aa':c+'22';octx.fillRect(r.x*W,r.y*H,r.w*W,r.h*H);octx.strokeRect(r.x*W,r.y*H,r.w*W,r.h*H)}
 if(drag){octx.strokeStyle='#fff';octx.setLineDash([8,6]);octx.strokeRect(Math.min(drag.x0,drag.x1)*W,Math.min(drag.y0,drag.y1)*H,Math.abs(drag.x1-drag.x0)*W,Math.abs(drag.y1-drag.y0)*H);octx.setLineDash([])}}

function sample(r,oy){const vw=video.videoWidth,vh=video.videoHeight;wctx.drawImage(video,r.x*vw,r.y*vh,Math.max(1,r.w*vw),Math.max(1,r.h*vh),0,oy,SZ,SZ);
 const d=wctx.getImageData(0,oy,SZ,SZ).data,g=new Float32Array(SZ*SZ);for(let i=0;i<g.length;i++)g[i]=d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11;return g}
function process(tEpoch){
 if(!video.videoWidth)return;
 LANES.forEach((l,k)=>{const r=roi[l],D=det[l];if(!r)return;const g=sample(r,k*SZ);
  if(!D.bg){D.bg=g;return}
  let s=0;for(let i=0;i<g.length;i++)s+=Math.abs(g[i]-D.bg[i]);const lvl=s/g.length;D.lvl=lvl;
  const thr=+sens.value;
  if(!D.act&&lvl>thr){D.act=true;D.quiet=0;if(tEpoch-D.last>=+minLap.value*1000){D.last=tEpoch;crossing(l,tEpoch)}}
  else if(D.act){if(lvl<thr*.5){if(++D.quiet>=3)D.act=false}else D.quiet=0}
  if(!D.act){const a=.04;for(let i=0;i<g.length;i++)D.bg[i]+=(g[i]-D.bg[i])*a}
 });
 if(view==='juez'){for(const l of LANES){const el=$('#jl-'+l);el.querySelector('i').style.width=Math.min(100,det[l].lvl/60*100)+'%';el.querySelector('u').style.left=(sens.value/60*100)+'%';
  el.querySelector('.js').textContent=roi[l]?(det[l].act?'Coche en meta':'Vigilando'):'Sin marcar'}drawOv()}
}
function loop(){
 if(video.requestVideoFrameCallback){const f=(now,md)=>{const t=md&&md.captureTime?performance.timeOrigin+md.captureTime:performance.timeOrigin+now;process(t);video.requestVideoFrameCallback(f)};video.requestVideoFrameCallback(f)}
 else{const f=now=>{process(performance.timeOrigin+now);requestAnimationFrame(f)};requestAnimationFrame(f)}
}

// --- foto de verificación del cuentavueltas ---
function snapCrono(lap,tCross){
 const r=roi.crono;if(!r||!video.videoWidth)return;
 setTimeout(()=>{const vw=video.videoWidth,vh=video.videoHeight,sw=r.w*vw,sh=r.h*vh,k=Math.min(1,480/sw),cv=document.createElement('canvas');cv.width=Math.round(sw*k);cv.height=Math.round(sh*k);
  cv.getContext('2d').drawImage(video,r.x*vw,r.y*vh,sw,sh,0,0,cv.width,cv.height);
  cv.toBlob(async b=>{if(!b)return;const path=`foto/${lap.carrera_id}/${lap.carril}-${lap.num}.jpg`;
   const {error}=await sb.storage.from(BUCKET).upload(path,b,{contentType:'image/jpeg',upsert:true});
   if(!error)await sb.from('slot_vueltas').update({foto:path}).eq('id',lap.id)},'image/jpeg',.8)},Math.max(0,tCross+500-Date.now()));
}

// --- repetición: dos grabadoras alternas, la más antigua cubre los últimos 4-8 s ---
let recs=[];
function startReplayBuffer(){
 if(!window.MediaRecorder)return;
 const mt=['video/webm;codecs=vp8','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));if(!mt)return;
 const spawn=()=>{if(!$('#optRep').checked||!stream)return;try{const r=new MediaRecorder(stream,{mimeType:mt,videoBitsPerSecond:1200000});r.chunks=[];r.ondataavailable=e=>{if(e.data.size)r.chunks.push(e.data)};r.start(500);r.t0=Date.now();recs.push(r)}catch(e){}
  while(recs.length>2){const o=recs.shift();if(!o.keep)try{o.stop()}catch(e){}}};
 spawn();setInterval(spawn,4000);
}
function saveReplay(){
 const r=recs.filter(x=>!x.keep).sort((a,b)=>a.t0-b.t0)[0];if(!r||!race)return;r.keep=true;recs=recs.filter(x=>x!==r);const rid=race.id;
 setTimeout(()=>{r.onstop=async()=>{const b=new Blob(r.chunks,{type:'video/webm'});if(b.size<1000)return;const path=`rep/${rid}.webm`;
  const {error}=await sb.storage.from(BUCKET).upload(path,b,{contentType:'video/webm',upsert:true});
  if(error)return toast('No se pudo subir la repetición');await sb.from('slot_carreras').update({repeticion:path}).eq('id',rid);if(race&&race.id===rid)race.repeticion=path;renderRace();toast('Repetición lista')};
  try{r.stop()}catch(e){}},2000);
}

// --- registro de vueltas ---
async function addLap(l,t,manual){
 if(!race||race.estado!=='en_curso'||viewId)return toast('No hay carrera en curso');
 if(busy[l])return;const s=stats(l);if(s.done)return;
 let from=s.lastMark;
 if(from==null){
  if($('#firstStart').checked&&!manual){busy[l]=true;await upd({['inicio_'+l+'_ms']:Math.round(t)});busy[l]=false;beep(900,.06);renderRace();return}
  from=race.salida_ms;
 }
 const tiempo=Math.round(t-from);if(tiempo<=0)return;
 const row={carrera_id:race.id,carril:l,num:(s.last?s.last.num:0)+1,tiempo_ms:tiempo,marca_ms:Math.round(t),manual:!!manual};
 if(race.combustible_vueltas){
  const ref=s.ls.filter(x=>clean(x)).slice(-3).map(x=>x.tiempo_ms),avg=ref.length?ref.reduce((a,b)=>a+b)/ref.length:null;
  if(avg&&tiempo>avg+race.parada_s*1000*.8)row.boxes=true;
  else if(s.fuel===0)row.sin_combustible=true;
 }
 busy[l]=true;
 const {data,error}=await sb.from('slot_vueltas').insert(row).select().single();busy[l]=false;
 if(error)return toast('Vuelta no guardada: '+error.message);
 if(!laps.some(x=>x.id===data.id))laps.push(data);
 if(!manual)snapCrono(data,t);
 const st=stats(l),isRec=clean(data)&&tiempo===st.rec;
 beep(row.sin_combustible?300:isRec?1800:l==='int'?1300:900,isRec||row.sin_combustible?.3:.1);
 if(race.modo==='vueltas'){const p={},on=stats(OTHER[l]).n;
  if(st.n>=race.vueltas_objetivo&&!race.ganador){p.ganador=l;if($('#optRep').checked)saveReplay()}
  if(st.n>=race.vueltas_objetivo&&on>=race.vueltas_objetivo){p.estado='terminada';p.fin_ms=Math.round(t)}
  if(Object.keys(p).length){await upd(p);if(p.ganador){beep(1600,.6);toast('¡Gana el carril '+LN[l].toLowerCase()+'!')}if(p.estado)loadRecords()}}
 renderRace();
}
async function crossing(l,t){
 const el=$('#jl-'+l);el.classList.remove('flash');void el.offsetWidth;el.classList.add('flash');
 if($('#test').checked){beep(l==='int'?1300:900,.1);return}
 if(race&&race.estado==='cuenta'&&lightsOn){if(!race['falsa_'+l]){beep(250,.5);await upd({['falsa_'+l]:true});const m='Salida nula: carril '+LN[l].toLowerCase();$('#lightsFs').textContent=m;bc('luces',{n:lightsN,fs:m});speak(m)}return}
 addLap(l,t,false);
}
// fin de carrera por tiempo (modos tiempo y clasificación)
setInterval(()=>{if(isJudge&&race&&!viewId&&race.estado==='en_curso'&&race.modo!=='vueltas'&&race.salida_ms&&jnow()-race.salida_ms>=race.duracion_s*1000&&!finish.busy){finish.busy=true;beep(1600,.8);if($('#optRep').checked)saveReplay();finish().finally(()=>finish.busy=false)}},200);
for(const b of $$('[data-add]'))b.onclick=()=>addLap(b.dataset.add,Date.now(),true);
for(const b of $$('[data-undo]'))b.onclick=async()=>{const l=b.dataset.undo,s=stats(l);if(!s.last)return;const x=s.last;
 const {error}=await sb.from('slot_vueltas').delete().eq('id',x.id);if(error)return toast(error.message);laps=laps.filter(y=>y.id!==x.id);renderRace();toast('Vuelta '+x.num+' borrada')};
for(const b of $$('[data-fuel]'))b.onclick=async()=>{const l=b.dataset.fuel,s=stats(l);if(!s.last)return toast('Aún no hay vueltas en ese carril');
 const {error}=await sb.from('slot_vueltas').update({boxes:true,sin_combustible:false}).eq('id',s.last.id);if(error)return toast(error.message);s.last.boxes=true;s.last.sin_combustible=false;renderRace();toast('Depósito lleno · '+LN[l])};

// --- semáforo F1 (lo ejecuta el móvil juez) ---
let counting=false,lightsOn=false,lightsN=0;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function judgeSync(){
 if(!isJudge||!race||race.estado!=='cuenta'||counting||viewId)return;
 counting=true;lightsOn=true;
 for(const l of LANES)det[l].last=0;
 showLights(0);bc('luces',{n:0});await wait(1500);
 for(let n=1;n<=5;n++){lightsN=n;showLights(n);bc('luces',{n});beep(500,.18);await wait(1000)}
 await wait(400+Math.random()*2600);
 const t0=Date.now();lightsOn=false;lightsN=-1;showLights(-1);bc('luces',{n:-1});beep(1400,.5);
 for(const l of LANES)det[l].last=0;
 const p={estado:'en_curso',salida_ms:t0};
 if(!$('#firstStart').checked){p.inicio_int_ms=t0;p.inicio_ext_ms=t0}
 await upd(p);renderRace();counting=false;
}

loadBase();
}
