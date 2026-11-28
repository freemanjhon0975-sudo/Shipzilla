import crypto from 'node:crypto';
const key = () => Buffer.from(process.env.MFA_KEY, 'hex');
export function cifrar(t){const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key(),iv);
 const d=Buffer.concat([c.update(t,'utf8'),c.final()]);return [iv,c.getAuthTag(),d].map(b=>b.toString('base64')).join('.');}
export function descifrar(s){const [iv,tag,d]=s.split('.').map(x=>Buffer.from(x,'base64'));
 const c=crypto.createDecipheriv('aes-256-gcm',key(),iv);c.setAuthTag(tag);return Buffer.concat([c.update(d),c.final()]).toString('utf8');}
export const sha256 = t => crypto.createHash('sha256').update(t).digest('hex');
export const token = () => crypto.randomBytes(32).toString('hex');
