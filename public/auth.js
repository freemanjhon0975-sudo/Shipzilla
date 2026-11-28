// Página segura: verificación MFA del personal y restablecimiento de contraseña.
// El inicio de sesión, registro y "olvidé" están en el modal de index.html.
import { api, $ } from './comun.js';
import './auth-guard.js?v=3';

const INICIO = '/index.html';
const PASS = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

// ── Message helper ───────────────────────────────────────
function msg(texto, esError = false) {
  const el = $('#m');
  if (!texto) { el.hidden = true; return; }
  el.textContent = texto;
  el.className = esError ? 'err-msg' : 'ok-msg';
  el.hidden = false;
}

// ── Show only the given form ─────────────────────────────
function mostrar(id) {
  document.querySelectorAll('form').forEach(f => f.classList.toggle('hide', f.id !== id));
  msg('');
}

// ── Generic async form handler ───────────────────────────
function manejar(id, fn) {
  $('#' + id).onsubmit = async e => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;
    msg('');
    try {
      await fn(e.target);
    } catch (x) {
      if (x.status === 401 && x.code === 'No autenticado') {
        location.replace(INICIO + '#login');
      } else {
        msg(x.message || 'Ocurrió un error. Inténtalo de nuevo.', true);
      }
    } finally {
      btn.disabled = false;
    }
  };
}

// ── MFA flow ─────────────────────────────────────────────
async function irMfa() {
  try {
    await api('/api/auth/yo');
    return window.ShipzillaAuth.irAMiPanel();
  } catch (x) {
    if (x.code !== 'mfa_requerido' && x.code !== 'mfa_configurar') {
      return location.replace(INICIO + '#login');
    }

    mostrar('mfa');

    if (x.code === 'mfa_configurar') {
      // Setup mode: show QR + steps
      document.getElementById('mfaTitulo').textContent = 'Configura tu app autenticadora';
      document.getElementById('mfaDesc').textContent =
        'Escanea el código QR con Google Authenticator y luego ingresa el código que aparece.';
      document.getElementById('mfaStep1').className = 'step-dot done';
      document.getElementById('mfaStep2').className = 'step-dot active';
      document.getElementById('mfaBtn').innerHTML =
        '<i class="fa-solid fa-shield-check"></i> Activar verificación';

      try {
        const { qr } = await api('/api/auth/mfa/configurar', { method: 'POST' });
        const qrBox = document.getElementById('qr');
        const hint = document.getElementById('qrHint');
        const img = new Image();
        img.src = qr;
        img.alt = 'Código QR para autenticador';
        img.style.maxWidth = '180px';
        img.style.borderRadius = '8px';
        qrBox.replaceChildren(img);
        qrBox.style.display = 'flex';
        hint.style.display = 'block';
      } catch (y) {
        msg(y.message || 'No se pudo cargar el código QR.', true);
      }
    }
    // Verify mode: just show the 6-digit input (default state)
  }
}

// ── MFA verify submit ────────────────────────────────────
manejar('mfa', async f => {
  const datos = Object.fromEntries(new FormData(f));
  await api('/api/auth/mfa/verificar', { method: 'POST', body: datos });
  await window.ShipzillaAuth.irAMiPanel();
});

// ── Password reset flow ───────────────────────────────────
const p = new URLSearchParams(location.search);

if (p.get('reset')) {
  mostrar('reset');
  manejar('reset', async f => {
    const datos = Object.fromEntries(new FormData(f));
    if (!PASS.test(datos.password)) {
      throw new Error('La contraseña necesita al menos 8 caracteres con letras y números.');
    }
    await api('/api/auth/restablecer', {
      method: 'POST',
      body: { token: p.get('reset'), ...datos }
    });
    msg('✅ Contraseña actualizada. Te llevamos al inicio de sesión…');
    setTimeout(() => location.replace(INICIO + '#login'), 1800);
  });

} else if (p.get('mfa')) {
  irMfa();
} else {
  location.replace(INICIO);
}
