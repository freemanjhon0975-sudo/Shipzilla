import jwt from 'jsonwebtoken';
import { q } from './db.js';
const MIN = () => Number(process.env.INACTIVIDAD_MIN || 30);
export function emitir(res, u, aal) {
  const t = jwt.sign({ sub: u.id, aal }, process.env.JWT_SECRET, { expiresIn: `${MIN()}m` });
  res.cookie('sid', t, { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', maxAge: MIN() * 60000 });
}
// Requiere sesión; renueva la cookie (cierre por inactividad)
export function requiere({ staff = false, permiso = null, admin = false } = {}) {
  return async (req, res, next) => {
    try {
      const p = jwt.verify(req.cookies.sid || '', process.env.JWT_SECRET);
      const { rows: [u] } = await q(p.sub, 'SELECT id,email,nombre_completo,casillero,es_admin,es_trabajador,permisos,mfa_activo FROM usuarios WHERE id=$1', [p.sub]);
      if (!u) throw 0;
      const esStaff = u.es_admin || u.es_trabajador;
      if (p.aal !== 'aal2' && esStaff && u.mfa_activo) return res.status(401).json({ error: 'mfa_requerido' });
      if (staff && !esStaff) return res.status(403).json({ error: 'Sin permiso' });
      if (esStaff && !u.mfa_activo) return res.status(403).json({ error: 'mfa_configurar' });
      if (admin && !u.es_admin) return res.status(403).json({ error: 'Solo admin' });
      if (permiso && !u.es_admin && !u.permisos.includes(permiso)) return res.status(403).json({ error: 'Sin permiso' });
      req.user = u; emitir(res, u, p.aal); next();
    } catch { res.status(401).json({ error: 'No autenticado' }); }
  };
}
