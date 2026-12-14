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
  const currentEvidence = current ? '<div class="evidence-current">' + renderStage('Estado de la copia local actual', current) +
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

function renderDetail() {
  const panel = byId('detail');
  const finding = data.findings.find(item => item.id === active);
  panel.setAttribute('aria-busy', 'false');
  if (!finding) {
    panel.innerHTML = '<p class="empty">Selecciona un hallazgo para ver el detalle.</p>';
    return;
  }
  const { review } = finding;
  const url = new URL(location.href);
  url.searchParams.set('hallazgo', finding.id);
  history.replaceState(null, '', url);
  const partial = finding.cases.filter(item => item.status === 'Parcial');
  const followUp = partial.length
    ? '<a class="follow-up" href="/auditoria.html#seguimiento">Verificación pendiente · ' + partial.map(item => escape(item.id)).join(', ') + ' →</a>'
    : '<span class="verified-label">Corregido en la copia local</span>';
  const cases = finding.cases.map(item => {
    const guide = item.wstg === 'Complementaria' ? 'Control complementario' : 'WSTG-' + item.wstg;
    return '<a class="linked-case" href="/evaluacion.html?case=' + encodeURIComponent(item.id) + '">' +
      escape(item.id + ' · ' + guide + ' · ' + item.status) + '</a>';
  }).join('');
  const related = finding.id === 'H11'
    ? '<a class="linked-case" href="/evaluacion.html?case=A01-01">A01-01 · Burp y comparación del kardex</a>' : '';
  const category = finding.categories.map(code => '<span class="category-chip">OWASP ' + escape(code) + ':2025</span>').join(' ');
  const verified = review ? '<section class="detail-card"><h3>Qué se verificó</h3><ul class="finding-checks">' +
    review.verified.map(item => '<li>' + escape(item) + '</li>').join('') + '</ul></section>' :
    card('Resultado de la revisión', finding.validation);
  panel.innerHTML = '<header class="detail-head"><div><span class="finding-code">HALLAZGO ' + escape(finding.id) +
    '</span><h2>' + escape(finding.title) + '</h2><p class="detail-subtitle">' + category + ' ' + followUp +
    '</p></div><span class="severity severity--' + escape(finding.severity) + '">Severidad ' +
    escape(finding.severity.toLocaleLowerCase('es-PE')) + '</span></header>' + renderEvidence(review) +
    '<div class="detail-grid">' +
    (review ? card('Justificación de severidad', review.severityReason, 'impact-card') : '') + verified +
    card('Causa raíz', finding.cause) + card('Mitigación registrada', finding.mitigation, 'mitigation-card') +
    card('Comprobación documentada', finding.reproduction) + card('Impacto potencial', finding.potentialImpact) +
    card('Validación y descarte de falso positivo', review?.assessment ?? finding.evidenceNote, 'false-positive-card wide') +
    '<section class="detail-card wide"><h3>Referencias de código</h3><div class="code-refs">' +
    '<div class="code-ref"><span>Versión previa</span><code>' + escape(finding.codeReferences.antes) + '</code></div>' +
    '<div class="code-ref"><span>Cambio registrado</span><code>' + escape(finding.codeReferences.despues) + '</code></div>' +
    '</div></section>' +
    '<section class="detail-card wide"><h3>Casos y fuentes registradas</h3><div class="linked-cases">' + cases + related +
    '</div><div class="tag-row">' + finding.tools.map(tool => '<span class="tag">' + escape(tool) + '</span>').join('') +
    '</div><p class="evidence-ref">' + escape(finding.evidenceRefs) + '</p></section></div>';
}

async function start() {
  try {
    const response = await fetch('/owasp-hallazgos.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('No se pudo cargar el registro.');
    data = await response.json();
    const id = new URLSearchParams(location.search).get('hallazgo');
    if (data.findings.some(finding => finding.id === id)) active = id;
    byId('source-note').textContent = 'Hallazgos de la revisión académica local. Las fichas indican si la evidencia proviene de código, de una respuesta HTTP o de una prueba funcional.';
    renderSummary();
    renderTools();
    renderList();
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
