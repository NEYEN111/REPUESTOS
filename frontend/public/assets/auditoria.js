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
  const visible = findings.filter(f => (!severity || f.severity === severity) && (!status || f.state === status) &&
    normalize([f.id,f.title,f.cause,f.mitigation,measures[f.id],...f.categories,...f.tools,...f.cases.flatMap(c => [c.id,c.wstg,'WSTG-'+c.wstg])].join(' ')).includes(query));
  byId('total').textContent = visible.length + ' de ' + findings.length + ' hallazgos';
  const rows = visible.map(f => {
    const row = node('tr');
    const name = node('td');
    name.append(link(f.title,findingUrl(f.id)),node('small',measures[f.id] || f.mitigation));
    const priority = node('td');
    priority.append(node('span',f.severity,'severity severity--'+f.severity));
    const state = node('td');
    const needsReview = f.state === 'partial';
    const badge = needsReview ? link('Verificación parcial','#seguimiento') : node('span','Corregido');
    badge.className = 'state ' + f.state;
    state.append(badge);
    const detail = node('td');
    const open = link('Ver ficha', findingUrl(f.id));
    open.setAttribute('aria-label','Ver ficha de '+f.id);
    detail.append(open);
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
    const {capture, additionalCaptures = [], recordUrl} = f.review;
    for (const image of [capture,...additionalCaptures].filter(Boolean)) {
      const type = recordUrl ? 'Ficha documental' : /burp|zap/.test(image.url) ? 'Tráfico HTTP' : 'Registro operativo';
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
        byId('source').href = findingUrl(f.id);
        byId('source').textContent = 'Abrir ficha '+f.id;
        byId('preview').showModal();
      };
      const caption = node('figcaption');
      caption.append(node('b',f.id+' · '+type),image.caption,' ',link('Ver ficha',findingUrl(f.id)));
      figure.append(button,caption);
      figures.push({figure,documentary: Boolean(recordUrl)});
    }
  }
  figures.sort((a,b) => Number(a.documentary) - Number(b.documentary));
  byId('gallery').replaceChildren(...figures.map(item => item.figure));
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
    overview(findings,cases,pending);
    followUp(pending);
    gallery(findings);
    byId('type').onchange = () => gallery(findings);
    function selectView() {
      const key = location.hash.slice(1);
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
  } catch {
    byId('loading').textContent = 'No se pudo cargar el registro. Actualiza la página para reintentar.';
  }
}
start();
