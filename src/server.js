import 'dotenv/config';
import express from 'express'; import helmet from 'helmet'; import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit'; import bcrypt from 'bcrypt'; import { authenticator } from 'otplib';
import QRCode from 'qrcode'; import { q } from './db.js'; import { emitir, requiere } from './auth.js';
import { cifrar, descifrar, sha256, token } from './crypto.js'; import { enviar } from './mail.js';

import { PERMISOS, ESTADOS, permisosValidos, configValida } from './validacion.js';
const app = express();
// Solo Nginx, en red privada, puede suministrar la IP del cliente.
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'", 'https://challenges.cloudflare.com'],
  frameSrc: ['https://challenges.cloudflare.com', 'https://www.google.com'], imgSrc: ["'self'", 'data:'], styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://cdnjs.cloudflare.com'], fontSrc: ["'self'", 'https://fonts.gstatic.com', 'https://cdnjs.cloudflare.com'] } } }));
app.use(express.json({ limit: '100kb' })); app.use(cookieParser()); app.use(express.static('public'));
const lim = (max, min = 15) => rateLimit({ windowMs: min * 60000, max, message: { error: 'Demasiadas solicitudes, intenta más tarde' } });
const err = (res, s, m) => res.status(s).json({ error: m });
const PASS = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;
const h = fn => (req, res) => fn(req, res).catch(e => { console.error(e); err(res, 500, 'Error interno'); });

async function captcha(tk) {
  if (!process.env.CAPTCHA_SECRET) return true;
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST',
    body: new URLSearchParams({ secret: process.env.CAPTCHA_SECRET, response: tk || '' }) });
  return (await r.json()).success;
}

// ---------- Autenticación ----------
app.post('/api/auth/registro', lim(10), h(async (req, res) => {
  const { email, password, nombre_completo, cedula, telefono, captchaToken } = req.body;
  if (!await captcha(captchaToken)) return err(res, 400, 'CAPTCHA inválido');
  if (!email || !nombre_completo || !PASS.test(password || '')) return err(res, 400, 'Datos inválidos (contraseña: 8+ con letras y números)');
  const casillero = 'C' + Date.now().toString(36).toUpperCase();
  try {
    await q(null, 'INSERT INTO usuarios(email,password_hash,nombre_completo,cedula,casillero,telefono) VALUES($1,$2,$3,$4,$5,$6)',
      [email.trim().toLowerCase(), await bcrypt.hash(password, 12), nombre_completo.trim(), cedula, casillero, String(telefono || '').slice(0,50)]);
  } catch (e) { if (e.code === '23505') return err(res, 409, 'Ese correo ya está registrado'); throw e; }
  res.json({ ok: true });
}));

app.post('/api/auth/login', lim(10), h(async (req, res) => {
  const { email, password, captchaToken } = req.body;
  if (!await captcha(captchaToken)) return err(res, 400, 'CAPTCHA inválido');
  const { rows: [u] } = await q(null, 'SELECT * FROM usuarios WHERE email=$1', [(email || '').toLowerCase()]);
  if (u?.bloqueado_hasta > new Date()) return err(res, 429, 'Cuenta bloqueada temporalmente');
  if (!u || !await bcrypt.compare(password || '', u.password_hash)) {
    if (u) await q(null, `UPDATE usuarios SET intentos_fallidos=intentos_fallidos+1,
      bloqueado_hasta=CASE WHEN intentos_fallidos>=4 THEN now()+interval '15 min' END WHERE id=$1`, [u.id]);
    return err(res, 401, 'Correo o contraseña incorrectos');
  }
  await q(null, 'UPDATE usuarios SET intentos_fallidos=0,bloqueado_hasta=NULL WHERE id=$1', [u.id]);
  emitir(res, u, 'aal1');
  const staff = u.es_admin || u.es_trabajador;
  res.json({ ok: true, staff, mfa: staff ? (u.mfa_activo ? 'verificar' : 'configurar') : null });
}));

app.post('/api/auth/logout', (req, res) => { res.clearCookie('sid'); res.json({ ok: true }); });
app.get('/api/auth/yo', requiere(), (req, res) => res.json(req.user));

// MFA: configurar (sesión aal1) y verificar
app.post('/api/auth/mfa/configurar', lim(10), requiereParcial, h(async (req, res) => {
  if (req.user.mfa_activo) return err(res, 400, 'MFA ya activo');
  const secret = authenticator.generateSecret();
  await q(req.user.id, 'UPDATE usuarios SET mfa_secret=$1 WHERE id=$2', [cifrar(secret), req.user.id]);
  res.json({ qr: await QRCode.toDataURL(authenticator.keyuri(req.user.email, 'Proyecto', secret)) });
}));
app.post('/api/auth/mfa/verificar', lim(10), requiereParcial, h(async (req, res) => {
  const { rows: [u] } = await q(req.user.id, 'SELECT * FROM usuarios WHERE id=$1', [req.user.id]);
  if (!u.mfa_secret || !authenticator.check(String(req.body.codigo || ''), descifrar(u.mfa_secret))) return err(res, 401, 'Código incorrecto');
  if (!u.mfa_activo) await q(u.id, 'UPDATE usuarios SET mfa_activo=true WHERE id=$1', [u.id]);
  emitir(res, u, 'aal2'); res.json({ ok: true });
}));
async function requiereParcial(req, res, next) {
  try { const p = (await import('jsonwebtoken')).default.verify(req.cookies.sid || '', process.env.JWT_SECRET);
    const { rows: [u] } = await q(p.sub, 'SELECT id,email,mfa_activo FROM usuarios WHERE id=$1', [p.sub]);
    if (!u) throw 0; req.user = u; next(); } catch { err(res, 401, 'No autenticado'); }
}

// Recuperación de contraseña (respuesta idéntica exista o no el correo)
app.post('/api/auth/olvide', lim(5), h(async (req, res) => {
  const { rows: [u] } = await q(null, 'SELECT id,email FROM usuarios WHERE email=$1', [(req.body.email || '').toLowerCase()]);
  if (u) { const t = token();
    await q(null, "INSERT INTO reset_tokens VALUES($1,$2,now()+interval '1 hour',false)", [sha256(t), u.id]);
    await enviar(u.email, 'Restablecer contraseña', `${process.env.APP_URL}/auth.html?reset=${t}`); }
  res.json({ ok: true });
}));
app.post('/api/auth/restablecer', lim(10), h(async (req, res) => {
  const { token: t, password } = req.body;
  if (!PASS.test(password || '')) return err(res, 400, 'Contraseña débil');
  const { rows: [r] } = await q(null, 'UPDATE reset_tokens SET usado=true WHERE token_hash=$1 AND NOT usado AND expira>now() RETURNING usuario_id', [sha256(t || '')]);
  if (!r) return err(res, 400, 'Enlace inválido o vencido');
  await q(null, 'UPDATE usuarios SET password_hash=$1,intentos_fallidos=0,bloqueado_hasta=NULL WHERE id=$2', [await bcrypt.hash(password, 12), r.usuario_id]);
  res.json({ ok: true });
}));

// ---------- Rastreo público ----------
app.get('/api/track/:codigo', lim(30, 1), h(async (req, res) => {
  if (!/^[A-Za-z0-9-]{4,40}$/.test(req.params.codigo)) return err(res, 400, 'Código inválido');
  const { rows: [r] } = await q(null, 'SELECT rastrear_paquete($1) AS d', [req.params.codigo]);
  r.d ? res.json(r.d) : err(res, 404, 'No se encontró ese código');
}));

// ---------- Cliente ----------
app.get('/api/mis/paquetes', requiere(), h(async (req, res) =>
  res.json((await q(req.user.id, 'SELECT codigo,etapa,ubicacion,descripcion,updated_at FROM paquetes WHERE usuario_id=$1 ORDER BY id DESC', [req.user.id])).rows)));
app.post('/api/mis/incidencias', requiere(), h(async (req, res) => {
  const { asunto, mensaje } = req.body; if (!asunto || !mensaje) return err(res, 400, 'Faltan datos');
  await q(req.user.id, 'INSERT INTO incidencias(usuario_id,asunto,mensaje) VALUES($1,$2,$3)', [req.user.id, asunto.slice(0, 200), mensaje.slice(0, 5000)]);
  res.json({ ok: true });
}));

// ---------- Admin / staff ----------
app.get('/api/admin/clientes', requiere({ staff: true, permiso: 'clientes' }), h(async (req, res) =>
  res.json((await q(req.user.id, 'SELECT id,email,nombre_completo,telefono,cedula,casillero,created_at FROM usuarios WHERE NOT es_admin AND NOT es_trabajador ORDER BY created_at DESC')).rows)));
app.delete('/api/admin/clientes/:id', requiere({ staff: true, admin: true }), h(async (req, res) => {
  await q(req.user.id, 'DELETE FROM usuarios WHERE id=$1 AND NOT es_admin', [req.params.id]); res.json({ ok: true });
}));
app.get('/api/admin/paquetes', requiere({ staff: true, permiso: 'paquetes' }), h(async (req, res) =>
  res.json((await q(req.user.id, 'SELECT p.*,u.nombre_completo FROM paquetes p LEFT JOIN usuarios u ON u.id=p.usuario_id ORDER BY p.id DESC LIMIT 500')).rows)));
app.post('/api/admin/paquetes', requiere({ staff: true, permiso: 'paquetes' }), h(async (req, res) => {
  const { codigo, casillero, descripcion, tienda, ubicacion, sucursal_id, peso_lb, fecha_estimada } = req.body;
  if (!/^[A-Za-z0-9-]{4,40}$/.test(codigo || '')) return err(res, 400, 'Código inválido');
  if (peso_lb != null && (!Number.isFinite(peso_lb) || peso_lb < 0)) return err(res,400,'Peso inválido');
  if (fecha_estimada && !/^\d{4}-\d{2}-\d{2}$/.test(fecha_estimada)) return err(res,400,'Fecha inválida');
  const cas = (casillero || '').toUpperCase();
  const { rows: [u] } = await q(req.user.id, 'SELECT id FROM usuarios WHERE casillero=$1', [cas]);
  if (cas && !u) return err(res,404,'No existe un casillero con ese código');
  try { await q(req.user.id, 'INSERT INTO paquetes(codigo,usuario_id,casillero,descripcion,tienda,ubicacion,sucursal_id,peso_lb,fecha_estimada) VALUES(upper($1),$2,$3,$4,$5,$6,$7,$8,$9)',
    [codigo, u?.id || null, cas, descripcion, tienda, ubicacion, sucursal_id || null, peso_lb ?? null, fecha_estimada || null]); }
  catch (e) { if (e.code === '23505') return err(res, 409, 'Código ya existe'); throw e; }
  res.json({ ok: true });
}));
app.patch('/api/admin/paquetes/:id', requiere({ staff: true, permiso: 'paquetes' }), h(async (req, res) => {
  const { etapa, ubicacion, fecha_estimada } = req.body;
  if (etapa != null && (!Number.isInteger(etapa) || etapa < 1 || etapa > 6)) return err(res,400,'Etapa inválida');
  if (fecha_estimada && !/^\d{4}-\d{2}-\d{2}$/.test(fecha_estimada)) return err(res,400,'Fecha inválida');
  const {rowCount} = await q(req.user.id, 'UPDATE paquetes SET etapa=coalesce($1,etapa),ubicacion=coalesce($2,ubicacion),fecha_estimada=CASE WHEN $4 THEN $5::date ELSE fecha_estimada END WHERE id=$3', [etapa, ubicacion, String(req.params.id), Object.hasOwn(req.body,'fecha_estimada'), fecha_estimada || null]);
  if (!rowCount) return err(res,404,'Paquete no encontrado');
  res.json({ ok: true });
}));
app.get('/api/admin/incidencias', requiere({ staff: true, permiso: 'incidencias' }), h(async (req, res) =>
  res.json((await q(req.user.id, 'SELECT i.*,u.nombre_completo,u.email FROM incidencias i JOIN usuarios u ON u.id=i.usuario_id ORDER BY i.id DESC')).rows)));
app.patch('/api/admin/incidencias/:id', requiere({ staff: true, permiso: 'incidencias' }), h(async (req, res) => {
  if (!ESTADOS.includes(req.body.estado)) return err(res,400,'Estado inválido');
  await q(req.user.id, 'UPDATE incidencias SET estado=$1 WHERE id=$2', [req.body.estado, req.params.id]); res.json({ ok: true });
}));
app.get('/api/admin/trabajadores', requiere({ staff: true, admin: true }), h(async (req, res) =>
  res.json((await q(req.user.id, 'SELECT id,email,nombre_completo,es_admin,permisos,mfa_activo FROM usuarios WHERE es_trabajador OR es_admin')).rows)));
app.post('/api/admin/trabajadores', requiere({ staff: true, admin: true }), h(async (req, res) => {
  if (!permisosValidos(req.body.permisos)) return err(res,400,'Permisos inválidos');
  const permisos = [...new Set(req.body.permisos)];
  const { rowCount } = await q(req.user.id, 'UPDATE usuarios SET es_trabajador=$1,permisos=$2 WHERE email=$3 AND NOT es_admin',
    [req.body.activo !== false, permisos, (req.body.email || '').trim().toLowerCase()]);
  rowCount ? res.json({ ok: true }) : err(res, 404, 'No existe un usuario con ese correo');
}));
app.get('/api/admin/auditoria', requiere({ staff: true, admin: true }), h(async (req, res) =>
  res.json((await q(req.user.id, 'SELECT * FROM auditoria ORDER BY id DESC LIMIT 200')).rows)));

// Operaciones ya presentes en los archivos recibidos, conectadas al esquema común.
app.patch('/api/admin/clientes/:id', requiere({ staff:true, permiso:'clientes' }), h(async(req,res) => {
 const { nombre_completo, telefono, cedula } = req.body;
 if (typeof nombre_completo !== 'string' || !nombre_completo.trim()) return err(res,400,'Falta el nombre');
 const {rowCount} = await q(req.user.id, 'UPDATE usuarios SET nombre_completo=$1,telefono=$2,cedula=$3 WHERE id=$4 AND NOT es_admin AND NOT es_trabajador', [nombre_completo.trim().slice(0,200), String(telefono || '').slice(0,50), String(cedula || '').slice(0,50), req.params.id]);
 rowCount ? res.json({ok:true}) : err(res,404,'Cliente no encontrado');
}));
app.get('/api/calculadora/config', h(async(req,res) => {
 const {rows:[r]} = await q(null,"SELECT data FROM calc_config WHERE id='default'"); res.json(r?.data || {});
}));
app.post('/api/calculadora/config', requiere({staff:true, permiso:'calculadora'}), h(async(req,res) => {
 if (!configValida(req.body.data)) return err(res,400,'Tarifas inválidas');
 await q(req.user.id,"INSERT INTO calc_config(id,data) VALUES('default',$1) ON CONFLICT(id) DO UPDATE SET data=excluded.data,updated_at=now()", [req.body.data]); res.json({ok:true});
}));
app.get('/api/calculadora/cotizaciones', requiere({staff:true, permiso:'calculadora'}), h(async(req,res) => {
 const texto = String(req.query.q || '').slice(0,200);
 res.json((await q(req.user.id,"SELECT * FROM cotizaciones WHERE numero ILIKE $1 OR cliente ILIKE $1 OR paquete ILIKE $1 ORDER BY created_at DESC LIMIT 50", ['%'+texto+'%'])).rows);
}));
app.post('/api/calculadora/cotizaciones', requiere({staff:true, permiso:'calculadora'}), h(async(req,res) => {
 const {numero,cliente,paquete,modo,total,datos} = req.body;
 if (typeof numero !== 'string' || !numero || numero.length>100 || !['aereo','maritimo'].includes(modo) || !Number.isFinite(total) || total<0 || !datos || typeof datos!=='object') return err(res,400,'Cotización inválida');
 try { await q(req.user.id,'INSERT INTO cotizaciones(numero,cliente,paquete,modo,total,datos,creado_por) VALUES($1,$2,$3,$4,$5,$6,$7)', [numero,String(cliente || '').slice(0,200),String(paquete || '').slice(0,200),modo,total,datos,req.user.id]); }
 catch(e) { if(e.code==='23505') return err(res,409,'Ya existe ese número de cotización; vuelve a calcular y guardar.'); throw e; }
 res.json({ok:true});
}));
app.get('/api/salud', h(async(req,res) => { await q(null,'SELECT 1'); res.json({ok:true}); }));

// Cualquier ruta que no exista (fuera de /api) vuelve a la página principal
app.use((req, res, next) => (req.method === 'GET' && !req.path.startsWith('/api/')) ? res.redirect('/index.html') : next());

app.listen(process.env.PORT || 3000, () => console.log('API en puerto', process.env.PORT || 3000));
