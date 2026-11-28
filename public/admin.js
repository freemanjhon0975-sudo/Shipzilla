import { api, $, msg, esc, ETAPAS, fecha } from './comun.js';
import { guard } from './auth-guard.js';
const m = $('#m'), ok = t => msg(m, t), mal = e => msg(m, e.message, true);
const tabla = (cols, filas) => `<table><tr>${cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr>${filas.join('')}</table>`;
const u = await guard({ staff: true });
$('#yo').textContent = u.nombre_completo + (u.es_admin ? ' (admin)' : '');
$('#salir').onclick = async () => { await api('/api/auth/logout', { method: 'POST' }); location.href = '/index.html'; };
// Cierre por inactividad en el navegador (el servidor también expira la cookie)
let t; const reiniciar = () => { clearTimeout(t); t = setTimeout(() => $('#salir').click(), 30 * 60000); };
['click', 'keydown', 'mousemove'].forEach(ev => addEventListener(ev, reiniciar)); reiniciar();

const puede = p => u.es_admin || u.permisos.includes(p);
const cargas = {
  async paquetes() { const d = await api('/api/admin/paquetes');
    $('#tp').innerHTML = tabla(['Código', 'Cliente', 'Casillero', 'Etapa', 'Ubicación', ''], d.map(p => `<tr data-id="${esc(p.id)}">
      <td>${esc(p.codigo)}</td><td>${esc(p.nombre_completo || '—')}</td><td>${esc(p.casillero)}</td>
      <td><select>${ETAPAS.map((e, i) => `<option value="${i + 1}" ${i + 1 === p.etapa ? 'selected' : ''}>${esc(e)}</option>`).join('')}</select></td>
      <td><input value="${esc(p.ubicacion)}"></td><td><button>Guardar</button></td></tr>`)); },
  async incidencias() { const d = await api('/api/admin/incidencias');
    $('#ti').innerHTML = tabla(['Fecha', 'Cliente', 'Asunto', 'Mensaje', 'Estado'], d.map(i => `<tr data-id="${esc(i.id)}"><td>${esc(fecha(i.created_at))}</td>
      <td>${esc(i.nombre_completo)}<br><span class="mut">${esc(i.email)}</span></td><td>${esc(i.asunto)}</td><td>${esc(i.mensaje)}</td>
      <td><select><option ${i.estado === 'abierta' ? 'selected' : ''}>abierta</option><option ${i.estado === 'cerrada' ? 'selected' : ''}>cerrada</option></select></td></tr>`)); },
  async clientes() { const d = await api('/api/admin/clientes');
    const pintar = f => $('#tc').innerHTML = tabla(['Nombre', 'Cédula', 'Correo', 'Casillero', ''], d.filter(c =>
      [c.nombre_completo, c.cedula, c.email, c.casillero].some(v => String(v ?? '').toLowerCase().includes(f))).map(c => `<tr data-id="${esc(c.id)}">
      <td>${esc(c.nombre_completo)}</td><td>${esc(c.cedula)}</td><td>${esc(c.email)}</td><td>${esc(c.casillero)}</td>
      <td>${u.es_admin ? '<button class="sec">Eliminar</button>' : ''}</td></tr>`));
    $('#bc').oninput = e => pintar(e.target.value.toLowerCase()); pintar(''); },
  async trabajadores() { const d = await api('/api/admin/trabajadores');
    $('#tt').innerHTML = tabla(['Nombre', 'Correo', 'Permisos', 'MFA'], d.map(w => `<tr><td>${esc(w.nombre_completo)}</td><td>${esc(w.email)}</td>
      <td>${w.es_admin ? 'Admin' : esc(w.permisos.join(', '))}</td><td>${w.mfa_activo ? 'Sí' : 'No'}</td></tr>`)); },
  async auditoria() { const d = await api('/api/admin/auditoria');
    $('#ta').innerHTML = tabla(['Fecha', 'Acción', 'Detalle'], d.map(a => `<tr><td>${esc(fecha(a.created_at))}</td><td>${esc(a.accion)}</td><td>${esc(JSON.stringify(a.detalle))}</td></tr>`)); },
};
const visibles = Object.keys(cargas).filter(k => ['trabajadores', 'auditoria'].includes(k) ? u.es_admin : puede(k));
const abrir = k => { document.querySelectorAll('section').forEach(s => s.classList.toggle('hide', s.id !== k)); };
$('#tabs').innerHTML = visibles.map(k => `<button data-k="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('');
$('#tabs').onclick = e => e.target.dataset.k && abrir(e.target.dataset.k);
// Cada carga aislada: una falla no bloquea las demás
for (const k of visibles) cargas[k]().catch(e => msg(m, `${k}: ${e.message}`, true));
if (visibles[0]) abrir(visibles[0]);

$('#fp').onsubmit = async e => { e.preventDefault();
  try { await api('/api/admin/paquetes', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); e.target.reset(); ok('Paquete registrado'); cargas.paquetes(); } catch (x) { mal(x); } };
$('#tp').onclick = async e => { if (e.target.tagName !== 'BUTTON') return; const tr = e.target.closest('tr');
  try { await api('/api/admin/paquetes/' + tr.dataset.id, { method: 'PATCH', body: { etapa: +tr.querySelector('select').value, ubicacion: tr.querySelector('input').value } }); ok('Guardado'); } catch (x) { mal(x); } };
$('#ti').onchange = async e => { const tr = e.target.closest('tr');
  try { await api('/api/admin/incidencias/' + tr.dataset.id, { method: 'PATCH', body: { estado: e.target.value } }); ok('Estado actualizado'); } catch (x) { mal(x); } };
$('#tc').onclick = async e => { if (e.target.tagName !== 'BUTTON' || !confirm('¿Eliminar este cliente y su acceso?')) return;
  try { await api('/api/admin/clientes/' + e.target.closest('tr').dataset.id, { method: 'DELETE' }); ok('Cliente eliminado'); cargas.clientes(); } catch (x) { mal(x); } };
$('#ft').onsubmit = async e => { e.preventDefault(); const f = new FormData(e.target);
  try { await api('/api/admin/trabajadores', { method: 'POST', body: { email: f.get('email'), permisos: f.getAll('p') } }); e.target.reset(); ok('Acceso otorgado'); cargas.trabajadores(); } catch (x) { mal(x); } };
