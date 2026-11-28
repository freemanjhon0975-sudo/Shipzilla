// Utilidades compartidas
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const $ = s => document.querySelector(s);
export async function api(url, opt = {}) {
  const r = await fetch(url, { credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, ...opt,
    body: opt.body ? JSON.stringify(opt.body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || 'Error'), { status: r.status, code: d.error });
  return d;
}
export const msg = (el, t, error) => { el.textContent = t; el.className = 'msg' + (error ? ' err' : ''); el.hidden = !t; };
export const ETAPAS = ['Recibido en origen','En tránsito','En aduana','En sucursal','En reparto','Entregado'];
export const fecha = f => new Date(f).toLocaleString();
