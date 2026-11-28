/* logic.js integrado con el proyecto anterior
   Lógica de la página principal: menú, modales, asistente de casillero,
   guía por tienda, Trackzilla y acceso a cuentas mediante api.js y cookie de sesión. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const MIAMI = { calle: '1970 NW 82 Ave', ciudad: 'Miami', estado: 'Florida', zip: '33126-1049', tel: '305-597-8913' };
  const WA = '50764191059';
  const state = { nombre: '', correo: '', telefono: '', cedula: '', sucursal: '', codigo: '' };

  /* ---------- Menú móvil ---------- */
  $('#burger').addEventListener('click', () => $('#menu').classList.toggle('open'));
  $$('#menu a').forEach(a => a.addEventListener('click', () => $('#menu').classList.remove('open')));

  /* ---------- Modales ---------- */
  const openModal = id => { $('#' + id).classList.add('open'); if (id === 'modalAuth') iniciarCaptcha(); };
  const closeModal = m => m.classList.remove('open');
  $$('[data-open]').forEach(el => el.addEventListener('click', e => { e.preventDefault(); openModal(el.dataset.open); }));
  $$('.modal').forEach(m => {
    m.addEventListener('click', e => { if (e.target === m) closeModal(m); });
    $('[data-close]', m).addEventListener('click', () => closeModal(m));
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') $$('.modal.open').forEach(closeModal); });

  /* ---------- Asistente de 4 pasos ---------- */
  let step = 1;
  function goTo(n) {
    step = n;
    $$('.step').forEach(s => s.classList.toggle('active', +s.dataset.step === n));
    $$('#progress li').forEach((li, i) => {
      li.classList.toggle('on', i + 1 === n);
      li.classList.toggle('done', i + 1 < n);
    });
    $('#crearCasillero').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const chk = $('#chkTerms'), to2 = $('#to2');
  chk.addEventListener('change', () => { to2.disabled = !chk.checked; });
  to2.addEventListener('click', () => chk.checked && goTo(2));
  $('#acceptTerms').addEventListener('click', () => {
    chk.checked = true; to2.disabled = false; closeModal($('#modalTerms'));
  });
  $$('[data-back]').forEach(b => b.addEventListener('click', () => goTo(step - 1)));

  const rules = {
    nombre: v => v.trim().split(/\s+/).length >= 2 && v.trim().length >= 5 && !/zilla/i.test(v),
    correo: v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()),
    telefono: v => v.replace(/\D/g, '').length >= 7,
    cedula: v => v.trim().length >= 5
  };
  function validar() {
    let ok = true;
    Object.keys(rules).forEach(id => {
      const input = $('#' + id), good = rules[id](input.value);
      input.closest('.field').classList.toggle('bad', !good);
      if (id === 'nombre' && /zilla/i.test(input.value)) $('.err', input.closest('.field')).textContent = 'No pongas "ZILLA" en tu nombre.';
      if (!good) ok = false;
    });
    return ok;
  }
  Object.keys(rules).forEach(id => $('#' + id).addEventListener('input', e => {
    if (rules[id](e.target.value)) e.target.closest('.field').classList.remove('bad');
  }));
  $('#to3').addEventListener('click', () => {
    if (!validar()) return;
    Object.keys(rules).forEach(id => state[id] = $('#' + id).value.trim());
    goTo(3);
  });

  $$('#branches button').forEach(b => b.addEventListener('click', () => {
    $$('#branches button').forEach(x => x.classList.remove('sel'));
    b.classList.add('sel'); state.sucursal = b.dataset.branch;
    $('#branchErr').classList.remove('show');
  }));
  $('#to4').addEventListener('click', () => {
    if (!state.sucursal) return $('#branchErr').classList.add('show');
    state.codigo = generarCodigo(state.nombre);
    $('#outNombre').textContent = state.nombre.toUpperCase();
    $('#outCodigo').textContent = state.codigo;
    renderTienda(tiendaActual);
    goTo(4);
  });
  $('#btnCorregir').addEventListener('click', () => goTo(2));

  /* Código de casillero: iniciales + número de 4 dígitos derivado del nombre y la hora */
  function generarCodigo(nombre) {
    const ini = nombre.split(/\s+/).map(p => p[0]).join('').slice(0, 3).toUpperCase();
    const n = String((Date.now() % 9000) + 1000);
    return 'SZ-' + ini + n;
  }

  const direccionTexto = () => [
    state.nombre.toUpperCase(), MIAMI.calle, 'Apt/Suite: ' + state.codigo,
    MIAMI.ciudad + ', ' + MIAMI.estado + ' ' + MIAMI.zip, 'Tel. ' + MIAMI.tel
  ].join('\n');

  /* Copiar dirección (con método alterno para navegadores móviles antiguos) */
  $('#btnCopiar').addEventListener('click', async () => {
    const txt = direccionTexto();
    try { await navigator.clipboard.writeText(txt); }
    catch (e) {
      const t = document.createElement('textarea'); t.value = txt; document.body.appendChild(t);
      t.select(); document.execCommand('copy'); t.remove();
    }
    const m = $('#copyMsg'); m.hidden = false; setTimeout(() => m.hidden = true, 2500);
  });

  $('#btnWhats').addEventListener('click', () => {
    const msg = 'Hola Shipzilla, ya creé mi casillero:\n' + direccionTexto() + '\nSucursal de retiro: ' + state.sucursal;
    window.open('https://wa.me/' + WA + '?text=' + encodeURIComponent(msg), '_blank', 'noopener');
  });

  /* Guardar como imagen: se dibuja la tarjeta en un canvas */
  $('#btnImagen').addEventListener('click', () => {
    const c = document.createElement('canvas'); c.width = 700; c.height = 400;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 700, 400); g.addColorStop(0, '#0a2a5e'); g.addColorStop(1, '#0b5ed7');
    x.fillStyle = g; x.fillRect(0, 0, 700, 400);
    x.fillStyle = '#fff'; x.font = 'bold 34px Arial'; x.fillText('Shipzilla', 40, 28 + 24);
    x.font = '16px Arial'; x.fillText('Tu casillero en Miami', 40, 100);
    x.font = 'bold 26px Arial'; x.fillText(state.nombre.toUpperCase(), 40, 150);
    x.font = '20px Arial';
    [MIAMI.calle, 'Apt/Suite: ' + state.codigo, MIAMI.ciudad + ', ' + MIAMI.estado + ' ' + MIAMI.zip, 'Tel. ' + MIAMI.tel,
     'Retiro: ' + state.sucursal].forEach((l, i) => x.fillText(l, 40, 195 + i * 34));
    const url = c.toDataURL('image/png');
    $('#cardImg').src = url; $('#dlImg').href = url; openModal('modalImg');
  });
  $('#shareImg').addEventListener('click', async () => {
    try {
      const blob = await (await fetch($('#cardImg').src)).blob();
      const file = new File([blob], 'casillero-shipzilla.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: 'Mi casillero Shipzilla' });
      else $('#dlImg').click();
    } catch (e) { /* el usuario canceló */ }
  });

  /* ---------- Guía por tienda ---------- */
  const tiendas = {
    Amazon: ['Full name', 'Address line 1', 'Address line 2', 'City', 'State', 'ZIP code', 'Phone'],
    SHEIN: ['First / Last name', 'Address', 'Apt, suite', 'City', 'State', 'ZIP code', 'Phone'],
    Target: ['Full name', 'Street address', 'Apt / Suite', 'City', 'State', 'ZIP code', 'Phone'],
    AliExpress: ['Contact name', 'Street address', 'Apartment, suite', 'City', 'State', 'Zip code', 'Phone']
  };
  let tiendaActual = 'Amazon';
  const tabs = $('#storeTabs');
  Object.keys(tiendas).forEach(n => {
    const b = document.createElement('button'); b.textContent = n; b.className = n === tiendaActual ? 'on' : '';
    b.addEventListener('click', () => { tiendaActual = n; renderTienda(n); });
    tabs.appendChild(b);
  });
  function renderTienda(n) {
    $$('button', tabs).forEach(b => b.classList.toggle('on', b.textContent === n));
    const vals = [state.nombre ? state.nombre.toUpperCase() : 'TU NOMBRE COMPLETO', MIAMI.calle, state.codigo || 'TU CÓDIGO (SZ-XXX0000)',
      MIAMI.ciudad, MIAMI.estado, MIAMI.zip, MIAMI.tel];
    $('#storeFields').innerHTML = tiendas[n].map((l, i) => '<div><dt>' + l + '</dt><dd>' + vals[i] + '</dd></div>').join('');
  }
  renderTienda(tiendaActual);

  /* ---------- Trackzilla ---------- */
  const ESTADOS = ['Recibido en origen', 'En tránsito', 'En aduana', 'En sucursal', 'En reparto', 'Entregado'];
  async function rastrear(codigo) {
    const key = codigo.trim().toUpperCase();
    const btn = $('#trackBtn');
    $('#trackErr').hidden = true; $('#trackRes').hidden = true;
    if (!key) return;
    btn.disabled = true;
    try {
      const p = await window.api.get('/api/track/' + encodeURIComponent(key));
      const idx = p.etapa - 1;
      $('#trkCode').textContent = p.codigo;
      $('#trkState').textContent = ESTADOS[idx] || 'Sin actualizar';
      $('#timeline').replaceChildren(...ESTADOS.map((e, i) => {
        const li = document.createElement('li'); li.className = i < idx ? 'done' : i === idx ? 'now' : '';
        li.textContent = (i + 1) + '. ' + e; return li;
      }));
      $('#trackRes').hidden = false;
    } catch (e) { $('#trackErr').textContent = e.message; $('#trackErr').hidden = false; }
    finally { btn.disabled = false; }
  }
  $('#trackBtn').addEventListener('click', () => rastrear($('#trackInput').value));
  $('#trackInput').addEventListener('keydown', e => { if (e.key === 'Enter') rastrear(e.target.value); });
  $$('[data-ex]').forEach(c => c.addEventListener('click', () => { $('#trackInput').value = c.textContent; rastrear(c.textContent); }));

  /* ---------- Cuenta (login / registro / recuperación) con CAPTCHA ---------- */
  const CAPTCHA_KEY = window.SHIPZILLA_CONFIG && window.SHIPZILLA_CONFIG.CAPTCHA_SITEKEY;
  const PASS_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;
  const SUBMIT = { login: 'Entrar', signup: 'Crear mi cuenta', forgot: 'Enviar enlace' };
  let modo = 'login', widgetId = null, cargandoCaptcha = false;
  if (!CAPTCHA_KEY) $('#authCaptcha').remove();

  /* El script de Turnstile se carga solo si hay clave pública configurada */
  function iniciarCaptcha() {
    if (!CAPTCHA_KEY || widgetId !== null || cargandoCaptcha) return;
    const dibujar = () => { widgetId = window.turnstile.render('#authCaptcha', { sitekey: CAPTCHA_KEY }); cargandoCaptcha = false; };
    cargandoCaptcha = true;
    if (window.turnstile) return dibujar();
    const sc = document.createElement('script');
    sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    sc.onload = dibujar;
    sc.onerror = () => { cargandoCaptcha = false; };
    document.head.append(sc);
  }
  const tokenCaptcha = () => (CAPTCHA_KEY && widgetId !== null) ? window.turnstile.getResponse(widgetId) : undefined;
  const reiniciarCaptcha = () => { if (CAPTCHA_KEY && widgetId !== null) window.turnstile.reset(widgetId); };

  function setModo(m) {
    modo = m;
    $$('[data-auth]').forEach(x => x.classList.toggle('on', x.dataset.auth === m));
    $$('[data-modes]').forEach(el => { el.hidden = !el.dataset.modes.split(' ').includes(m); });
    $('#authSubmit').textContent = SUBMIT[m];
    $('#authTitulo').textContent = m === 'forgot' ? 'Recuperar contraseña' : 'Mi cuenta Shipzilla';
    $('#aPass').autocomplete = m === 'signup' ? 'new-password' : 'current-password';
    $('#authMsg').hidden = true;
    reiniciarCaptcha();
    if (m !== 'forgot') iniciarCaptcha();
  }
  $$('[data-auth]').forEach(b => b.addEventListener('click', () => setModo(b.dataset.auth)));
  $('#aOlvide').addEventListener('click', e => { e.preventDefault(); setModo('forgot'); });
  $('#aVolver').addEventListener('click', e => { e.preventDefault(); setModo('login'); });

  $('#authForm').addEventListener('submit', async e => {
    e.preventDefault();
    const msg = $('#authMsg'), btn = $('#authSubmit');
    const say = (t, ok) => { msg.textContent = t; msg.classList.toggle('ok', !!ok); msg.hidden = false; };
    const email = $('#aCorreo').value.trim(), pass = $('#aPass').value;
    if (!rules.correo(email)) return say('Ingresa un correo válido.');
    if (modo !== 'forgot' && !PASS_RE.test(pass)) return say('Ingresa una contraseña de al menos 8 caracteres con letras y números.');
    let nombre, tel;
    if (modo === 'signup') {
      nombre = $('#aNombre').value.trim(); tel = $('#aTel').value.trim();
      if (!rules.nombre(nombre) || !rules.telefono(tel)) return say('Completa tu nombre completo y teléfono.');
    }
    const captchaToken = modo === 'forgot' ? undefined : tokenCaptcha();
    if (modo !== 'forgot' && CAPTCHA_KEY && !captchaToken) return say('Completa la verificación de seguridad antes de continuar.');
    btn.disabled = true;
    try {
      if (modo === 'forgot') {
        await window.api.post('/api/auth/olvide', { email });
        say('Si el correo existe, te enviamos un enlace para restablecer tu contraseña.', true);
      } else if (modo === 'signup') {
        await window.api.post('/api/auth/registro', { email, password: pass, nombre_completo: nombre, telefono: tel, cedula: $('#aCedula').value.trim(), captchaToken });
        setModo('login');
        say('Cuenta creada. Ya puedes iniciar sesión.', true);
      } else {
        const result = await window.api.post('/api/auth/login', { email, password: pass, captchaToken });
        window.location.href = result.staff ? 'auth.html?mfa=' + (result.mfa === 'configurar' ? 'configurar' : '1') : 'panel.html';
      }
    } catch (err) {
      say(err.message || 'No se pudo completar la operación.');
    } finally {
      btn.disabled = false;
      if (modo !== 'forgot') reiniciarCaptcha();   // cada token sirve una sola vez
    }
  });

  /* Enlaces directos: index.html#login abre el inicio de sesión */
  if (location.hash === '#login') { setModo('login'); openModal('modalAuth'); history.replaceState(null, '', location.pathname + location.search); }
})();
