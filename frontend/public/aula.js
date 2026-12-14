const el = id => document.getElementById(id);
const sku = 'AUD-FIL-01';
const pid = 1;
let user = null;
let current = null;
let busy = false;
const stateKey = 'roda-aula-d2';
function trial() { return JSON.parse(sessionStorage.getItem(stateKey) || 'null'); }
function saveTrial(t) { sessionStorage.setItem(stateKey, JSON.stringify(t)); }
async function request(path, data) {
  const options = {cache:'no-store', credentials:'same-origin'};
  if (data !== undefined) Object.assign(options, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)});
  const response = await fetch('/api/' + path, options);
  const value = await response.json();
  return {
    code:response.status,
    value,
    eventId:response.headers.get('X-RODA-Audit-Event'),
    alertId:response.headers.get('X-RODA-Audit-Alert'),
  };
}
async function read(path, data) {
  const {code,value} = await request(path, data);
  if (code !== 200) throw new Error(value.detail || 'La consulta falló ('+code+').');
  return value;
}
function message(id, text) { el(id).textContent = text; }
function compare() {
  const t = trial();
  const eventId = t?.code === 403 && /^\d+$/.test(t.eventId || '') ? t.eventId : null;
  const alertId = /^\d+$/.test(t?.alertId || '') ? t.alertId : null;
  el('audit-action').hidden = !current || !eventId;
  if (eventId) {
    el('audit-event').href = '/gestion/auditoria?evento=' + eventId;
    message('audit-event', 'Ver rechazo #' + eventId + ' en la bitácora');
  }
  el('audit-alert').href = alertId ? '/gestion/auditoria?evento=' + alertId : '/gestion/auditoria?resultado=alerta';
  message('audit-alert', alertId ? 'Ver alerta #' + alertId + ' en la bitácora' : 'Ver alertas en la bitácora');
  if (!t || !current) return message('comparison','');
  const summary = 'Referencia D2: '+t.stock+' unidades y '+t.count+' movimientos.';
  if (t.code == null) return message('comparison',summary+' Referencia guardada para el control de permisos.');
  const equal = current.stock === t.stock && current.count === t.count && current.last === t.last && current.reserved === t.reserved;
  message('comparison',summary+' Verificación posterior: '+current.stock+' unidades y '+current.count+' movimientos. HTTP '+t.code+'. '+(t.code===403 && equal ? 'Rechazo confirmado. Stock, reservas y kardex conservados.' : 'El resultado difiere de lo esperado. Revisa el historial.'));
}
async function refresh() {
  const stock = await read('admin/list/inventory?q='+sku);
  const moves = await read('admin/list/movements?product_id='+pid+'&sort=id&direction=desc&limit=10');
  const p = stock.items.find(row => row.sku === sku && row.id === pid);
  if (!p) throw new Error('Falta el producto del aula.');
  current = {stock:p.stock,reserved:p.reserved,count:moves.total,last:moves.items[0]?.id || 0};
  for (const key of ['stock','reserved','count']) message(key,current[key]);
  el('ledger').replaceChildren();
  for (const m of moves.items) {
    const tr = el('ledger').insertRow();
    for (const value of [m.created_at.slice(0,19).replace('T',' '),m.reason,m.user_name,(m.quantity>0?'+':'')+m.quantity,m.available_before,m.available_after])
      tr.insertCell().textContent = value;
  }
  compare();
}
async function session() {
  user = await read('auth/me');
  const admin = user?.role === 'admin';
  el('audit-nav').hidden = !admin;
  el('work').hidden = !user;
  el('leave').hidden = !user;
  el('evidence').hidden = true;
  el('audit-action').hidden = true;
  current = null;
  el('ledger').replaceChildren();
  for (const id of ['stock','reserved','count','comparison','outcome']) message(id,'');
  message('session',user ? 'Sesión activa · '+user.name+' ('+user.role+')' : 'Selecciona el rol e ingresa con su contraseña del aula.');
  if (!user) return;
  message('heading',admin ? 'D1 · Ajustar existencias' : 'D2 · Comprobar permisos de cliente');
  message('send',admin ? 'Registrar movimiento' : 'Intentar ajuste como cliente');
  message('instruction',admin ? 'Los ingresos aumentan el saldo y las mermas lo reducen. La referencia conserva el saldo y el último movimiento para la comparación.' : 'El rol cliente carece de permiso para modificar existencias. La bitácora registra los rechazos y agrupa tres en diez minutos en una alerta.');
  if (admin) { await refresh(); el('evidence').hidden = false; }
}
async function run(fn) {
  if (busy) return;
  busy = true;
  const buttons = [...document.querySelectorAll('button')];
  buttons.forEach(b=>b.disabled=true);
  message('error','');
  try { await fn(); } catch (e) { message('error',e.message || 'No se pudo contactar con el aula.'); }
  finally { busy = false; buttons.forEach(b=>b.disabled=false); }
}
el('login').onsubmit = e => { e.preventDefault(); run(async()=>{
  await read('auth/logout',{});
  const role = el('role').value;
  try { await read('auth/login',{email:role+'@aula.test',password:el('password').value}); }
  finally { el('password').value=''; await session(); }
}); };
el('leave').onclick = ()=>run(async()=>{ await read('auth/logout',{}); await session(); });
el('adjust').onsubmit = e => { e.preventDefault(); run(async()=>{
  const who = await read('auth/me');
  if (!who || who.id !== user?.id) { await session(); throw new Error('La sesión cambió. Revisa la cuenta activa.'); }
  const kind=el('kind').value;
  const units=Number(el('units').value);
  if (!Number.isSafeInteger(units) || units<1) throw new Error('Ingresa una cantidad entera positiva.');
  const {code,value,eventId,alertId}=await request('admin/inventory',{product_id:pid,kind,quantity:kind==='merma' ? -units : units,reason:el('reason').value.trim()});
  const reference = code===403 && eventId ? ' · Evento #'+eventId : '';
  const alert = code===403 && alertId ? ' · Alerta #'+alertId+' registrada.' : '';
  message('outcome','HTTP '+code+' · '+(value.detail || (code===200 ? 'Movimiento registrado.' : 'Respuesta inesperada.'))+reference+alert);
  if (who.role==='admin') { await refresh(); return; }
  const t=trial();
  if (t) saveTrial({...t,code,eventId,alertId:alertId || t.alertId});
}); };
el('kind').onchange=()=>{el('reason').value=el('kind').value==='merma'?'Merma de inventario':'Ingreso de existencias';};
el('refresh').onclick=()=>run(refresh);
el('baseline').onclick=()=>run(async()=>{await refresh();saveTrial({...current,code:null});compare();});
el('restore').onclick=()=>run(async()=>{
  await refresh();
  if (current.stock!==10) {
    await read('admin/operations/inventory/'+pid+'/count',{counted:10,expected_stock:current.stock,expected_reserved:current.reserved,reason:'Regularización del saldo inicial'});
  }
  sessionStorage.removeItem(stateKey);
  await refresh();
  message('outcome','Saldo preparado en 10 unidades. El kardex conserva su historial.');
});
run(session);
