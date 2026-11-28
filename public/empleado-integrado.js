import './auth-guard.js';
(function(){
  'use strict';

  const ETAPAS = ['Recibido en origen', 'En tránsito', 'En aduana', 'En sucursal', 'En reparto', 'Entregado'];
  const ESTADOS = [['abierta', 'Abierta'], ['en_proceso', 'En proceso'], ['resuelta', 'Resuelta']];
  const NOMBRES_PERMISO = { paquetes: 'Envíos', incidencias: 'Incidencias', calculadora: 'Calculadora', clientes: 'Clientes' };

  const $ = (id) => document.getElementById(id);
  const h = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const auth = window.ShipzillaAuth;
  const db = window.panelAPI;

  const datos = { yo: null, paquetes: [], incidencias: [] };

  function mostrar(vista) {
    document.querySelectorAll('#pestanas button').forEach(b => b.classList.toggle('on', b.dataset.vista === vista));
    ['paquetes', 'incidencias', 'calculadora'].forEach(v => $('v-' + v).classList.toggle('on', v === vista));
  }

  /* ---------- Paquetes ---------- */
  async function cargarPaquetes() {
    const { data, error } = await db.paquetes();
    if (error) { console.error(error); return; }
    datos.paquetes = data || [];
    $('nPaq').textContent = datos.paquetes.filter(p => (p.etapa_actual || 1) < ETAPAS.length).length;
    dibujarPaquetes();
  }

  function dibujarPaquetes() {
    const q = $('buscar').value.trim().toLowerCase();
    const f = parseInt($('filtroEtapa').value, 10);
    const lista = datos.paquetes.filter(p => {
      const et = p.etapa_actual || 1;
      if (f === -1 && et >= ETAPAS.length) return false;
      if (f > 0 && et !== f) return false;
      if (!q) return true;
      return [p.casilleros?.profiles?.nombre_completo, p.casilleros?.codigo, p.tracking_code, p.tienda]
        .some(v => (v || '').toLowerCase().includes(q));
    });
    $('tarjetas').innerHTML = lista.length ? lista.map(tarjeta).join('')
      : '<p class="vacio" style="grid-column:1/-1;">No hay paquetes que coincidan.</p>';
  }

  function tarjeta(p) {
    const et = p.etapa_actual || 1;
    const pasos = ETAPAS.map((_, i) => `<i class="${i + 1 < et ? 'ok' : (i + 1 === et ? 'now' : '')}" title="${h(ETAPAS[i])}"></i>`).join('');
    const accion = et < ETAPAS.length
      ? `<button class="btn btn-primary mini" data-act="avanzar" type="button">Pasar a «${h(ETAPAS[et])}»</button>`
      : '<div class="fin-tag"><i class="fa-solid fa-circle-check"></i> Entregado</div>';
    const opciones = ETAPAS.map((e, i) => `<option value="${i + 1}"${et === i + 1 ? ' selected' : ''}>${i + 1}. ${h(e)}</option>`).join('');
    return `<article class="tarj" data-id="${h(p.id)}">
      <div class="trk">${h(p.tracking_code)}</div>
      <div class="quien"><i class="fa-regular fa-user"></i> ${h(p.casilleros?.profiles?.nombre_completo || 'Sin cliente')} · <span style="font-family:var(--font-mono)">${h(p.casilleros?.codigo || '—')}</span></div>
      <div class="desc">${h(p.descripcion || 'Sin descripción')}${p.tienda ? ' · ' + h(p.tienda) : ''}${p.peso_lb ? ' · ' + h(p.peso_lb) + ' lb' : ''}</div>
      <div class="pasos">${pasos}</div>
      <div class="estado">${h(ETAPAS[et - 1])}${p.ubicacion_actual ? ' — ' + h(p.ubicacion_actual) : ''}</div>
      ${accion}
      <details>
        <summary>Editar detalles</summary>
        <div class="field"><label>Etapa</label><select data-campo="etapa">${opciones}</select></div>
        <div class="field"><label>Ubicación actual</label><input type="text" data-campo="ubicacion" value="${h(p.ubicacion_actual || '')}" placeholder="Ej. Bodega Chorrera"></div>
        <div class="field"><label>Fecha estimada</label><input type="date" data-campo="fecha" value="${h(p.fecha_estimada || '')}"></div>
        <button class="btn btn-secondary mini" data-act="guardar" type="button">Guardar cambios</button>
      </details>
    </article>`;
  }

  async function actualizarPaquete(id, cambios) {
    const previo = datos.paquetes.find(p => p.id === id);
    const { error } = await db.actualizarPaquete(id, { etapa: cambios.etapa, ubicacion: cambios.ubicacion, fecha_estimada: cambios.fecha });
    if (error) { alert('No se pudo guardar: ' + error.message); return; }
    // El trigger de PostgreSQL crea el evento una sola vez.
    await cargarPaquetes();
  }

  function avanzar(id) {
    const p = datos.paquetes.find(x => x.id === id);
    if (!p) return;
    const sig = Math.min((p.etapa_actual || 1) + 1, ETAPAS.length);
    return actualizarPaquete(id, { etapa: sig, ubicacion: p.ubicacion_actual || '', fecha: p.fecha_estimada || null });
  }

  function guardarEdicion(tarj) {
    const campo = (c) => tarj.querySelector(`[data-campo="${c}"]`).value;
    return actualizarPaquete(tarj.dataset.id, {
      etapa: parseInt(campo('etapa'), 10),
      ubicacion: campo('ubicacion').trim(),
      fecha: campo('fecha') || null
    });
  }

  async function registrarPaquete() {
    const err = $('rErr'), ok = $('rOk');
    err.textContent = ''; ok.textContent = '';
    const codigo = $('rCas').value.trim();
    const tracking = $('rTrk').value.trim();
    if (!codigo || !tracking) { err.textContent = 'El casillero y el tracking son obligatorios.'; return; }

    const { error } = await db.crearPaquete({
      casillero: codigo,
      tracking_code: tracking,
      descripcion: $('rDes').value.trim(),
      tienda: $('rTie').value.trim(),
      peso_lb: parseFloat($('rPes').value) || null,
      fecha_estimada: $('rFec').value || null,
      etapa_actual: 1
    });
    if (error) { err.textContent = error.message; return; }

    ok.textContent = '✅ Paquete registrado.';
    ['rCas', 'rTrk', 'rDes', 'rTie', 'rPes', 'rFec'].forEach(id => $(id).value = '');
    cargarPaquetes();
  }

  /* ---------- Incidencias ---------- */
  async function cargarIncidencias() {
    const { data, error } = await db.incidencias();
    if (error) { console.error(error); return; }
    datos.incidencias = data || [];
    $('nInc').textContent = datos.incidencias.filter(i => i.estado === 'abierta').length;
    dibujarIncidencias();
  }

  function dibujarIncidencias() {
    const f = $('filtroInc').value;
    const lista = datos.incidencias.filter(i => !f || i.estado === f);
    $('listaInc').innerHTML = lista.length ? lista.map(i => `
      <div class="inc ${h(i.estado)}" data-id="${h(i.id)}">
        <h4>${h(i.asunto)}</h4>
        <small>${h(i.profiles?.nombre_completo || 'Cliente')} · ${new Date(i.created_at).toLocaleDateString('es-PA')}</small>
        <p>${h(i.mensaje)}</p>
        <div class="est-btns">${ESTADOS.map(([v, t]) =>
          `<button type="button" data-act="estado" data-valor="${v}" class="${i.estado === v ? 'on' : ''}">${t}</button>`).join('')}</div>
      </div>`).join('') : '<p class="vacio">No hay incidencias en este filtro.</p>';
  }

  async function cambiarEstado(id, estado) {
    const { error } = await db.actualizarIncidencia(id, estado);
    if (error) { alert('No se pudo actualizar: ' + error.message); return; }
    await cargarIncidencias();
  }

  /* ---------- Eventos ---------- */
  document.addEventListener('click', (e) => {
    const pest = e.target.closest('#pestanas button');
    if (pest) { mostrar(pest.dataset.vista); return; }
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const tarj = btn.closest('.tarj');
    const inc = btn.closest('.inc');
    if (btn.dataset.act === 'avanzar') avanzar(tarj.dataset.id);
    if (btn.dataset.act === 'guardar') guardarEdicion(tarj);
    if (btn.dataset.act === 'estado')  cambiarEstado(inc.dataset.id, btn.dataset.valor);
  });
  $('btnRegistrar').addEventListener('click', registrarPaquete);
  $('btnSalir').addEventListener('click', () => auth.logout());
  $('buscar').addEventListener('input', dibujarPaquetes);
  $('filtroEtapa').addEventListener('change', dibujarPaquetes);
  $('filtroInc').addEventListener('change', dibujarIncidencias);
  $('filtroEtapa').insertAdjacentHTML('beforeend', ETAPAS.map((e, i) => `<option value="${i + 1}">${i + 1}. ${h(e)}</option>`).join(''));

  /* ---------- Arranque ---------- */
  async function iniciar() {
    const sesion = await auth.requireStaff();
    if (!sesion) return;
    if (sesion.profile.es_admin) { window.location.href = 'admin.html'; return; }
    datos.yo = sesion.profile;

    $('saludo').textContent = 'Hola, ' + ((datos.yo.nombre_completo || '').split(' ')[0] || 'equipo');
    $('chipsPermisos').innerHTML = (datos.yo.permisos || [])
      .map(p => `<span class="chip">${h(NOMBRES_PERMISO[p] || p)}</span>`).join('');

    // Cada pestaña aparece solo si el trabajador tiene ese permiso (incluida la calculadora).
    const visibles = [];
    document.querySelectorAll('#pestanas button').forEach(b => {
      const permitido = auth.tienePermiso(datos.yo, b.dataset.modulo);
      b.style.display = permitido ? '' : 'none';
      if (permitido) visibles.push(b.dataset.vista);
    });
    if (!visibles.length) { $('sinPermisos').classList.add('on'); return; }
    mostrar(visibles[0]);

    const tareas = [];
    if (visibles.includes('paquetes'))    tareas.push(cargarPaquetes());
    if (visibles.includes('incidencias')) tareas.push(cargarIncidencias());
    if (visibles.includes('calculadora')) tareas.push(renderCalculadora('calcCont', { staff: true, userId: sesion.user.id }));
    await Promise.all(tareas);
  }
  iniciar().catch(e => { console.error(e); const aviso = document.createElement('p'); aviso.className = 'auth-error'; aviso.textContent = e.message; document.querySelector('main').prepend(aviso); });
})();
