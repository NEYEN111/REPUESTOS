const esc = v => String(v ?? '').replace(/[&<>"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const kv = items => items.map(x => `<div><dt>${esc(x.label)}</dt><dd>${esc(x.value)}</dd></div>`).join('');
async function main(){
  const id = new URLSearchParams(location.search).get('hallazgo') || '';
  const [a,b] = await Promise.all([fetch('/owasp-hallazgos.json',{cache:'no-store'}),fetch('/evidencia-fuentes.json',{cache:'no-store'})]);
  if(!a.ok||!b.ok) throw Error('Registro no disponible');
  const [findings, sources] = await Promise.all([a.json(),b.json()]);
  const item = findings.findings.find(x=>x.id===id), proof=sources.findings[id];
  if(!item||!proof) throw Error('Hallazgo no registrado');
  const blocks = proof.controls.map(x=>`<article><h3>${esc(x.name)}</h3><code>${esc(JSON.stringify(x.record))}</code></article>`).join('');
  document.getElementById('content').innerHTML = `<p class="eyebrow">EVIDENCIA DOCUMENTAL · ${esc(id)}</p><h1>${esc(item.title)}</h1><p class="note">Captura de la ficha local de evidencia. Los controles proceden del registro original indicado; esta imagen no es una captura de tráfico HTTP en vivo.</p><span class="badge">${esc(proof.kind)}</span><section class="grid"><article class="card"><h2>Antes de la corrección</h2><small>${esc(item.review.before.source)}</small><dl>${kv(item.review.before.items)}</dl></article><article class="card"><h2>Después de la corrección</h2><small>${esc(item.review.after.source)}</small><dl>${kv(item.review.after.items)}</dl></article><article class="card full"><h2>Registro contrastable</h2><div class="raw">${blocks}</div><p class="meta">Fuente: ${esc(proof.source)} · Fecha del registro: ${esc(proof.recordedAt)} · SHA-256 del archivo fuente: ${esc(proof.sha256)}. Se muestran únicamente campos sin credenciales ni datos personales.</p></article></section>`;
}
main().catch(e=>{document.getElementById('content').textContent=e.message});
