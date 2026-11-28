
const ETAPAS = ['Recibido en origen', 'En tránsito', 'En aduana', 'En sucursal', 'En reparto', 'Entregado'];

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtFechaHora = d => d ? new Date(d).toLocaleString('es-PA', { dateStyle: 'medium', timeStyle: 'short' }) : '';
const fmtDia = d => d ? new Date(d + 'T00:00:00').toLocaleDateString('es-PA', { dateStyle: 'long' }) : 'Por confirmar';

const form = document.getElementById('tzForm');
const inputCodigo = document.getElementById('tzCodigo');
const btn = document.getElementById('tzBtn');
const errorEl = document.getElementById('tzError');
const resEl = document.getElementById('tzResultado');

async function rastrear(codigo){
  errorEl.textContent = '';
  resEl.innerHTML = '';
  codigo = codigo.trim().toUpperCase();
  if(!codigo) return;

  btn.disabled = true; btn.textContent = 'Buscando...';
  let data = null, error = null;
  try { data = await api.get('/api/track/' + encodeURIComponent(codigo)); }
  catch (e) { if (e.status !== 404) error = e; }
  btn.disabled = false; btn.textContent = 'Rastrear';

  if(error){
    errorEl.textContent = error.status === 429 ? error.message : (error.status === 0 ? error.message : 'No pudimos consultar el paquete. Intenta de nuevo en unos minutos.');
    console.error(error); return;
  }
  if(!data){ errorEl.textContent = 'No encontramos un paquete con el código ' + codigo + '. Revisa que esté bien escrito.'; return; }

  history.replaceState(null, '', '?codigo=' + encodeURIComponent(codigo));
  pintar(data);
}

function pintar(p){
  const etapa = p.etapa || 1;
  const eventos = p.eventos || [];
  const entregado = etapa >= ETAPAS.length;

  const pasos = ETAPAS.map((nombre, i) => {
    const n = i + 1;
    const ev = [...eventos].reverse().find(e => e.etapa === n);
    const estado = n < etapa ? 'done' : n === etapa ? 'now' : 'pending';
    const detalle = ev
      ? `<span class="tz-meta">${esc(fmtFechaHora(ev.fecha))}${ev.ubicacion ? ' · ' + esc(ev.ubicacion) : ''}</span>`
      : '';
    return `<li class="tz-step ${estado}">
      <span class="tz-dot">${n < etapa ? '<i class="fa-solid fa-check"></i>' : ''}</span>
      <div><b>${esc(nombre)}</b>${detalle}</div>
    </li>`;
  }).join('');

  resEl.innerHTML = `
    <div class="dash-card">
      <div class="tz-now">
        <i class="fa-solid ${entregado ? 'fa-circle-check' : 'fa-location-dot'}"></i>
        <div>
          <h3>${esc(ETAPAS[etapa - 1])}</h3>
          <div class="tz-meta">Ubicación actual: <b>${esc(p.ubicacion) || 'Sin actualizar'}</b></div>
          <div class="tz-meta">${entregado ? 'Paquete entregado' : 'Entrega estimada: <b>' + esc(fmtDia(p.fecha_estimada)) + '</b>'}</div>
          ${p.sucursal ? `<div class="tz-meta">Sucursal de retiro: <b>${esc(p.sucursal)}</b></div>` : ''}
          <div class="tz-meta">Código: <span style="font-family:var(--font-mono)">${esc(p.codigo)}</span>${p.actualizado ? ' · Actualizado ' + esc(fmtFechaHora(p.actualizado)) : ''}</div>
        </div>
      </div>
      <ol class="tz-steps">${pasos}</ol>
    </div>`;
}

form.addEventListener('submit', e => { e.preventDefault(); rastrear(inputCodigo.value); });

const codigoURL = new URLSearchParams(location.search).get('codigo');
if(codigoURL){ inputCodigo.value = codigoURL; rastrear(codigoURL); }
