const $=id=>document.getElementById(id);
if(typeof L==='undefined'){document.getElementById('status').textContent='No se pudo cargar el mapa. Recarga la página y verifica tu conexión.';throw new Error('Leaflet no está disponible');}
const map=L.map('map').setView([-12.0464,-77.0428],12);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map);
let markers=[], routeLayer=null, currentRoute=[], routeRows=[];
let dayHistory=JSON.parse(localStorage.getItem('rutamoto_history')||'[]');
const today=()=>new Date().toISOString().slice(0,10);
$('workDate').value=today();
function dayKey(){return $('workDate').value||today();}
function getDay(){return JSON.parse(localStorage.getItem('rutamoto_day_'+dayKey())||'null')||{assigned:30,rate:1.8,stops:[]};}
function persistDay(){const d=getDay();d.assigned=Math.max(1,Number($('packageCount').value)||30);d.rate=Math.max(0,Number($('payRate').value)||0);d.stops=routeRows;localStorage.setItem('rutamoto_day_'+dayKey(),JSON.stringify(d));renderDashboard();}
function renderDashboard(){
 const d=getDay();const assigned=Math.max(1,Number($('packageCount').value)||d.assigned||30);const rate=Math.max(0,Number($('payRate').value)||d.rate||1.8);
 const delivered=(d.stops||[]).filter(x=>x.status==='delivered').length,failed=(d.stops||[]).filter(x=>x.status==='not_found').length,pending=Math.max(0,(d.stops||[]).length-delivered-failed);
 const attempted=delivered+failed,earn=delivered*rate,percent=assigned?Math.min(100,Math.round(delivered/assigned*100)):0;
 $('dAssigned').textContent=assigned;$('dDelivered').textContent=delivered;$('dFailed').textContent=failed;$('dRemaining').textContent=`${pending} pendientes en la ruta`;$('dEarnings').textContent=`S/ ${earn.toFixed(2)}`;$('dRate').textContent=`S/ ${rate.toFixed(2)} por entrega`;$('dProgress').textContent=`${percent}% de la meta asignada`;$('dProgressText').textContent=`${delivered} de ${assigned}`;$('dProgressBar').style.width=percent+'%';$('dUnattempted').textContent=`${Math.max(0,assigned-attempted)} paquetes aún no visitados`;
 const hist=dayHistory.slice(-5).reverse();$('history').innerHTML='<b>Últimos cierres:</b> '+(hist.length?hist.map(h=>`<span class="history-item">${h.date}: ${h.delivered}/${h.assigned} · S/ ${h.earnings.toFixed(2)}</span>`).join(''):'todavía no hay cierres guardados.');
}
let cloudReady=false, syncTimer=null;
async function cloudPutDay(date,data){try{const r=await fetch(`/api/day/${date}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});if(!r.ok)throw Error('HTTP '+r.status);$('cloudState').textContent='Sincronizado en la nube';$('cloudState').className='cloud-state online';}catch(e){$('cloudState').textContent='Sin conexión: guardado local';$('cloudState').className='cloud-state offline';}}
async function cloudPutHistory(entry){try{const r=await fetch(`/api/history/${entry.date}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(entry)});if(!r.ok)throw Error('HTTP '+r.status);}catch(e){$('cloudState').textContent='No se pudo sincronizar el cierre';$('cloudState').className='cloud-state offline';}}
function saveCurrent(){const d=getDay();d.assigned=Math.max(1,Number($('packageCount').value)||30);d.rate=Math.max(0,Number($('payRate').value)||1.8);d.stops=routeRows;localStorage.setItem('rutamoto_day_'+dayKey(),JSON.stringify(d));if(cloudReady){clearTimeout(syncTimer);syncTimer=setTimeout(()=>cloudPutDay(dayKey(),d),350);}}
$('packageCount').addEventListener('input',()=>{saveCurrent();renderDashboard();});
$('payRate').addEventListener('input',()=>{saveCurrent();renderDashboard();});
$('workDate').addEventListener('change',async()=>{const date=dayKey();if(cloudReady){try{const r=await fetch(`/api/day/${date}`);if(r.ok){const remote=await r.json();if(remote)localStorage.setItem('rutamoto_day_'+date,JSON.stringify(remote));}}catch(e){}}const d=getDay();$('packageCount').value=d.assigned;$('payRate').value=d.rate;routeRows=d.stops||[];renderDashboard();renderStops();});
$('saveDay').onclick=()=>{saveCurrent();const d=getDay();const delivered=(d.stops||[]).filter(x=>x.status==='delivered').length;const failed=(d.stops||[]).filter(x=>x.status==='not_found').length;const entry={date:dayKey(),assigned:d.assigned,delivered,notFound:failed,earnings:delivered*d.rate};dayHistory=dayHistory.filter(x=>x.date!==entry.date);dayHistory.push(entry);localStorage.setItem('rutamoto_history',JSON.stringify(dayHistory));cloudPutHistory(entry);renderDashboard();status(`Cierre guardado: ${delivered} entregas, ${failed} no encontrados y S/ ${entry.earnings.toFixed(2)} estimados.`,'ok');};
function renderStops(){
 $('ordered').innerHTML='';routeRows.forEach((p,i)=>{const li=document.createElement('li');const name=document.createElement('span');name.className='stop-name';name.innerHTML=`<b>${i+1}.</b> ${escapeHtml(p.direccion)} <span>· ${p.latitud.toFixed(5)}, ${p.longitud.toFixed(5)}</span>`;const sel=document.createElement('select');sel.className='stop-status '+(p.status||'pending');sel.innerHTML='<option value="pending">Pendiente</option><option value="delivered">Entregada</option><option value="not_found">No encontrado</option>';sel.value=p.status||'pending';sel.addEventListener('change',()=>{p.status=sel.value;sel.className='stop-status '+p.status;saveCurrent();renderDashboard();});li.append(name,sel);$('ordered').appendChild(li);});
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function status(msg,type=''){ $('status').className='status '+type; $('status').textContent=msg; }
const initialDay=getDay();$('packageCount').value=initialDay.assigned;$('payRate').value=initialDay.rate;routeRows=initialDay.stops||[];renderDashboard();
function clearMap(){markers.forEach(m=>map.removeLayer(m));markers=[];if(routeLayer){map.removeLayer(routeLayer);routeLayer=null;}}
function cleanLines(){return $('addresses').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);}
$('sample').onclick=()=>{$('origin').value='Plaza San Martín, Cercado de Lima, Lima';$('addresses').value='Parque Kennedy, Miraflores, Lima, Perú\nCentro Comercial Salaverry, Jesús María, Lima, Perú\nPlaza San Miguel, San Miguel, Lima, Perú\nReal Plaza Centro Cívico, Cercado de Lima, Lima, Perú';status('Ejemplo cargado: 4 direcciones de prueba. Pulsa “Geocodificar y optimizar ruta”.','ok');};
$('clear').onclick=()=>{$('origin').value='';$('addresses').value='';$('file').value='';clearMap();routeRows=[];currentRoute=[];saveCurrent();renderStops();$('ordered').innerHTML='<li class="empty">Aún no hay una ruta calculada.</li>';$('mapSub').textContent='Los puntos aparecerán aquí.';$('stats').innerHTML='<div><strong>—</strong><span>Distancia</span></div><div><strong>—</strong><span>Tiempo estimado</span></div><div><strong>—</strong><span>Entregas</span></div>';$('download').disabled=$('maps').disabled=true;status('Formulario limpio. Se eliminaron las paradas de la jornada seleccionada.','ok');};
$('file').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;try{const buf=await f.arrayBuffer();let rows;if(f.name.toLowerCase().endsWith('.csv')){const wb=XLSX.read(new TextDecoder().decode(buf),{type:'string'});rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1});}else{const wb=XLSX.read(buf);rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1});}if(!rows.length)throw Error('El archivo no contiene filas.');let header=rows[0].map(x=>String(x||'').toLowerCase().trim());let idx=header.findIndex(x=>['direccion','dirección','address','destino','dirección de entrega'].includes(x));let start=idx>=0?1:0;idx=idx>=0?idx:0;const vals=rows.slice(start).map(r=>String(r[idx]||'').trim()).filter(Boolean);$('addresses').value=vals.join('\n');status(`Se importaron ${vals.length} direcciones del archivo.`,'ok');}catch(err){status('No se pudo leer el archivo: '+err.message,'error');}});
async function apiJson(url, options={}) {
 const response = await fetch(url, options);
 let data={}; try { data=await response.json(); } catch (_) {}
 if(!response.ok) throw Error(data.error || `Error del servidor (${response.status})`);
 return data;
}
async function geocode(q){
 const data=await apiJson(`/api/geocode?q=${encodeURIComponent(q)}`);
 return {name:data.name,lat:Number(data.lat),lon:Number(data.lon)};
}
async function table(coords){
 const data=await apiJson('/api/route-table',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({coordinates:coords})});
 if(!data.distances) throw Error('El servidor no devolvió las distancias viales.');
 return data.distances;
}
function optimize(matrix){const n=matrix.length;let unvisited=new Set(Array.from({length:n-1},(_,i)=>i+1));let order=[0],cur=0;while(unvisited.size){let best=-1,cost=Infinity;for(const j of unvisited){const v=matrix[cur][j];if(v!=null&&v<cost){cost=v;best=j;}}if(best<0)throw Error('Hay puntos sin conexión vial. Revisa las direcciones.');order.push(best);unvisited.delete(best);cur=best;}
let improved=true,passes=0;while(improved&&passes++<30){improved=false;for(let i=1;i<order.length-1;i++){for(let k=i+1;k<order.length;k++){const a=order[i-1],b=order[i],c=order[k],d=k+1<order.length?order[k+1]:null;let old=matrix[a][b]+(d===null?0:matrix[c][d]);let neu=matrix[a][c]+(d===null?0:matrix[b][d]);if(old!=null&&neu!=null&&neu+1<old){order.splice(i,k-i+1,...order.slice(i,k+1).reverse());improved=true;}}}}return order;}
$('plan').onclick=async()=>{const origin=$('origin').value.trim(),addresses=cleanLines();if(!origin||!addresses.length){status('Ingresa el punto de partida y al menos una dirección de entrega.','error');return;}const max=+$('limit').value;if(addresses.length>max){status(`Has ingresado ${addresses.length} entregas. El límite seleccionado es ${max}; aumenta el límite o divide la ruta.`,'error');return;}if(addresses.length>40){status('Para mantener la estabilidad del servicio público, divide la ruta en grupos de hasta 40 entregas.','error');return;}
$('plan').disabled=true;$('download').disabled=$('maps').disabled=true;clearMap();const previousStatuses=new Map(routeRows.map(p=>[p.direccion,p.status||'pending']));routeRows=[];try{status('Buscando punto de partida…');const points=[await geocode(origin)];for(let i=0;i<addresses.length;i++){status(`Ubicando entrega ${i+1} de ${addresses.length}: ${addresses[i]}`);await sleep(1050);points.push(await geocode(addresses[i]));}
status('Calculando distancias viales y optimizando el orden…');const matrix=await table(points);const order=optimize(matrix);const ordered=order.map(i=>points[i]);const coords=ordered.map(p=>`${p.lon},${p.lat}`).join(';');status('Trazando el recorrido por carretera…');const rd=await apiJson('/api/route',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({coordinates:ordered.map(p=>({lat:p.lat,lon:p.lon}))})});if(rd.code!=='Ok'||!rd.routes?.length)throw Error('No existe un recorrido vial continuo para estos puntos.');const r=rd.routes[0];routeLayer=L.geoJSON(r.geometry,{style:{color:'#e60000',weight:5,opacity:.85}}).addTo(map);
ordered.forEach((p,i)=>{const label=i===0?'INICIO':String(i);const m=L.marker([p.lat,p.lon],{title:label}).addTo(map).bindPopup(`<b>${label}</b><br>${p.name}`);markers.push(m);});
map.fitBounds(routeLayer.getBounds(),{padding:[30,30]});$('mapSub').textContent=`${addresses.length} entregas · inicio fijo · termina en la última entrega`;
$('stats').innerHTML=`<div><strong>${(r.distance/1000).toFixed(1)} km</strong><span>Distancia estimada</span></div><div><strong>${Math.round(r.duration/60)} min</strong><span>Tiempo estimado sin tráfico</span></div><div><strong>${addresses.length}</strong><span>Entregas</span></div>`;
routeRows=ordered.slice(1).map((p,i)=>({orden:i+1,direccion:p.name,latitud:p.lat,longitud:p.lon,status:previousStatuses.get(p.name)||'pending'}));renderStops();currentRoute=ordered;saveCurrent();$('download').disabled=$('maps').disabled=false;status('Ruta optimizada correctamente. Revisa que cada punto esté ubicado donde corresponde.','ok');
}catch(e){console.error('RutaMoto planner error:',e);status(e.message||'No se pudo calcular la ruta. Revisa las direcciones e inténtalo nuevamente.','error');}finally{$('plan').disabled=false;}};
function escapeHtml(s){return s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
$('fit').onclick=()=>{if(routeLayer)map.fitBounds(routeLayer.getBounds(),{padding:[30,30]});};
$('download').onclick=()=>{const csv=['orden,direccion,estado,latitud,longitud',...routeRows.map(r=>[r.orden,'"'+r.direccion.replace(/"/g,'""')+'"',r.status||'pending',r.latitud,r.longitud].join(','))].join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));a.download='ruta_optimizada.csv';a.click();URL.revokeObjectURL(a.href);};
$('maps').onclick=()=>{if(!currentRoute.length)return;const dest=currentRoute[currentRoute.length-1];const waypoints=currentRoute.slice(1,-1).map(p=>`${p.lat},${p.lon}`).join('/');let url=`https://www.google.com/maps/dir/?api=1&origin=${currentRoute[0].lat},${currentRoute[0].lon}&destination=${dest.lat},${dest.lon}&travelmode=driving`;if(waypoints)url+=`&waypoints=${encodeURIComponent(waypoints)}`;window.open(url,'_blank','noopener');};

// Recupera los datos de PostgreSQL al abrir RutaMoto en cualquier dispositivo.
(async function cloudBootstrap(){
  try {
    const health=await fetch('/api/health'); if(!health.ok) throw Error('API no disponible');
    const h=await health.json(); if(!h.ok) throw Error('Base de datos no disponible');
    const hist=await fetch('/api/history'); if(hist.ok){dayHistory=await hist.json();localStorage.setItem('rutamoto_history',JSON.stringify(dayHistory));}
    const r=await fetch(`/api/day/${dayKey()}`); if(r.ok){const remote=await r.json();if(remote)localStorage.setItem('rutamoto_day_'+dayKey(),JSON.stringify(remote));}
    cloudReady=true;
    const d=getDay();$('packageCount').value=d.assigned;$('payRate').value=d.rate;routeRows=d.stops||[];renderDashboard();renderStops();
    $('cloudState').textContent='Sincronizado en la nube';$('cloudState').className='cloud-state online';
  } catch(e) { $('cloudState').textContent='Modo local · nube no conectada';$('cloudState').className='cloud-state offline'; }
})();
