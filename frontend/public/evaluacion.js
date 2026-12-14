const byId = id => document.getElementById(id);
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));
const normalize = value => value.toLocaleLowerCase('es-PE').normalize('NFD').replace(/\p{Diacritic}/gu, '');
const statusClass = status => status.replaceAll(' ', '-');
const limaDate = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Lima' });
let data;
let selected = 'A01';

function drawSummary() {
  const entries = [
    ['Conforme', 'Conformes', 'dot'], ['Parcial', 'Parciales', 'dot partial'],
    ['No aplica', 'No aplican', 'dot na'], ['Vulnerable', 'Vulnerables', 'dot vulnerable'],
  ];
  byId('summary').innerHTML = entries.map(([key, label, dot]) =>
    `<div class="metric"><span class="${dot}" aria-hidden="true"></span><strong>${data.summary[key] || 0}</strong><span>${label}</span></div>`
  ).join('');
  byId('case-total').textContent = `${data.categories.reduce((n, category) => n + category.cases.length, 0)} casos`;
}

function drawCategories() {
  byId('categories').innerHTML = data.categories.map(category => `
    <button type="button" class="category-button" data-id="${escape(category.id)}" aria-pressed="${category.id === selected}">
      <span class="category-code">${escape(category.id)}</span><span class="category-name">${escape(category.name)}</span>
      <span class="category-count">${category.cases.length}</span>
    </button>`).join('');
}

function renderRun(run) {
  if (!run) return '';
  const { before, after, burp, zap } = run;
  const rows = [
    ['Stock físico', before.stock, after.stock], ['Unidades reservadas', before.reserved, after.reserved],
    ['Movimientos del kardex', before.movements, after.movements],
    ['Último movimiento', `#${before.lastMovement}`, `#${after.lastMovement}`],
  ];
  const localDate = limaDate.format(new Date(run.recordedAt));
  const zapSection = zap ? `
    <section class="proof-card">
      <h4>ZAP ${escape(zap.version)} · Revisión pasiva</h4>
      <p>${zap.responses.length} respuestas públicas del aula revisadas en modo seguro.</p>
      <ul>${zap.responses.map(item => `<li><code>${escape(item.path)}</code> · HTTP ${escape(item.status)}</li>`).join('')}</ul>
      <p>${zap.alerts.length ? `Observaciones de ZAP: ${zap.alerts.map(item => `${escape(item.name)} (${escape(item.risk)})`).join(', ')}.` : 'ZAP no emitió avisos en las respuestas observadas.'} La validación del rol y del kardex corresponde a la comprobación funcional.</p>
    </section>` : '';
  return `<section class="proof" aria-label="Evidencia del ensayo D2">
    <div class="proof-head"><div><h3>Evidencia del rechazo del cliente</h3>
      <p>${escape(run.sku)} · ${escape(localDate)} (Lima) · ${escape(run.environment)}</p></div>
      <span class="status status--Conforme">Control verificado</span>
    </div>
    <div class="proof-grid">
      <section class="proof-card">
        <h4>Burp Suite Community ${escape(burp.version)}</h4>
        <p>Solicitud de ajuste del caso D2 con una cuenta autenticada de cliente.</p>
        <pre><code>${escape(burp.method)} ${escape(burp.path)}\nSolicitud: ingreso de ${escape(burp.request.body.quantity)} unidades\nHTTP ${escape(burp.status)} · ${escape(burp.detail)}\nEvento de Auditoría: #${escape(burp.eventId)}</code></pre>
        <p>Extracto de la solicitud y respuesta. Se omitieron la sesión y las credenciales.</p>
      </section>
      <section class="proof-card">
        <h4>Comparación desde la cuenta administradora</h4>
        <table><thead><tr><th scope="col">Control</th><th scope="col">Antes</th><th scope="col">Después</th></tr></thead>
        <tbody>${rows.map(([label, first, last]) => `<tr><th scope="row">${label}</th><td>${escape(first)}</td><td>${escape(last)}</td></tr>`).join('')}</tbody></table>
        <p>${run.sameLedger ? 'Las filas observadas del kardex fueron idénticas antes y después.' : 'El kardex presentó diferencias.'}</p>
      </section>
      ${zapSection}
    </div>
    ${burp.image ? `<figure class="proof-figure"><a href="${escape(burp.image)}" aria-label="Abrir captura de Burp a tamaño completo">
      <img src="${escape(burp.image)}" width="1200" height="237" loading="lazy" alt="Historial HTTP de Burp mostrando el POST del aula y la respuesta 403"></a>
      <figcaption>Captura del historial de Burp. Selecciónala para verla a tamaño completo.</figcaption></figure>` : ''}
  </section>`;
}

function renderHeaderRun(run) {
  if (!run) return '';
  const { before, after, capture } = run;
  const card = (title, stage) => `<section class="proof-card">
    <h4>${title}</h4>
    <p>${escape(stage.source)} · ${escape(limaDate.format(new Date(stage.recordedAt)))} (Lima)</p>
    <dl class="header-values">${stage.items.map(({ label, value }) => `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>
  </section>`;
  return `<section class="proof" aria-label="Evidencia de cabeceras en ZAP">
    <div class="proof-head"><div><h3>Cabeceras antes y después</h3><p>${escape(run.scope)}</p></div></div>
    <div class="proof-grid">${card('Antes de la corrección', before)}${card('Después · ZAP', after)}</div>
    <details class="response-policy"><summary>Ver política de contenido completa</summary><pre><code>${escape(after.policy)}</code></pre></details>
    <figure class="proof-figure"><a href="${escape(capture.url)}" aria-label="Abrir captura de ZAP a tamaño completo">
      <img src="${escape(capture.url)}" width="${escape(capture.width)}" height="${escape(capture.height)}" loading="lazy" alt="${escape(capture.alt)}"></a>
      <figcaption>${escape(capture.caption)}</figcaption></figure>
  </section>`;
}

function renderCase(item) {
  const evidence = item.evidence.filter(value => value.trim());
  const wstg = item.wstg === 'Complementaria' ? 'Comprobación complementaria' : `WSTG-${item.wstg}`;
  return `<details class="case" data-case-id="${escape(item.id)}">
    <summary><span class="case-id">${escape(item.id)}</span><span class="case-summary">${escape(item.area)}</span>
    <span class="status status--${escape(statusClass(item.status))}">${escape(item.status)}</span></summary>
    <div class="case-body">
      <div><h3>Objetivo</h3><p>${escape(item.objective)}</p><h3>Resultado registrado</h3><p>${escape(item.result)}</p>
        ${item.cause ? `<h3>Causa identificada</h3><p>${escape(item.cause)}</p>` : ''}
        ${item.remediation ? `<h3>Mitigación documentada</h3><p>${escape(item.remediation)}</p>` : ''}
      </div>
      <div class="case-meta"><h3>Prueba y evidencia</h3><div class="chips"><span class="chip">${escape(wstg)}</span>
        ${item.tools.map(tool => `<span class="chip">${escape(tool)}</span>`).join('')}</div>
        <h3>Registros vinculados</h3><p class="evidence-tags">${evidence.length ? evidence.map(escape).join(' · ') : 'Sin registro individual'}</p>
        ${item.finding ? `<a class="small-link" href="/hallazgos.html?hallazgo=${encodeURIComponent(item.finding)}">Hallazgo ${escape(item.finding)} · ${escape(item.severity)}</a>` : ''}
        ${item.finding ? `<a class="small-link" href="/hallazgos.html?hallazgo=${encodeURIComponent(item.finding)}&amp;vista=evidencia">Ver evidencia</a>
          <a class="small-link" href="/hallazgos.html?hallazgo=${encodeURIComponent(item.finding)}&amp;vista=mitigacion">Antes y después</a>` : ''}
        ${item.localRun ? '<a class="small-link" href="/hallazgos.html?hallazgo=H11&amp;vista=evidencia">Registro del rechazo · H11</a>' : ''}
        ${item.demo ? `<a class="small-link" href="${escape(item.demo.url)}">${escape(item.demo.label)} ↗</a>` : ''}
      </div>
      ${renderRun(item.localRun)}
      ${renderHeaderRun(item.headerRun)}
    </div></details>`;
}

function drawCases() {
  const category = data.categories.find(item => item.id === selected);
  byId('category-title').textContent = `${category.id} · ${category.name}`;
  const query = normalize(byId('query').value.trim());
  const filter = byId('result-filter').value;
  const cases = category.cases.filter(item => {
    const searchable = [item.id, item.wstg, item.area, item.objective, item.result, ...item.evidence, ...item.tools];
    return (!filter || item.status === filter) && normalize(searchable.join(' ')).includes(query);
  });
  byId('shown').textContent = `${cases.length} de ${category.cases.length} casos`;
  byId('cases').innerHTML = cases.length ? cases.map(renderCase).join('') :
    '<p class="empty">No hay casos que coincidan con esos filtros.</p>';
}

async function start() {
  try {
    const response = await fetch('/owasp-auditoria.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('No se pudo leer la matriz.');
    data = await response.json();
    byId('scope').textContent = data.scope;
    byId('top10').textContent = data.standard;
    byId('wstg').textContent = data.guide;
    byId('note').textContent = data.note;
    drawSummary();
    const requested = new URLSearchParams(location.search).get('case');
    const category = data.categories.find(entry => entry.cases.some(item => item.id === requested));
    if (category) selected = category.id;
    drawCategories();
    drawCases();
    if (category) {
      const row = [...document.querySelectorAll('.case')].find(item => item.dataset.caseId === requested);
      row.open = true;
      if (document.referrer.startsWith(location.origin)) row.scrollIntoView({ block: 'nearest' });
    }
    byId('categories').addEventListener('click', event => {
      const button = event.target.closest('.category-button');
      if (!button || button.dataset.id === selected) return;
      selected = button.dataset.id;
      for (const item of byId('categories').querySelectorAll('button')) {
        item.setAttribute('aria-pressed', String(item === button));
      }
      drawCases();
    });
    byId('query').addEventListener('input', drawCases);
    byId('result-filter').addEventListener('change', drawCases);
  } catch {
    byId('category-title').textContent = 'No se pudo cargar la evaluación';
    byId('cases').innerHTML = '<p class="empty">Actualiza la página para volver a cargar el registro de casos.</p>';
  }
}

start();
