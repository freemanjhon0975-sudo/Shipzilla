import './auth-guard.js';
(function(){
  'use strict';

  const ETAPAS = ['Recibido en origen', 'En tránsito', 'En aduana', 'En sucursal', 'En reparto', 'Entregado'];
  const MODULOS = ['clientes', 'paquetes', 'incidencias', 'calculadora'];
  const SECCIONES = {
    paquetes:     { titulo: 'Paquetes',     sub: 'Registro y seguimiento de envíos',    modulo: 'paquetes' },
    incidencias:  { titulo: 'Incidencias',  sub: 'Reportes enviados por los clientes',  modulo: 'incidencias' },
    clientes:     { titulo: 'Clientes',     sub: 'Datos de las cuentas de clientes',    modulo: 'clientes' },
    calculadora:  { titulo: 'Calculadora',  sub: 'Cotizaciones, tarifas y facturas',    modulo: 'calculadora' },
    trabajadores: { titulo: 'Trabajadores', sub: 'Accesos y permisos del personal',     soloAdmin: true }
  };

  const $ = (id) => document.getElementById(id);
  const h = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const auth = window.ShipzillaAuth;
  const db = window.panelAPI;

  const datos = { yo: null, paquetes: [], incidencias: [], clientes: [], trabajadores: [] };

  function puede(profile, sec) {
    return sec.soloAdmin ? !!profile.es_admin : auth.tienePermiso(profile, sec.modulo);
  }

  function mostrar(clave) {
    document.querySelectorAll('#menu button').forEach(b => b.classList.toggle('on', b.dataset.sec === clave));
    document.querySelectorAll('.panel').forEach(p => p.classList.toggle('on', p.id === 'sec-' + clave));
    $('tituloSec').textContent = SECCIONES[clave].titulo;
    $('subtituloSec').textContent = SECCIONES[clave].sub;
  }

  function pintarStats() {
    const poner = (id, valor) => { const el = $(id); el.classList.add('show'); el.querySelector('b').textContent = valor; };
    if (puede(datos.yo, SECCIONES.paquetes))
      poner('stPaq', datos.paquetes.filter(p => (p.etapa_actual || 1) < ETAPAS.length).length);
    if (puede(datos.yo, SECCIONES.incidencias))
      poner('stInc', datos.incidencias.filter(i => i.estado === 'abierta').length);
    if (puede(datos.yo, SECCIONES.clientes))
      poner('stCli', datos.clientes.length);
    if (datos.yo.es_admin)
      poner('stTra', datos.trabajadores.length);
  }

  /* ---------- Paquetes ---------- */
  async function cargarPaquetes() {
    const { data, error } = await db.paquetes();
    if (error) { console.error(error); return; }
    datos.paquetes = data || [];
    dibujarPaquetes();
    pintarStats();
  }

  function dibujarPaquetes() {
    const q = $('qPaq').value.trim().toLowerCase();
    const etapa = parseInt($('fEtapa').value, 10);
    const lista = datos.paquetes.filter(p => {
      if (etapa && p.etapa_actual !== etapa) return false;
      if (!q) return true;
      return [p.casilleros?.profiles?.nombre_completo, p.casilleros?.codigo, p.tracking_code, p.tienda]
        .some(v => (v || '').toLowerCase().includes(q));
    });
    $('bodyPaq').innerHTML = lista.length ? lista.map(filaPaquete).join('')
      : '<tr><td colspan="8" class="empty">No hay paquetes para mostrar.</td></tr>';
  }

  function filaPaquete(p) {
    const et = p.etapa_actual || 1;
    const pct = Math.round(et / ETAPAS.length * 100);
    const opciones = ETAPAS.map((e, i) =>
      `<option value="${i + 1}"${et === i + 1 ? ' selected' : ''}>${i + 1}. ${h(e)}</option>`).join('');
    return `<tr data-id="${h(p.id)}">
      <td>${h(p.casilleros?.profiles?.nombre_completo || '—')}</td>
      <td class="code">${h(p.casilleros?.codigo || '—')}</td>
      <td>${h(p.tracking_code)}</td>
      <td>${h(p.tienda || '—')}</td>
      <td style="min-width:200px;">
        <select class="cell-in" data-campo="etapa">${opciones}</select>
        <div class="bar${et >= ETAPAS.length ? ' fin' : ''}"><i style="width:${pct}%"></i></div>
      </td>
      <td><input type="text" class="cell-in" data-campo="ubicacion" value="${h(p.ubicacion_actual || '')}" placeholder="Ej. Bodega Chorrera"></td>
      <td><input type="date" class="cell-in" data-campo="fecha" value="${h(p.fecha_estimada || '')}"></td>
      <td><button class="btn btn-secondary btn-s" data-act="guardar-paquete" type="button">Guardar</button></td>
    </tr>`;
  }

  async function guardarPaquete(tr) {
    const id = tr.dataset.id;
    const etapa = parseInt(tr.querySelector('[data-campo="etapa"]').value, 10);
    const ubicacion = tr.querySelector('[data-campo="ubicacion"]').value.trim();
    const fecha = tr.querySelector('[data-campo="fecha"]').value || null;
    const previo = datos.paquetes.find(p => p.id === id);

    const { error } = await db.actualizarPaquete(id, { etapa, ubicacion, fecha_estimada: fecha });
    if (error) { alert('No se pudo guardar: ' + error.message); return; }

    // El trigger de PostgreSQL crea el evento una sola vez.
    await cargarPaquetes();
  }

  async function crearPaquete() {
    const err = $('npErr'), ok = $('npOk');
    err.textContent = ''; ok.textContent = '';
    const codigo = $('npCas').value.trim();
    const tracking = $('npTrk').value.trim();
    if (!codigo || !tracking) { err.textContent = 'El casillero y el tracking son obligatorios.'; return; }

    const { error } = await db.crearPaquete({
      casillero: codigo,
      tracking_code: tracking,
      descripcion: $('npDes').value.trim(),
      tienda: $('npTie').value.trim(),
      peso_lb: parseFloat($('npPes').value) || null,
      fecha_estimada: $('npFec').value || null,
      etapa_actual: 1
    });
    if (error) { err.textContent = error.message; return; }

    ok.textContent = '✅ Paquete registrado.';
    ['npCas', 'npTrk', 'npDes', 'npTie', 'npPes', 'npFec'].forEach(id => $(id).value = '');
    cargarPaquetes();
  }

  /* ---------- Incidencias ---------- */
  async function cargarIncidencias() {
    const { data, error } = await db.incidencias();
    if (error) { console.error(error); return; }
    datos.incidencias = data || [];
    dibujarIncidencias();
    pintarStats();
  }

  function dibujarIncidencias() {
    const filtro = $('fInc').value;
    const lista = datos.incidencias.filter(i => !filtro || i.estado === filtro);
    const estados = [['abierta', 'Abierta'], ['en_proceso', 'En proceso'], ['resuelta', 'Resuelta']];
    $('bodyInc').innerHTML = lista.length ? lista.map(i => `<tr data-id="${h(i.id)}">
      <td>${h(i.profiles?.nombre_completo || '—')}</td>
      <td>${h(i.asunto)}</td>
      <td style="max-width:320px;">${h(i.mensaje)}</td>
      <td><select class="cell-in" data-campo="estado">${estados.map(([v, t]) =>
        `<option value="${v}"${i.estado === v ? ' selected' : ''}>${t}</option>`).join('')}</select></td>
      <td><button class="btn btn-secondary btn-s" data-act="guardar-inc" type="button">Guardar</button></td>
    </tr>`).join('') : '<tr><td colspan="5" class="empty">No hay incidencias en este filtro.</td></tr>';
  }

  async function guardarIncidencia(tr) {
    const estado = tr.querySelector('[data-campo="estado"]').value;
    const { error } = await db.actualizarIncidencia(tr.dataset.id, estado);
    if (error) { alert('No se pudo actualizar: ' + error.message); return; }
    await cargarIncidencias();
  }

  /* ---------- Clientes ---------- */
  async function cargarClientes() {
    const { data, error } = await db.clientes();
    if (error) { console.error(error); return; }
    datos.clientes = (data || []).filter(p => !p.es_admin && !p.es_trabajador);
    dibujarClientes();
    pintarStats();
  }

  function dibujarClientes() {
    const q = $('qCli').value.trim().toLowerCase();
    const lista = datos.clientes.filter(c => {
      const cas = Array.isArray(c.casilleros) ? c.casilleros[0] : c.casilleros;
      return !q || [c.nombre_completo, c.cedula, cas?.codigo].some(v => (v || '').toLowerCase().includes(q));
    });
    $('bodyCli').innerHTML = lista.length ? lista.map(c => {
      const cas = Array.isArray(c.casilleros) ? c.casilleros[0] : c.casilleros;
      return `<tr data-id="${h(c.id)}" data-nombre="${h(c.nombre_completo || '')}">
        <td><input class="cell-in" data-campo="nombre_completo" value="${h(c.nombre_completo || '')}"></td>
        <td><input class="cell-in" data-campo="telefono" value="${h(c.telefono || '')}"></td>
        <td><input class="cell-in" data-campo="cedula" value="${h(c.cedula || '')}"></td>
        <td class="code">${h(cas?.codigo || '—')}</td>
        <td>${h(cas?.sucursal || '—')}</td>
        <td style="white-space:nowrap;">
          <button class="btn btn-secondary btn-s" data-act="guardar-cli" type="button">Guardar</button>
          <button class="btn btn-ghost btn-s btn-danger" data-act="borrar-cli" type="button">Eliminar</button>
        </td>
      </tr>`;
    }).join('') : '<tr><td colspan="6" class="empty">No se encontraron clientes.</td></tr>';
  }

  async function guardarCliente(tr) {
    const val = (c) => tr.querySelector(`[data-campo="${c}"]`).value.trim();
    const { error } = await db.actualizarCliente(tr.dataset.id, { nombre_completo: val('nombre_completo'), telefono: val('telefono'), cedula: val('cedula') });
    if (error) { alert('No se pudo guardar: ' + error.message); return; }
    await cargarClientes();
  }

  async function borrarCliente(tr) {
    const ok = confirm(`¿Eliminar a "${tr.dataset.nombre}"?\n\nSe eliminarán su cuenta e incidencias. Los paquetes se conservarán sin vinculación al usuario. No se puede deshacer.`);
    if (!ok) return;
    const { error } = await db.borrarCliente(tr.dataset.id);
    if (error) { alert('No se pudo eliminar: ' + error.message); return; }
    await cargarClientes();
  }

  /* ---------- Trabajadores ---------- */
  async function cargarTrabajadores() {
    const { data, error } = await db.trabajadores();
    if (error) { console.error(error); return; }
    datos.trabajadores = data || [];
    $('bodyTra').innerHTML = datos.trabajadores.length ? datos.trabajadores.map(t => {
      const permisos = t.permisos || [];
      return `<tr data-id="${h(t.id)}">
        <td>${h(t.nombre_completo || '—')}</td>
        <td>${h(t.email || '—')}</td>
        ${MODULOS.map(m => `<td style="text-align:center;"><input type="checkbox" data-modulo="${m}"${permisos.includes(m) ? ' checked' : ''}></td>`).join('')}
        <td><button class="btn btn-ghost btn-s btn-danger" data-act="quitar-tra" type="button">Quitar acceso</button></td>
      </tr>`;
    }).join('') : '<tr><td colspan="7" class="empty">Todavía no hay trabajadores.</td></tr>';
    pintarStats();
  }

  async function cambiarPermisos(tr) {
    const permisos = [...tr.querySelectorAll('[data-modulo]:checked')].map(c => c.dataset.modulo);
    const { error } = await db.acceso(datos.trabajadores.find(t => t.id === tr.dataset.id)?.email, permisos, true);
    if (error) alert('No se pudo actualizar: ' + error.message);
  }

  async function quitarTrabajador(tr) {
    if (!confirm('¿Quitar el acceso de trabajador? Volverá a ser un cliente normal.')) return;
    const { error } = await db.acceso(datos.trabajadores.find(t => t.id === tr.dataset.id)?.email, [], false);
    if (error) { alert('No se pudo actualizar: ' + error.message); return; }
    await Promise.all([cargarTrabajadores(), cargarClientes()]);
  }

  async function darAcceso() {
    const err = $('twErr'), ok = $('twOk');
    err.textContent = ''; ok.textContent = '';
    const correo = $('twMail').value.trim();
    const permisos = [...document.querySelectorAll('.twNuevo:checked')].map(c => c.value);
    if (!correo) { err.textContent = 'Escribe el correo de la cuenta.'; return; }
    if (!permisos.length) { err.textContent = 'Marca al menos un módulo.'; return; }

const { error } = await db.acceso(correo, permisos, true);
    if (error) { err.textContent = error.message; return; }

    ok.textContent = `✅ ${correo} ahora es trabajador (${permisos.join(', ')}).`;
    $('twMail').value = '';
    document.querySelectorAll('.twNuevo').forEach(c => c.checked = false);
    await Promise.all([cargarTrabajadores(), cargarClientes()]);
  }

  /* ---------- Eventos ---------- */
  document.addEventListener('click', (e) => {
    const menu = e.target.closest('#menu button');
    if (menu) { mostrar(menu.dataset.sec); return; }
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const tr = btn.closest('tr');
    switch (btn.dataset.act) {
      case 'guardar-paquete': guardarPaquete(tr); break;
      case 'guardar-inc':     guardarIncidencia(tr); break;
      case 'guardar-cli':     guardarCliente(tr); break;
      case 'borrar-cli':      borrarCliente(tr); break;
      case 'quitar-tra':      quitarTrabajador(tr); break;
    }
  });
  $('bodyTra').addEventListener('change', (e) => {
    if (e.target.matches('[data-modulo]')) cambiarPermisos(e.target.closest('tr'));
  });
  $('btnNuevoPaq').addEventListener('click', crearPaquete);
  $('btnAcceso').addEventListener('click', darAcceso);
  $('btnSalir').addEventListener('click', () => auth.logout());
  $('qPaq').addEventListener('input', dibujarPaquetes);
  $('fEtapa').addEventListener('change', dibujarPaquetes);
  $('fInc').addEventListener('change', dibujarIncidencias);
  $('qCli').addEventListener('input', dibujarClientes);
  $('fEtapa').insertAdjacentHTML('beforeend', ETAPAS.map((e, i) => `<option value="${i + 1}">${i + 1}. ${h(e)}</option>`).join(''));

  /* ---------- Arranque ---------- */
  async function iniciar() {
    const sesion = await auth.requireAdmin();
    if (!sesion) return;
    datos.yo = sesion.profile;
    $('navSaludo').textContent = 'Hola, ' + (datos.yo.nombre_completo || '');

    const visibles = Object.keys(SECCIONES).filter(k => puede(datos.yo, SECCIONES[k]));
    document.querySelectorAll('#menu button').forEach(b => { b.style.display = visibles.includes(b.dataset.sec) ? '' : 'none'; });
    if (!visibles.length) {
      document.querySelectorAll('.panel').forEach(p => p.classList.remove('on'));
      $('sinAcceso').style.display = 'block';
      return;
    }
    mostrar(visibles[0]);

    const tareas = [];
    if (visibles.includes('paquetes'))     tareas.push(cargarPaquetes());
    if (visibles.includes('incidencias'))  tareas.push(cargarIncidencias());
    if (visibles.includes('clientes'))     tareas.push(cargarClientes());
    if (visibles.includes('trabajadores')) tareas.push(cargarTrabajadores());
    if (visibles.includes('calculadora'))  tareas.push(renderCalculadora('calcCont', { staff: true, userId: sesion.user.id }));
    await Promise.all(tareas);
  }
  iniciar().catch(e => { console.error(e); const aviso = document.createElement('p'); aviso.className = 'auth-error'; aviso.textContent = e.message; document.querySelector('main').prepend(aviso); });
})();
