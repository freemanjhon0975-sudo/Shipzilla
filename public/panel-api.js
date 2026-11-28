// Traduce únicamente las operaciones de los paneles recibidos a la API común.
(function () {
  const api = window.api;
  const resultado = async (fn, map = x => x) => {
    try { return { data: map(await fn()), error: null }; }
    catch (e) { return { data: null, error: { message: e.message } }; }
  };
  const paquete = p => ({ ...p, id: String(p.id), tracking_code: p.codigo, etapa_actual: p.etapa,
    ubicacion_actual: p.ubicacion, casilleros: { codigo: p.casillero, profiles: { nombre_completo: p.nombre_completo } } });
  window.panelAPI = {
    paquetes: () => resultado(() => api.get('/api/admin/paquetes'), xs => xs.map(paquete)),
    incidencias: () => resultado(() => api.get('/api/admin/incidencias'), xs => xs.map(i => ({ ...i, id: String(i.id), estado: i.estado === 'cerrada' ? 'resuelta' : i.estado, profiles: { nombre_completo: i.nombre_completo } }))),
    clientes: () => resultado(() => api.get('/api/admin/clientes'), xs => xs.map(c => ({ ...c, casilleros: { codigo: c.casillero, sucursal: c.sucursal } }))),
    trabajadores: () => resultado(() => api.get('/api/admin/trabajadores'), xs => xs.filter(t => !t.es_admin)),
    crearPaquete: p => resultado(() => api.post('/api/admin/paquetes', { ...p, codigo: p.tracking_code })),
    actualizarPaquete: (id, p) => resultado(() => api.patch('/api/admin/paquetes/' + encodeURIComponent(id), p)),
    actualizarIncidencia: (id, estado) => resultado(() => api.patch('/api/admin/incidencias/' + encodeURIComponent(id), { estado })),
    actualizarCliente: (id, p) => resultado(() => api.patch('/api/admin/clientes/' + encodeURIComponent(id), p)),
    borrarCliente: id => resultado(() => api.delete('/api/admin/clientes/' + encodeURIComponent(id))),
    acceso: (email, permisos, activo) => resultado(() => api.post('/api/admin/trabajadores', { email, permisos, activo }))
  };
})();
