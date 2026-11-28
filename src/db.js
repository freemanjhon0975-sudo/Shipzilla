import pg from 'pg';
pg.types.setTypeParser(1082, value => value);
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
// Ejecuta consultas con el usuario actual fijado para RLS/triggers
export async function q(uid, sql, params = []) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query("SELECT set_config('app.user_id',$1,true)", [uid || '']);
    const r = await c.query(sql, params);
    await c.query('COMMIT'); return r;
  } catch (e) { await c.query('ROLLBACK').catch(()=>{}); throw e; } finally { c.release(); }
}
