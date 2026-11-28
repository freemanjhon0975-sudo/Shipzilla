// Adaptador clásico para las páginas recibidas; sesión en cookie HttpOnly.
window.api = (() => {
  async function request(url, options = {}) {
    let response;
    try { response = await fetch(url, { ...options, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...options.headers }, body: options.body === undefined ? undefined : JSON.stringify(options.body) }); }
    catch { throw Object.assign(new Error('No pudimos conectar con el servicio.'), { status: 0 }); }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(data.error || 'Error de solicitud'), { status: response.status, code: data.error });
    return data;
  }
  return { get: url => request(url), post: (url, body) => request(url, { method: 'POST', body }), patch: (url, body) => request(url, { method: 'PATCH', body }), delete: url => request(url, { method: 'DELETE' }) };
})();
