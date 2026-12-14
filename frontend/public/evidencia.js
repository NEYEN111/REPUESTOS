const esc = v => String(v ?? '').replace(/[&<>"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const kv = items => items.map(x => `<div><dt>${esc(x.label)}</dt><dd>${esc(x.value)}</dd></div>`).join('');
async function main(){
  const id = new URLSearchParams(location.search).get('hallazgo') || '';
  const [a,b] = await Promise.all([fetch('/owasp-hallazgos.json',{cache:'no-store'}),fetch('/evidencia-fuentes.json',{cache:'no-store'})]);
  if(!a.ok||!b.ok) throw Error('Registro no disponible');
  const [findings, sources] = await Promise.all([a.json(),b.json()]);
  const item = findings.findings.find(x=>x.id===id), proof=sources.findings[id];
  if(!item||!proof) throw Error('Hallazgo no registrado');
  document.querySelector('header a').href = '/hallazgos.html?hallazgo='+id+'&vista=evidencia';
  document.querySelector('header a').textContent = '← Evidencia '+id;
  const format = value => esc(typeof value==='string' ? value : JSON.stringify(value,null,2));
  const blocks = proof.controls.map(({name,record})=>{
    const comparison = record && Object.hasOwn(record,'observado') && Object.hasOwn(record,'esperado');
    return `<article><h3>${esc(name)}</h3>${comparison ?
      `<dl><dt>Esperado</dt><dd><code>${format(record.esperado)}</code></dd><dt>Observado</dt><dd><code>${format(record.observado)}</code></dd></dl><b>${record.cumple===true?'Coincide':record.cumple===false?'Difiere':'Sin dictamen'}</b>` :
      `<code>${format(record)}</code>`}</article>`;
  }).join('');
  const supplemental = proof.sources ? `<article class="card full"><h2>Archivos de contraste · 24 de noviembre de 2026</h2>
    <p>La huella del registro del 7 de diciembre se conserva como referencia. El archivo original de esa sesión no estuvo disponible para repetir el cotejo. Los siguientes extractos proceden de la revisión anterior y documentan únicamente los valores indicados.</p>
    <div class="raw">${proof.sources.map(x=>`<article><h3>${esc(x.label)}</h3><dl>${kv(Object.entries(x.summary).map(([label,value])=>({label,value})))}</dl>
    <small>${esc(x.source)} · SHA-256 ${esc(x.sha256)}</small></article>`).join('')}</div></article>` : '';
  document.getElementById('content').innerHTML = `<p class="eyebrow">EVIDENCIA DOCUMENTAL · ${esc(id)}</p><h1>${esc(item.title)}</h1><p class="note">Extractos del archivo local identificado al pie. Los resultados corresponden a la fecha del registro.</p><span class="badge">${esc(proof.kind)}</span><section class="grid"><article class="card"><h2>Antes de la corrección</h2><small>${esc(item.review.before.source)}</small><dl>${kv(item.review.before.items)}</dl></article><article class="card"><h2>Después de la corrección</h2><small>${esc(item.review.after.source)}</small><dl>${kv(item.review.after.items)}</dl></article><article class="card full"><h2>Registro contrastable</h2><div class="raw">${blocks}</div><p class="meta">Fuente: ${esc(proof.source)} · Fecha del registro: ${esc(proof.recordedAt)} · SHA-256 del archivo fuente: ${esc(proof.sha256)}. Se muestran únicamente campos sin credenciales ni datos personales.</p></article>${supplemental}</section>`;
}
main().catch(e=>{document.getElementById('content').textContent=e.message});
