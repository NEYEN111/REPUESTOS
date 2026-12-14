const byId = id => document.getElementById(id);
const normalize = value => value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
const findingUrl = id => '/hallazgos.html?hallazgo=' + encodeURIComponent(id);
const caseUrl = id => '/evaluacion.html?case=' + encodeURIComponent(id);

const measures = {
  H01: 'Se comprueba la titularidad antes de devolver un pedido o su comprobante.',
  H02: 'El servidor rechaza escrituras de origen externo. Falta validar la cookie sobre TLS.',
  H03: 'Se restringieron los archivos públicos y se desactivaron las rutas de diagnóstico.',
  H04: 'CSP y X-Frame-Options impiden que otra página incruste el aula.',
  H05: 'Se actualizaron cuatro dependencias. Falta acreditar la aprobación de la compilación remota.',
  H06: 'Se elevó el mínimo de contraseña y se reforzó el cálculo del hash.',
  H07: 'El servicio valida el producto y el motivo y limita los datos que guarda en la bitácora.',
  H08: 'El sistema requiere una decisión explícita para confirmar el pago.',
  H09: 'Se comprueban el formato y las dimensiones antes de procesar la imagen.',
  H10: 'Los errores inesperados devuelven una referencia de soporte y ocultan detalles internos.',
  H11: 'La bitácora registra rechazos y vincula cada alerta con los eventos que la originaron.'
};
const criteria = {
  'A03-04': 'Constancia de revisión independiente del flujo remoto con la versión aprobada, el responsable y la fecha.',
  'A04-04': 'Registro de los atributos Secure, HttpOnly y SameSite de la cookie en una conexión HTTPS real del aula, con el valor de sesión oculto.'
};
function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (className) el.className = className;
  return el;
}
function link(text, url) {
  const el = node('a', text);
  el.href = url;
  return el;
}
function metric(label, count, detail, url) {
  const el = link('', url);
  el.append(node('small',label),node('strong',count),node('span',detail));
  return el;
}
function overview(findings, cases, pending) {
  const count = status => cases.filter(item => item.status === status).length;
  const summary = metric('Casos evaluados',cases.length,
    count('Conforme') + ' conformes · ' + count('Parcial') + ' parciales · ' + count('No aplica') + ' no aplican', '/evaluacion.html');
  const bar = node('div',null,'bar');
  bar.setAttribute('aria-hidden','true');
  for (const status of ['Conforme','Parcial','No aplica','Vulnerable']) {
    const segment = node('i');
    segment.style.flexGrow = count(status);
    bar.append(segment);
  }
  summary.lastChild.before(bar);
  const high = findings.filter(f => f.severity === 'Alta').length;
  const closed = findings.filter(f => f.state==='closed').length;
  byId('overview').append(summary,
    metric('Hallazgos',findings.length,high + ' de severidad alta','#hallazgos'),
    metric('Corregidos',closed,'Controles vinculados conformes','#corregidos'),
    metric('Por verificar',pending.length,'Controles con evidencia parcial','#seguimiento'));
  byId('count').textContent = pending.length;
}
function drawRegister(findings) {
  const query = normalize(byId('search').value.trim());
  const severity = byId('severity').value;
  const status = byId('state').value;
  const visible = findings.filter(f => (!byId('area').value || f.area===byId('area').value) && (!severity || f.severity === severity) && (!status || f.state === status) &&
    normalize([f.id,f.title,f.cause,f.mitigation,measures[f.id],...f.categories,...f.tools,...f.cases.flatMap(c => [c.id,c.wstg,'WSTG-'+c.wstg])].join(' ')).includes(query));
  byId('total').textContent = visible.length + ' de ' + findings.length + ' hallazgos';
  const rows = visible.map(f => {
    const row = node('tr');
    const name = node('td');
    name.append(node('small',f.area,'area-tag'),link(f.title,findingUrl(f.id)),node('small',measures[f.id] || f.mitigation));
    const priority = node('td');
    priority.append(node('span',f.severity,'severity severity--'+f.severity));
    const state = node('td');
    const needsReview = f.state === 'partial';
    const badge = needsReview ? link('Verificación parcial','#seguimiento') : node('span','Corregido');
    badge.className = 'state ' + f.state;
    state.append(badge);
    const detail = node('td');
    const open = proofLink(f.id,'evidencia','Evidencia');
    open.setAttribute('aria-label','Evidencia de '+f.id);
    detail.className='trace-links';
    detail.append(open,proofLink(f.id,'mitigacion','Mitigación'));
    row.append(node('td',f.id),name,node('td',f.categories.join(' · ')),priority,state,detail);
    return row;
  });
  if (!rows.length) {
    const row = node('tr');
    const cell = node('td','Sin coincidencias. Cambia los filtros o el término de búsqueda.','empty');
    cell.colSpan = 6;
    row.append(cell);
    rows.push(row);
  }
  byId('register').replaceChildren(...rows);
}
function followUp(pending) {
  for (const item of pending) {
    const box = node('article');
    const guide = item.wstg === 'Complementaria' ? 'Control complementario' : 'WSTG-' + item.wstg;
    box.append(node('span',item.id + ' · ' + guide,'eyebrow'),node('h3',item.area),
      node('h4','Resultado parcial'),node('p',item.result),
      node('h4','Evidencia requerida para el cierre'),node('p',criteria[item.id]),
      link('Ficha '+item.finding,findingUrl(item.finding)),link('Caso '+item.id,caseUrl(item.id)));
    byId('tasks').append(box);
  }
}
function gallery(findings) {
  const figures = [];
  for (const f of findings) {
    const {capture, additionalCaptures = [], sourceType} = f.review;
    for (const image of [capture,...additionalCaptures].filter(Boolean)) {
      const type = sourceType==='document' ? 'Ficha documental' : /burp|zap/.test(image.url) ? 'Tráfico HTTP' : 'Registro operativo';
      if (byId('type').value && byId('type').value !== type) continue;
      const figure = node('figure');
      const button = node('button');
      button.setAttribute('aria-label','Ampliar '+image.alt);
      const img = node('img');
      Object.assign(img,{src:image.url,alt:image.alt,loading:'lazy'});
      button.append(img);
      button.onclick = () => {
        Object.assign(byId('image'),{src:image.url,alt:image.alt});
        byId('caption').textContent = image.caption;
        byId('source').href = findingUrl(f.id)+'&vista=evidencia';
        byId('source').textContent = 'Abrir ficha '+f.id;
        byId('preview').showModal();
      };
      const caption = node('figcaption');
      caption.append(node('b',f.id+' · '+type),image.caption,' ',proofLink(f.id,'evidencia','Ver evidencia'));
      figure.append(button,caption);
      figures.push({figure,documentary: sourceType==='document'});
    }
  }
  figures.sort((a,b) => Number(a.documentary) - Number(b.documentary));
  byId('gallery').replaceChildren(...figures.map(item => item.figure));
}
function proofLink(id,view,title) {
  return link(title, findingUrl(id)+'&vista='+view);
}
function buildTrace(groups,findings,tools) {
  const cases = groups.flatMap(g=>g.cases.map(c=>({...c,group:g.id,category:g.name})));
  const mapped = cases.filter(c=>c.wstg!=='Complementaria').length;
  byId('trace-summary').textContent = mapped+' casos con referencia WSTG · '+(cases.length-mapped)+' controles complementarios. Los resultados corresponden al aula local.';
  for (const g of groups) byId('group').add(new Option(g.id+' · '+g.name,g.id));
  for (const t of tools) byId('tool-name').add(new Option(t.name,t.name));
  function draw() {
    const query = normalize(byId('lookup').value.trim());
    const tool = byId('tool-name').value;
    const filtered = cases.filter(c=>
      (!byId('group').value || c.group===byId('group').value) &&
      (!byId('outcome').value || c.status===byId('outcome').value) &&
      (!tool || c.tools.includes(tool) || (tool==='OWASP ZAP' && c.tools.includes('ZAP (observación pasiva)'))) &&
      normalize([c.id,c.wstg,'WSTG-'+c.wstg,c.finding,c.category,c.area,c.objective,c.result,...c.tools].join(' ')).includes(query));
    const rows = filtered.map(c=>{
      const row = node('tr');
      const item = node('td');
      item.append(link(c.id,caseUrl(c.id)),node('small',c.wstg==='Complementaria'?'Complementaria':'WSTG-'+c.wstg));
      const goal = node('td');
      goal.append(link(c.area,caseUrl(c.id)),node('small',c.objective));
      const outcome = node('td');
      outcome.append(node('span',c.status,'state '+(c.status==='Conforme'?'closed':c.status==='Parcial'?'partial':'outside')));
      const info = node('details'), heading = node('summary','Resultado');
      info.append(heading,node('small',c.result));
      outcome.append(info);
      const proof = node('td',null,'trace-links');
      if (c.finding) {
        proof.append(proofLink(c.finding,'evidencia',c.finding+' · Evidencia'),proofLink(c.finding,'mitigacion','Mitigación'));
      } else {
        proof.append(link('Ver control',caseUrl(c.id)),node('small','Sin hallazgo asociado'));
        if(c.localRun) proof.append(proofLink('H11','evidencia','Registro del 403'));
      }
      row.append(item,goal,node('td',c.tools.join(' · ')),outcome,proof);
      return row;
    });
    byId('trace-count').textContent = filtered.length+' de '+cases.length+' controles';
    if (!rows.length) {
      const row = node('tr'), cell=node('td','Sin coincidencias. Prueba con otro filtro.','empty');
      cell.colSpan=5;
      row.append(cell);
      rows.push(row);
    }
    byId('trace-body').replaceChildren(...rows);
  }
  for (const control of document.querySelectorAll('#trazabilidad input,#trazabilidad select')) control.oninput=draw;
  function filterBy(group='',tool='',status='') {
    byId('lookup').value='';
    byId('group').value=group;
    byId('tool-name').value=tool;
    byId('outcome').value=status;
    draw();
  }
  byId('clear-trace').onclick=()=>filterBy();
  draw();
  function chart(title,entries,total,action) {
    const box=node('article');
    box.append(node('h3',title));
    for (const [id,label,n] of entries) {
      const button=node('button');
      const bar=node('meter');
      bar.min=0;
      bar.max=total;
      bar.value=n;
      bar.setAttribute('aria-hidden','true');
      button.append(node('span',label),bar,node('strong',n));
      button.onclick=()=>action(id);
      box.append(button);
    }
    byId('breakdown').append(box);
  }
  chart('Hallazgos por severidad',['Alta','Media','Baja'].map(s=>[s,s,findings.filter(f=>f.severity===s).length]),findings.length,s=>{
    byId('search').value='';
    byId('area').value='';
    byId('state').value='';
    byId('severity').value=s;
    if(location.hash==='#corregidos') history.replaceState(null,'','#hallazgos');
    drawRegister(findings);
    byId('search').scrollIntoView({block:'center'});
  });
  chart('Resultado de los controles',['Conforme','Parcial','No aplica'].map(s=>[s,s,cases.filter(c=>c.status===s).length]),cases.length,s=>{
    filterBy('','',s);
    location.hash='trazabilidad';
  });
  chart('Hallazgos vinculados por categoría',groups.map(g=>[g.id,g.id,new Set(g.cases.map(c=>c.finding).filter(Boolean)).size]),findings.length,id=>{
    filterBy(id);
    location.hash='trazabilidad';
  });
  for(const button of byId('breakdown').lastChild.querySelectorAll('button')) {
    button.title=groups.find(g=>g.id===button.firstChild.textContent).name;
  }
  const sources = [
    ['Burp Suite Community','HTTP 403','A01-01','H11','La solicitud del cliente fue rechazada. El contraste funcional conservó 10 unidades, 0 reservas y un movimiento.'],
    ['OWASP ZAP','HTTP 200','A02-05','H04','La respuesta de /aula.html incorporó las dos cabeceras de protección. El análisis fue pasivo y sin sesión.'],
    ['Prueba funcional Python','Stock y kardex','A06-01','H07','Un ajuste válido generó un movimiento. El rechazo y la reversión conservaron los saldos de sus respectivos casos.']
  ];
  for(const [name,title,id,finding,description] of sources) {
    const box=node('article');
    const preview=proofLink(finding,'evidencia','');
    const img=node('img'), image=findings.find(f=>f.id===finding).review.capture;
    Object.assign(img,{src:image.url,alt:image.alt,loading:'lazy'});
    preview.append(img);
    const filter=link('Filtrar matriz →','#trazabilidad');
    filter.addEventListener('click',()=>filterBy('',name));
    filter.textContent='Ver controles ('+tools.find(t=>t.name===name).caseCount+') →';
    box.append(preview,node('small',name),node('h3',title),node('p',description),link(id,caseUrl(id)),proofLink(finding,'evidencia','Evidencia'),filter);
    byId('methods').append(box);
  }
}

async function load(path) {
  const response = await fetch(path,{cache:'no-store'});
  if (!response.ok) throw new Error();
  return response.json();
}
async function start() {
  try {
    const [register, matrix] = await Promise.all([load('/owasp-hallazgos.json'),load('/owasp-auditoria.json')]);
    const cases = matrix.categories.flatMap(group => group.cases);
    const pending = cases.filter(item => item.status === 'Parcial');
    const findings = register.findings.map(f => {
      const applicable = cases.filter(c => c.finding === f.id && c.status !== 'No aplica');
      const closed = applicable.length > 0 && applicable.every(c => c.status === 'Conforme');
      return {...f,state:closed?'closed':'partial'};
    });
    const rank = ['Crítica','Alta','Media','Baja'];
    findings.sort((a,b)=>Number(b.state==='partial')-Number(a.state==='partial') || rank.indexOf(a.severity)-rank.indexOf(b.severity));
    for (const area of [...new Set(findings.map(f=>f.area))].sort()) byId('area').add(new Option(area,area));
    const drawMitigations=()=>{
      const selected=byId('closure').value;
      const rows=findings.filter(f=>!selected||f.state===selected).map(f=>{
        const tr=node('tr');
        const first=node('td'), change=node('td'), state=node('td'), last=node('td');
        first.append(link(f.id,findingUrl(f.id)),node('small',f.title));
        change.append(node('p',f.mitigation),proofLink(f.id,'mitigacion','Antes y después'));
        state.append(node('span',f.state==='closed'?'Corregido':'Verificación parcial','state '+f.state));
        const times=[f.review.before,f.review.after,f.review.current].map(v=>Date.parse(v?.recordedAt)).filter(Number.isFinite);
        const date=times.length ? new Date(Math.max(...times)).toLocaleDateString('es-PE',{timeZone:'America/Lima'}) : 'Sin fecha';
        last.append(node('p',date),proofLink(f.id,'evidencia','Evidencia'));
        tr.append(first,node('td',f.cause),change,state,last);
        return tr;
      });
      byId('mit-rows').replaceChildren(...rows);
      byId('mit-count').textContent=rows.length+' de '+findings.length;
    };
    byId('closure').onchange=drawMitigations;
    drawMitigations();
    overview(findings,cases,pending);
    buildTrace(matrix.categories,findings,register.tools);
    followUp(pending);
    gallery(findings);
    byId('type').onchange = () => gallery(findings);
    function selectView() {
      const key = location.hash==='#fuentes'?'metodo':location.hash.slice(1);
      if(location.hash==='#fuentes') document.querySelector('#metodo details').open=true;
      if (findings.some(f => f.id === key)) {
        location.replace(findingUrl(key));
        return;
      }
      const views = [...document.querySelectorAll('.view')];
      const active = views.find(el => el.id === key) || byId('hallazgos');
      for (const view of views) view.hidden = view !== active;
      for (const a of document.querySelectorAll('.views a')) {
        if (a.hash === '#' + active.id) a.setAttribute('aria-current','page');
        else a.removeAttribute('aria-current');
      }
      if (active.id === 'hallazgos') {
        byId('state').value = key === 'corregidos' ? 'closed' : '';
        byId('search').value = '';
        byId('area').value='';
        byId('severity').value = '';
        drawRegister(findings);
      }
    }
    for (const input of document.querySelectorAll('#hallazgos input, #hallazgos select')) {
      input.oninput = () => {
        if (location.hash === '#corregidos' && byId('state').value !== 'closed') history.replaceState(null,'','#hallazgos');
        drawRegister(findings);
      };
    }
    for (const anchor of document.querySelectorAll('.views a, #overview a[href^="#"], .view a[href^="#"]')) {
      anchor.onclick = event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        if (location.hash !== anchor.hash) history.pushState(null, '', anchor.hash);
        selectView();
        window.scrollTo(0,0);
      };
    }
    window.addEventListener('hashchange',selectView);
    selectView();
    byId('loading').hidden = true;
    byId('dashboard').hidden = false;
    if (location.hash && byId(location.hash.slice(1))?.classList.contains('view')) {
      document.querySelector('.views').scrollIntoView({block:'start'});
    }
  } catch {
    byId('loading').textContent = 'No se pudo cargar el registro. Actualiza la página para reintentar.';
  }
}
start();
