const byId = id => document.getElementById(id);
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));
const normalize = text => text.toLocaleLowerCase('es-PE').normalize('NFD').replace(/\p{Diacritic}/gu, '');
const limaDate = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Lima' });
let data;
let active = 'H01';

function renderSummary() {
  const items = [['high', 'alta'], ['medium', 'media'], ['low', 'baja'], ['critical', 'crítica']];
  byId('summary').innerHTML = items.map(([key, label]) =>
    '<div class="metric"><span class="metric-dot ' + key + '" aria-hidden="true"></span>' +
    '<strong>' + data.summary[key] + '</strong><span>Severidad ' + label + '</span></div>'
  ).join('');
}

function renderTools() {
  byId('tools').innerHTML = data.tools.map(tool =>
    '<article class="tool-card"><h3>' + escape(tool.name) + '</h3><p>' + escape(tool.description) + '</p>' +
    '<span class="tool-count">Registrada en ' + tool.caseCount + (tool.caseCount === 1 ? ' caso' : ' casos') + '</span>' +
    '<div class="tool-cases">' + escape(tool.cases.join(' · ')) + '</div></article>'
  ).join('');
}

function renderList() {
  const query = normalize(byId('query').value.trim());
  const severity = byId('severity').value;
  const list = data.findings.filter(finding =>
    (!severity || finding.severity === severity) &&
    normalize([finding.id, finding.title, finding.cause, finding.mitigation, ...finding.tools, ...finding.categories, ...finding.cases.map(item => item.id)].join(' ')).includes(query)
  );
  byId('total').textContent = list.length + ' de ' + data.findings.length;
  if (!list.some(finding => finding.id === active)) active = list[0]?.id;
  byId('finding-list').innerHTML = list.length ? list.map(finding =>
    '<button type="button" class="finding-button" data-id="' + escape(finding.id) +
    '" aria-pressed="' + (finding.id === active) + '"><span class="finding-id">' + escape(finding.id) +
    '</span><span class="finding-name">' + escape(finding.title) + '</span><span class="severity severity--' +
    escape(finding.severity) + '">' + escape(finding.severity) + '</span></button>'
  ).join('') : '<p class="empty">No hay hallazgos que coincidan con el filtro.</p>';
  renderDetail();
}

function renderStage(title, stage) {
  const date = stage.recordedAt ? ' · ' + limaDate.format(new Date(stage.recordedAt)) + ' (Lima)' : '';
  const items = stage.items.map(item => '<div><dt>' + escape(item.label) + '</dt><dd>' + escape(item.value) + '</dd></div>').join('');
  return '<section class="evidence-stage"><h4>' + title + '</h4><p class="evidence-source">' +
    escape(stage.source + date) + '</p><dl>' + items + '</dl></section>';
}

function renderEvidence(review) {
  if (!review) return '';
  const { before, after, capture, additionalCaptures = [], current, outcome, captureNote, recordUrl } = review;
  const policy = after.policy ? '<details><summary>Ver política de contenido completa</summary><pre><code>' +
    escape(after.policy) + '</code></pre></details>' : '';
  const figures = [capture, ...additionalCaptures].filter(Boolean).map(item =>
    '<figure class="evidence-figure"><a href="' + escape(item.url) + '"><img src="' + escape(item.url) +
    '" alt="' + escape(item.alt) + '" width="' + escape(item.width) + '" height="' + escape(item.height) +
    '"></a><figcaption>' + escape(item.caption) + '</figcaption></figure>'
  ).join('');
  const currentEvidence = current ? '<div class="evidence-current">' + renderStage('Última verificación local registrada', current) +
    (outcome ? '<p class="evidence-outcome">' + escape(outcome) + '</p>' : '') + '</div>' : '';
  const availability = captureNote ? '<p class="evidence-availability"><strong>Capturas y registros.</strong> ' + escape(captureNote) +
    (recordUrl ? ' <a href="' + escape(recordUrl) + '">Abrir registro contrastable</a>.' : '') + '</p>' : '';
  return '<section class="finding-evidence"><h3>Evidencia antes y después</h3><div class="evidence-stages">' +
    renderStage('Antes de la corrección', before) + renderStage('Después de la corrección', after) +
    '</div>' + currentEvidence + policy + figures + availability + '</section>';
}

function card(title, description, className = '') {
  return '<section class="detail-card ' + className + '"><h3>' + title + '</h3><p>' + escape(description) + '</p></section>';
}

const views = {resumen:'Resumen', evidencia:'Evidencia', mitigacion:'Mitigación', verificacion:'Verificación', casos:'Casos vinculados'};
const selectedView = () => {
  const key = new URLSearchParams(location.search).get('vista');
  return Object.hasOwn(views,key) ? key : 'resumen';
};
function excerpt(label, location, text, tone) {
  return `<section class="excerpt ${tone}"><h4>${escape(label)}</h4><small>${escape(location)}</small><pre><code>${escape(text)}</code></pre></section>`;
}
function functionalProof(f) {
  const proof = f.review.localProof;
  const source = data.sources[f.id];
  const controls = new Map(source.controls.map(c=>[c.name,c.record]));
  const format = (type,value) => {
    if (typeof value==='boolean') return value?'Sí':'No';
    if (Array.isArray(value)) return value.length===0?'Lista vacía':JSON.stringify(value);
    return (type==='HTTP'?'HTTP ':'')+String(value);
  };
  const lines=proof.rows.map(([id,key,action,index,type])=>{
    const record=controls.get(key);
    const read=k=>index===null?record[k]:record[k][index];
    const ok=JSON.stringify(read('esperado'))===JSON.stringify(read('observado'));
    return `<tr><td><a href="/evaluacion.html?case=${id}">${id}</a><small>${escape(key)}</small></td>
      <td>${escape(action)}<small>${type}</small></td><td>${escape(format(type,read('esperado')))}</td>
      <td><b>${escape(format(type,read('observado')))}</b><small>${ok?'Coincide':'Difiere'}</small></td></tr>`;
  }).join('');
  return `<section class="sample lab-proof"><h3>Verificación funcional · Python</h3>
    <p>${limaDate.format(new Date(source.recordedAt))} (Lima) · SQLite temporal · FastAPI TestClient</p>
    <p>Resultados posteriores a la corrección. Los métodos y roles proceden del guion de prueba. Los valores se leen de los registros originales, sin publicar sesiones ni archivos completos.</p>
    <table><thead><tr><th>Caso</th><th>Comprobación</th><th>Esperado</th><th>Observado</th></tr></thead><tbody>${lines}</tbody></table>
    <h4>Por qué se confirmó</h4><p>${escape(f.review.assessment)}</p>
    <details><summary>Fuentes y huellas SHA-256</summary>
    <p>Versión base de la revisión · ${escape(proof.revision)}</p>
    ${Object.entries(proof.refs).map(([id,r])=>`<p>${id} · ${escape(r.archivo)} · línea ${r.linea}</p>`).join('')}
    ${[[source.source,source.sha256],['controles.py',proof.script],['revision-codigo.json',proof.code]].map(([name,hash])=>`<p>${escape(name)}<br><small>${escape(hash)}</small></p>`).join('')}</details></section>`;
}
function traffic(f) {
  if (f.review.localProof) return functionalProof(f);
  if (f.id === 'H11') {
    const {burp:b,before,after,sameLedger} = data.cases.find(c=>c.id==='A01-01').localRun;
    const request = b.method+' '+b.path+'\nContent-Type: '+b.request.contentType+'\n\n'+JSON.stringify(b.request.body,null,2);
    const response = 'HTTP '+b.status+'\nContent-Type: '+b.response.contentType+'\nx-roda-audit-event: '+b.response.auditEvent+'\n\n'+JSON.stringify({detail:b.detail},null,2);
    const pairs = [['Stock','stock'],['Reserva','reserved'],['Movimientos','movements']];
    return `<section class="sample"><h3>Burp Suite · A01-01</h3>
      <p>Solicitud del cliente y respuesta del servidor. Extracto sin identificadores de sesión.</p>
      <div class="twins">${excerpt('Solicitud','Rol cliente',request,'') }${excerpt('Respuesta','Evento #'+b.eventId,response,'fix')}</div>
      <div class="balance">${pairs.map(([label,key])=>`<div>${label}<strong>${before[key]} → ${after[key]}</strong></div>`).join('')}</div>
      <p>${sameLedger?'La huella del kardex coincide antes y después del rechazo.':'Revisar la correspondencia del kardex.'} <a href="/evaluacion.html?case=A01-01">Consultar el caso</a></p>
      <p>Las capturas operativas y las alertas corresponden a sesiones independientes. Sus saldos y eventos se comparan dentro de cada sesión.</p></section>`;
  }
  if (f.id !== 'H04') return '';
  const previous = f.review.previousSample;
  const {after} = data.cases.find(c=>c.id==='A02-05').headerRun;
  return `<section class="sample"><h3>OWASP ZAP · A02-05</h3>
    <div class="twins">${excerpt('Solicitud','ZAP 2.17.1 · sin sesión',after.items[0].value,'')}
    ${excerpt('Respuesta','Cabeceras seleccionadas',after.items[1].value+'\nX-Frame-Options: '+after.items[3].value+'\nContent-Security-Policy: '+after.policy,'fix')}</div>
    <details><summary>Muestra anterior de ZAP ${escape(previous.version)} · ${previous.responses.length} respuestas</summary>
    <p>Consultas sin sesión. El estado de la página de gestión no acredita acceso a datos privados.</p>
    ${previous.responses.map(row=>excerpt('GET '+row.ruta,'HTTP '+row.estado,Object.entries(row.cabeceras).map(([k,v])=>k+': '+v).join('\n'),'')).join('')}
    ${previous.observations.map(x=>`<p>${escape(x.ruta)} · ${escape(x.titulo)} (#${escape(x.id)}) · Observación informativa.</p>`).join('')}
    <small>${escape(previous.source)} · SHA-256 ${escape(previous.sha256)}</small></details></section>`;
}
function renderDetail() {
  const panel = byId('detail');
  const f = data.findings.find(item => item.id === active);
  panel.setAttribute('aria-busy','false');
  if (!f) {
    panel.innerHTML = '<p class="empty">Selecciona un hallazgo para ver el detalle.</p>';
    return;
  }
  const {review:r} = f;
  const {protocol:p, comparison:diff} = r;
  const view = selectedView();
  const url = new URL(location.href);
  url.searchParams.set('hallazgo', f.id);
  history.replaceState(null,'',url);
  const related = data.cases.filter(c => c.finding===f.id);
  const pending = related.filter(c=>c.status==='Parcial');
  const status = pending.length
    ? `<a class="follow-up" href="/auditoria.html#seguimiento">Verificación parcial · ${pending.map(c=>escape(c.id)).join(', ')} →</a>`
    : '<span class="verified-label">Corregido en la copia local</span>';
  const category = f.categories.map(id=>`<span class="category-chip">OWASP ${escape(id)}:2025</span>`).join(' ');
  const nav = Object.entries(views).map(([key,title])=>
    `<a href="?hallazgo=${f.id}&amp;vista=${key}" ${key===view?'aria-current="page"':''}>${title}${key==='casos'?' ('+related.length+')':''}</a>`).join('');
  const verified = `<section class="detail-card"><h3>Resultado observado</h3><ul class="finding-checks">${r.verified.map(v=>`<li>${escape(v)}</li>`).join('')}</ul></section>`;
  const follow = pending.map(c=>card('Pendiente · '+escape(c.id),c.result,'wide impact-card')).join('');
  const record = `<div class="record-link"><a href="${escape(r.recordUrl)}">Consultar registro y huella SHA-256 →</a>
    <span>${r.sourceType==='document'?'Ficha documental':'Captura y registro'} · ${escape(f.id)}</span></div>`;
  let content;
  if (view==='resumen') {
    content = `<div class="detail-grid">
      ${card('Causa raíz',f.cause)}${card('Impacto potencial',f.potentialImpact,'impact-card')}
      ${card('Justificación de severidad',r.severityReason)}${card('Medida aplicada',f.mitigation,'mitigation-card')}
      ${follow}${card('Descarte de falso positivo y límites',r.assessment,'wide false-positive-card')}</div>`;
  } else if (view==='mitigacion') {
    content = `<div class="detail-grid">${card('Causa raíz',f.cause)}${card('Mitigación específica',f.mitigation,'mitigation-card')}</div>
      <section class="sample"><h3>Cambio de código o configuración</h3>
      <p>Fragmentos seleccionados de la copia original y la versión corregida del aula.</p>
      <div class="twins">${excerpt('Antes',diff.before.location,diff.before.text,'old')}${excerpt('Después',diff.after.location,diff.after.text,'fix')}</div>
      <details><summary>Referencias del cambio</summary><p>${escape(f.codeReferences.antes)}</p><p>${escape(f.codeReferences.despues)}</p></details></section>
      <div class="detail-grid">${card('Resultado esperado',p.expected)}${verified}${follow}</div>`;
  } else if (view==='verificacion') {
    content = '';
  } else if (view==='evidencia') {
    content = record+traffic(f)+renderEvidence(r);
  } else {
    content = `<section class="sample"><h3>Controles vinculados</h3>
      ${related.map(c=>`<div class="case-row"><a href="/evaluacion.html?case=${c.id}">${escape(c.id)} · ${c.wstg==='Complementaria'?'Complementaria':'WSTG-'+escape(c.wstg)} →</a>
        <strong>${escape(c.status)}</strong><p>${escape(c.objective)}</p><small>${escape(c.tools.join(' · '))}</small><p>${escape(c.result)}</p></div>`).join('')}
      ${f.id==='H11'?'<a href="/evaluacion.html?case=A01-01">Control relacionado A01-01 · rechazo del cliente y kardex</a>':''}
      <p class="evidence-ref">${escape(f.evidenceRefs)}</p></section>`;
  }
  const protocol = `<div class="detail-grid"><section class="detail-card wide protocol"><h3>Procedimiento de verificación</h3>
    <p>${escape(p.sample)}</p><ol>${p.steps.map(s=>`<li>${escape(s)}</li>`).join('')}</ol></section>
    ${card('Resultado esperado',p.expected)}${verified}</div>`;
  panel.innerHTML = `<header class="detail-head"><div><span class="finding-code">HALLAZGO ${escape(f.id)}</span>
    <h2>${escape(f.title)}</h2><p class="detail-subtitle">${category} ${status}</p></div>
    <span class="severity severity--${escape(f.severity)}">Severidad ${escape(f.severity.toLowerCase())}</span></header>
    <nav class="dossier-nav" aria-label="Detalle del hallazgo">${nav}</nav>
    ${content}${view==='verificacion'?protocol+follow+record:''}
    <div class="record-link"><a href="/auditoria.html#trazabilidad">← Matriz de trazabilidad</a>
    <a href="?hallazgo=${f.id}&amp;vista=${view==='evidencia'?'mitigacion':'evidencia'}">${view==='evidencia'?'Examinar mitigación':'Ver evidencia'} →</a></div>`;
}
async function start() {
  try {
    const response = await fetch('/owasp-hallazgos.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('No se pudo cargar el registro.');
    data = await response.json();
    const archive=await fetch('/evidencia-fuentes.json',{cache:'no-store'});
    if (!archive.ok) throw Error('Registro no disponible');
    data.sources=(await archive.json()).findings;
    const matrix = await fetch('/owasp-auditoria.json', {cache:'no-store'});
    if (!matrix.ok) throw new Error('Matriz no disponible');
    data.cases = (await matrix.json()).categories.flatMap(g=>g.cases);
    const id = new URLSearchParams(location.search).get('hallazgo');
    if (data.findings.some(finding => finding.id === id)) active = id;
    byId('source-note').textContent = 'Hallazgos de la revisión académica local. Las fichas indican si la evidencia proviene de código, de una respuesta HTTP o de una prueba funcional.';
    renderSummary();
    renderTools();
    renderList();
    if (active===id) byId('detail').scrollIntoView({block:'start'});
    byId('detail').addEventListener('click', event=>{
      const a = event.target.closest('a[href^="?hallazgo="]');
      if (!a || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      history.pushState(null,'',a.href);
      renderDetail();
      byId('detail').scrollIntoView({block:'start'});
    });
    window.addEventListener('popstate',()=>{
      active = new URLSearchParams(location.search).get('hallazgo') || 'H01';
      byId('query').value = '';
      byId('severity').value = '';
      renderList();
    });
    byId('query').addEventListener('input', renderList);
    byId('severity').addEventListener('change', renderList);
    byId('finding-list').addEventListener('click', event => {
      const button = event.target.closest('.finding-button');
      if (!button || button.dataset.id === active) return;
      active = button.dataset.id;
      for (const item of byId('finding-list').querySelectorAll('button')) item.setAttribute('aria-pressed', String(item === button));
      renderDetail();
      byId('detail').scrollIntoView({ block: 'start' });
    });
  } catch {
    byId('source-note').textContent = 'No se pudo leer el registro de hallazgos. Actualiza la página para volver a cargarlo.';
    byId('detail').setAttribute('aria-busy', 'false');
    byId('detail').innerHTML = '<p class="empty">La evaluación está temporalmente indisponible.</p>';
  }
}

start();
