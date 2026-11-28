import { api, $, ETAPAS } from './comun.js';

function aviso(id, texto, tipo = '') {
  const el = $(id);
  el.textContent = texto;
  el.className = 'cliente-msg' + (tipo ? ' ' + tipo : '');
  el.hidden = !texto;
}
function falloSesion(error) {
  if (error.status !== 401 && error.status !== 403) return false;
  $('#contenido').hidden = true;
  $('#salir').hidden = true;
  const bloque = document.getElementById('acceso-bloque');
  if (bloque) bloque.hidden = false;
  const ingresar = document.getElementById('ingresar');
  if (ingresar) {
    ingresar.href = error.code === 'mfa_requerido' ? 'auth.html?mfa=1' : error.code === 'mfa_configurar' ? 'auth.html?mfa=configurar' : 'index.html#login';
    ingresar.hidden = false;
  }
  aviso('#acceso-msg', 'Inicia sesión para continuar.', 'err');
  return true;
}
function texto(tag, contenido, clase = '') {
  const el = document.createElement(tag);
  el.textContent = contenido;
  if (clase) el.className = clase;
  return el;
}

/** Returns a CSS class suffix for the status pill based on etapa index */
function estadoPillClass(etapaIdx) {
  if (etapaIdx >= 5) return 'entregado';   // last stages = delivered
  if (etapaIdx === 0) return 'incidencia'; // unknown
  return '';
}

async function paquetes() {
  const boton = $('#actualizar');
  boton.disabled = true;
  $('#paquetes').replaceChildren();
  aviso('#paquetes-msg', 'Consultando paquetes…');
  try {
    const lista = await api('/api/mis/paquetes');
    if (!Array.isArray(lista)) throw new Error('No se pudieron leer tus paquetes.');

    aviso('#paquetes-msg', lista.length ? '' : 'No tienes paquetes registrados todavía.');

    // ── Stats counters ───────────────────────────────────────
    let enCamino = 0, entregados = 0;

    for (const p of lista) {
      const etapaIdx = Number(p.etapa) - 1;
      const etapaLabel = ETAPAS[etapaIdx] || 'Etapa no disponible';
      const isEntregado = etapaIdx >= 5;
      if (isEntregado) entregados++;
      else if (etapaIdx >= 0) enCamino++;

      const card = document.createElement('article');
      card.className = 'paq-card';

      // Header: tracking code + status pill
      const head = document.createElement('div');
      head.className = 'paq-card-head';
      const strong = document.createElement('strong');
      strong.textContent = p.codigo;
      const pill = document.createElement('span');
      pill.className = 'estado-pill ' + estadoPillClass(etapaIdx);
      pill.textContent = etapaLabel;
      head.append(strong, pill);
      card.append(head);

      // Progress bar (etapa 1–6 assumed max)
      const totalEtapas = ETAPAS.length || 6;
      const pct = Math.min(100, Math.round(((etapaIdx + 1) / totalEtapas) * 100));
      const bar = document.createElement('div');
      bar.className = 'bar' + (isEntregado ? ' fin' : '');
      bar.innerHTML = `<i style="width:${pct}%"></i>`;
      card.append(bar);

      // Description & location
      if (p.descripcion) {
        const desc = texto('p', '');
        desc.innerHTML = '<strong>Producto:</strong> ' + p.descripcion;
        card.append(desc);
      }
      const ubi = texto('p', '');
      ubi.innerHTML = '<strong>Ubicación:</strong> ' + (p.ubicacion || 'No disponible');
      card.append(ubi);

      // Timestamp
      const fecha = new Date(p.updated_at);
      if (p.updated_at && !Number.isNaN(fecha.getTime())) {
        const t = texto('time', 'Actualizado: ' + fecha.toLocaleString('es-PA'));
        t.dateTime = fecha.toISOString();
        card.append(t);
      }

      // Track link
      const enlace = document.createElement('a');
      enlace.href = 'trackzilla.html?codigo=' + encodeURIComponent(p.codigo);
      enlace.innerHTML = 'Ver rastreo <i class="fa-solid fa-arrow-right" style="font-size:11px;"></i>';
      card.append(enlace);

      $('#paquetes').append(card);
    }

    // Update stat counters via helper defined in panel.html
    if (typeof window.setStats === 'function') {
      window.setStats(lista.length, enCamino, entregados);
    }
  } catch (e) {
    if (!falloSesion(e)) aviso('#paquetes-msg', e.message || 'No pudimos conectar con el servicio.', 'err');
  } finally { boton.disabled = false; }
}

$('#actualizar').addEventListener('click', paquetes);

$('#incidencia').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const body = { asunto: form.elements.asunto.value.trim(), mensaje: form.elements.mensaje.value.trim() };
  if (!body.asunto || !body.mensaje) return aviso('#incidencia-msg', 'Completa el asunto y el mensaje.', 'err');
  const boton = form.querySelector('button[type="submit"]');
  boton.disabled = true;
  aviso('#incidencia-msg', 'Enviando…');
  try {
    await api('/api/mis/incidencias', { method: 'POST', body });
    form.reset();
    aviso('#incidencia-msg', '¡Reporte enviado! Te responderemos pronto.', 'ok');
  } catch (e) {
    if (!falloSesion(e)) aviso('#incidencia-msg', e.message || 'No pudimos enviar la incidencia.', 'err');
  } finally { boton.disabled = false; }
});

$('#salir').addEventListener('click', async () => {
  const boton = $('#salir');
  boton.disabled = true;
  try { await api('/api/auth/logout', { method: 'POST' }); location.href = 'index.html'; }
  catch (e) { aviso('#acceso-msg', e.message || 'No pudimos cerrar la sesión.', 'err'); }
  finally { boton.disabled = false; }
});

// ── Boot: verify session ─────────────────────────────────────
try {
  const u = await api('/api/auth/yo');
  if (u.es_admin || u.es_trabajador) {
    location.replace(u.es_admin ? 'admin.html' : 'empleado.html');
  } else {
    // Show greeting in header & populate profile panel
    if (typeof window.setPerfilUsuario === 'function') window.setPerfilUsuario(u);

    // Fallback for pages without setPerfilUsuario
    const navSaludo = document.getElementById('navSaludo');
    if (navSaludo && !navSaludo.textContent) {
      navSaludo.textContent = u.nombre_completo || u.email;
    }

    // Legacy identidad/casillero elements (kept for safety)
    const identidad = document.getElementById('identidad');
    if (identidad) identidad.textContent = u.nombre_completo || u.email;
    const casilleroEl = document.getElementById('casillero');
    if (casilleroEl) { casilleroEl.textContent = 'Casillero: ' + (u.casillero || 'No asignado'); casilleroEl.hidden = false; }

    $('#contenido').hidden = false;
    $('#salir').hidden = false;
    await paquetes();
  }
} catch (e) {
  const identidad = document.getElementById('identidad');
  if (identidad) identidad.textContent = '';
  if (!falloSesion(e)) aviso('#acceso-msg', e.message || 'No pudimos conectar con el servicio.', 'err');
}