import { api, $, msg, esc, ETAPAS, fecha } from './comun.js';
async function buscar(c) {
  msg($('#m'), ''); $('#r').innerHTML = '';
  try { const d = await api('/api/track/' + encodeURIComponent(c.trim()));
    history.replaceState(null, '', '?codigo=' + encodeURIComponent(d.codigo));
    $('#r').innerHTML = `<h3>${esc(d.codigo)} — ${esc(ETAPAS[d.etapa - 1])}</h3>
     <div class="etapas">${ETAPAS.map((_, i) => `<i class="${i < d.etapa ? 'on' : ''}"></i>`).join('')}</div>
     <p class="mut">Ubicación: ${esc(d.ubicacion || '—')} · Sucursal: ${esc(d.sucursal || '—')} · Actualizado: ${esc(fecha(d.actualizado))}</p>
     <table><tr><th>Fecha</th><th>Etapa</th><th>Ubicación</th></tr>${d.eventos.slice().reverse().map(e =>
       `<tr><td>${esc(fecha(e.fecha))}</td><td>${esc(ETAPAS[e.etapa - 1])}</td><td>${esc(e.ubicacion || '')}</td></tr>`).join('')}</table>`;
  } catch (e) { msg($('#m'), e.status === 429 ? 'Límite de consultas alcanzado, espera un momento.' : e.message, true); }
}
$('#f').onsubmit = e => { e.preventDefault(); buscar(e.target.codigo.value); };
const c = new URLSearchParams(location.search).get('codigo'); if (c) { $('#f').codigo.value = c; buscar(c); }
