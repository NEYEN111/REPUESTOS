const byId = id => document.getElementById(id);

// Explicaciones orales. Las medidas, la severidad y las figuras proceden del registro de auditoría.
const explanations = {
  H01: 'Al recuperar un pedido anterior faltaba comprobar bien a quién pertenecía. Ahora el titular puede ver su pedido y su comprobante. En la prueba, otra cuenta recibió un 403 para el mismo pedido.',
  H02: 'El aula aceptaba más orígenes de los necesarios para modificar datos. Restringimos esas operaciones y comprobamos tanto el rechazo de una escritura externa como el ajuste permitido al administrador.',
  H03: 'Había rutas de documentación y archivos expuestos más allá de lo que necesitaba el aula. Limitamos la publicación y verificamos que la página siguiera abriendo mientras las rutas de diagnóstico devolvían 404.',
  H04: 'Una página ajena podía intentar mostrar el aula dentro de un marco e inducir al usuario a pulsar un botón engañoso. Añadimos dos instrucciones al navegador para impedirlo. En la captura de ZAP se leen ambas en la respuesta del servidor.',
  H05: 'El inventario de dependencias incluía versiones con avisos de seguridad. Actualizamos los paquetes, contrastamos las versiones instaladas y comprobamos que el aula seguía procesando imágenes y formularios.',
  H06: 'El registro admitía contraseñas cortas y el cálculo que protege las contraseñas guardadas tenía un coste menor. Elevamos ambos requisitos y comprobamos que una cuenta anterior actualizaba su protección al ingresar.',
  H07: 'Para ajustar existencias faltaba validar algunos datos y se guardaba más detalle del necesario. Corregimos la validación y verificamos en el kardex que un ingreso y una merma cambian el saldo y que un ajuste inválido lo conserva.',
  H08: 'Una decisión de pago podía interpretarse de forma ambigua. Ahora se exige una decisión explícita. En la prueba, subir el comprobante dejó el pedido pendiente de verificación y la confirmación autorizada lo pasó a pagado.',
  H09: 'El servidor empezaba a procesar los píxeles del comprobante antes de revisar sus dimensiones. Cambiamos ese orden y verificamos el rechazo de un archivo de texto y la conversión de una imagen válida a WebP.',
  H10: 'Algunos errores internos podían llegar al usuario. Separamos los mensajes públicos de los detalles técnicos y comprobamos que, ante una falla controlada, se devolvía una respuesta de error sin revelar el mensaje interno.',
  H11: 'Faltaban registros específicos para seguir los intentos de acceso rechazados. Añadimos eventos y una alerta por reiteración. Burp muestra el rechazo y la bitácora permite relacionar la alerta con los tres intentos que la activaron.'
};
function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function link(label, url) {
  const a = element('a', label);
  a.href = url;
  return a;
}
function figure(capture) {
  const frame = document.createElement('figure');
  const img = document.createElement('img');
  Object.assign(img, {src:capture.url, alt:capture.alt, width:capture.width, height:capture.height, loading:'lazy'});
  frame.append(img);
  const caption = element('figcaption', capture.caption + ' ');
  caption.append(link('Ampliar imagen', capture.url));
  frame.append(caption);
  return frame;
}
function show(findings) {
  const f = findings.find(item => '#' + item.id === location.hash) || findings.find(item => item.id === 'H04');
  const review = f.review;
  byId('finding').value = f.id;
  byId('full').href = '/hallazgos.html?hallazgo=' + f.id;
  byId('code').textContent = f.id + ' · ' + f.categories.map(code => 'OWASP ' + code + ':2025').join(' / ') + ' · Severidad ' + f.severity.toLowerCase();
  byId('finding-title').textContent = f.title;
  byId('explain').textContent = explanations[f.id] || f.mitigation;
  byId('before').textContent = f.cause;
  byId('origin').textContent = review.before.source;
  byId('fix').textContent = f.mitigation;
  byId('risk').textContent = review.severityReason;
  byId('assessment').textContent = review.assessment;
  byId('scope').textContent = review.outcome || '';
  byId('measured').replaceChildren(...review.after.items.map(item => {
    const row = document.createElement('div');
    row.append(element('dt', item.label), element('dd', item.value));
    return row;
  }));
  byId('figures').replaceChildren(...[review.capture, ...(review.additionalCaptures || [])].filter(Boolean).map(figure));
  byId('cases').replaceChildren(...f.cases.map(item => {
    const a = link('Caso ' + item.id, '/evaluacion.html?case=' + encodeURIComponent(item.id));
    a.className = 'linked-case';
    return a;
  }));
}
async function load(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error();
  return response.json();
}
async function start() {
  try {
    const [register, matrix] = await Promise.all([load('/owasp-hallazgos.json'), load('/owasp-auditoria.json')]);
    const findings = register.findings;
    const cases = matrix.categories.flatMap(group => group.cases);
    byId('finding').replaceChildren(...findings.map(f => new Option(f.id + ' · ' + f.title, f.id)));
    byId('finding').addEventListener('change', event => { location.hash = event.target.value; });
    window.addEventListener('hashchange', () => show(findings));
    show(findings);
    const counts = Object.entries(matrix.summary).map(([key, count]) => key + ' (' + count + ')').join(' · ');
    byId('counts').textContent = findings.length + ' hallazgos históricos con mitigación documentada. La matriz recoge ' + cases.length + ' casos de evaluación en ' + matrix.categories.length + ' categorías. Resultado de las comprobaciones locales posteriores: ' + counts + '.';
    byId('pending').replaceChildren(...cases.filter(item => item.status === 'Parcial').map(item => {
      const li = element('li', item.result + ' ');
      li.append(link(item.id, '/evaluacion.html?case=' + item.id));
      return li;
    }));
    byId('presentation').hidden = false;
    byId('status').hidden = true;
  } catch {
    byId('status').textContent = 'No se pudieron cargar los registros. Actualiza la página para volver a intentarlo.';
  }
}
start();
