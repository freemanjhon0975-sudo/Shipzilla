import { api } from './comun.js';
// Se resolverá al recibir el panel del cliente.
export const PANEL_CLIENTE = '/panel.html';
export async function guard({ staff = false } = {}) {
  try {
    const u = await api('/api/auth/yo');
    if (staff && !(u.es_admin || u.es_trabajador)) {
      location.href = PANEL_CLIENTE;
      throw Object.assign(new Error('Sin permiso'), { status: 403 });
    }
    return u;
  } catch (e) {
    // Solo el personal con MFA pendiente pasa por auth.html; el resto vuelve al inicio.
    if (e.code === 'mfa_requerido' || e.code === 'mfa_configurar') location.href = '/auth.html?mfa=' + (e.code === 'mfa_configurar' ? 'configurar' : '1');
    else if (e.status !== 403) location.href = '/index.html#login';
    throw e;
  }
}
const tienePermiso = (profile, modulo) => Boolean(profile && (profile.es_admin || (profile.es_trabajador && (profile.permisos || []).includes(modulo))));
// Cada tipo de personal utiliza su página correspondiente.
const rutaPanel = profile => profile?.es_admin ? '/admin.html' : profile?.es_trabajador ? '/empleado.html' : PANEL_CLIENTE;
async function getProfile(userId) { const u = await guard(); return u.id === userId ? u : null; }
async function getCasillero(userId) { const u = await getProfile(userId); return u ? { user_id: u.id, codigo: u.casillero } : null; }
async function requireUser() { const u = await guard(); return { user: u, profile: u, casillero: { user_id: u.id, codigo: u.casillero } }; }
async function requireAdmin() {
  const u = await guard({ staff: true });
  if (!u.es_admin) { location.href = rutaPanel(u); return null; }
  return { user: u, profile: u };
}
async function requireStaff(modulos = []) {
  const u = await guard({ staff: true });
  if (modulos.length && !modulos.some(m => tienePermiso(u, m))) { location.href = rutaPanel(u); return null; }
  return { user: u, profile: u };
}
async function irAMiPanel() { const u = await guard(); location.href = rutaPanel(u); }
async function logout() { await api('/api/auth/logout', { method: 'POST' }); location.href = '/index.html'; }
window.ShipzillaAuth = { requireUser, requireAdmin, requireStaff, tienePermiso, logout, getProfile, getCasillero, rutaPanel, irAMiPanel };
