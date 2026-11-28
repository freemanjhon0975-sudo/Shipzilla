import nodemailer from 'nodemailer';
const t = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: +process.env.SMTP_PORT || 587,
  auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined });
export const enviar = (to, subject, text) => process.env.SMTP_HOST
  ? t.sendMail({ from: process.env.SMTP_FROM, to, subject, text }) : console.log('[mail]', to, subject, text);
