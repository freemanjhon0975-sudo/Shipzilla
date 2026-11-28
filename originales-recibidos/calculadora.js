/*
 * Calculadora de fletes Shipzilla
 * Expone: renderCalculadora(idContenedor, { staff, userId })  y  calcularFlete(entrada, tarifas?)
 * Requiere: supabaseClient (config.js). Si las tablas calc_config / cotizaciones
 * no existen, guarda tarifas y facturas en el navegador.
 */
(function (global) {
  'use strict';

  /* ===================== Tarifas y utilidades ===================== */

  const TARIFAS_BASE = {
    aereo:    { tarifaPorLibra: 2.95, libraMinima: 1, umbralImpuestos: 400 },
    maritimo: { tarifaPorPieCubico: 8.75, pieCubicoMinimo: 1, divisorPieCubico: 1728, umbralImpuestos: 2000 },
    itbmsPorcentaje: 0.07
  };
  const LLAVE_TARIFAS  = 'shipzilla_calc_config';
  const LLAVE_FACTURAS = 'shipzilla_calc_facturas';
  const EPS = 1e-9; // evita que 2.0000000001 se cobre como 3

  const clonar = (o) => JSON.parse(JSON.stringify(o));
  const dinero = (n) => '$' + (Number(n) || 0).toFixed(2);
  const centavos = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const pct = (n) => (n * 100).toFixed(1) + '%';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function fusionar(base, extra) {
    const out = clonar(base);
    (function mezclar(dest, src) {
      Object.keys(src || {}).forEach(k => {
        if (src[k] && typeof src[k] === 'object' && !Array.isArray(src[k]) && dest[k] && typeof dest[k] === 'object') mezclar(dest[k], src[k]);
        else dest[k] = src[k];
      });
    })(out, extra);
    return out;
  }
  const leerRuta = (obj, ruta) => ruta.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
  function escribirRuta(obj, ruta, valor) {
    const partes = ruta.split('.');
    const ultimo = partes.pop();
    partes.reduce((o, k) => o[k], obj)[ultimo] = valor;
  }

  const almacen = {
    leer(llave, defecto) {
      try { const t = global.localStorage.getItem(llave); return t ? JSON.parse(t) : defecto; } catch (_) { return defecto; }
    },
    escribir(llave, valor) {
      try { global.localStorage.setItem(llave, JSON.stringify(valor)); } catch (_) { /* sin almacenamiento local */ }
    }
  };

  let tarifas = clonar(TARIFAS_BASE);

  /* ===================== Acceso a datos ===================== */

  async function cargarTarifas() {
    try {
      const { data, error } = await supabaseClient.from('calc_config').select('data').eq('id', 'default').maybeSingle();
      if (!error && data && data.data) {
        tarifas = fusionar(TARIFAS_BASE, data.data);
        return tarifas;
      }
    } catch (_) { /* usamos el respaldo local */ }
    tarifas = fusionar(TARIFAS_BASE, almacen.leer(LLAVE_TARIFAS, {}));
    return tarifas;
  }

  async function guardarTarifas(nuevas) {
    tarifas = nuevas;
    almacen.escribir(LLAVE_TARIFAS, nuevas);
    try {
      const { error } = await supabaseClient.from('calc_config')
        .upsert({ id: 'default', data: nuevas, updated_at: new Date().toISOString() });
      return { soloLocal: !!error };
    } catch (_) { return { soloLocal: true }; }
  }

  async function guardarCotizacion(factura) {
    try {
      const { error } = await supabaseClient.from('cotizaciones').insert(factura);
      if (!error) return { soloLocal: false };
    } catch (_) { /* respaldo local */ }
    const lista = almacen.leer(LLAVE_FACTURAS, []);
    lista.unshift(Object.assign({ created_at: new Date().toISOString() }, factura));
    almacen.escribir(LLAVE_FACTURAS, lista.slice(0, 200));
    return { soloLocal: true };
  }

  async function buscarCotizaciones(texto) {
    // Quitamos caracteres que rompen el filtro .or() de Supabase.
    const q = String(texto || '').replace(/[,()%*\\]/g, ' ').trim();
    try {
      let consulta = supabaseClient.from('cotizaciones').select('*').order('created_at', { ascending: false }).limit(50);
      if (q) consulta = consulta.or(`numero.ilike.%${q}%,cliente.ilike.%${q}%,paquete.ilike.%${q}%`);
      const { data, error } = await consulta;
      if (!error && data) return data;
    } catch (_) { /* respaldo local */ }
    const lista = almacen.leer(LLAVE_FACTURAS, []);
    if (!q) return lista.slice(0, 50);
    const t = q.toLowerCase();
    return lista.filter(f => [f.numero, f.cliente, f.paquete].some(v => String(v || '').toLowerCase().includes(t))).slice(0, 50);
  }

  function numeroDeFactura() {
    const d = new Date();
    const dd = (n) => String(n).padStart(2, '0');
    return `COT-${d.getFullYear()}${dd(d.getMonth() + 1)}${dd(d.getDate())}-${dd(d.getHours())}${dd(d.getMinutes())}${dd(d.getSeconds())}`;
  }

  /* ===================== Cálculo ===================== */

  /**
   * Aéreo: peso redondeado hacia arriba x tarifa por libra.
   * Marítimo: (largo x ancho x alto / 1728) redondeado hacia arriba x tarifa por pie³.
   * Impuesto: porcentaje solo sobre lo que el valor declarado exceda el umbral.
   */
  function calcularFlete(entrada, cfg) {
    cfg = cfg || tarifas;
    const { modo, valorFOB, pesoLb, largo, ancho, alto } = entrada;
    const detalle = [];
    let unidades, tarifa, umbral, nombreTarifa;

    if (modo === 'maritimo') {
      const m = cfg.maritimo;
      const volumen = (largo * ancho * alto) / (m.divisorPieCubico || 1728);
      unidades = Math.max(Math.ceil(volumen - EPS), m.pieCubicoMinimo);
      tarifa = m.tarifaPorPieCubico;
      umbral = m.umbralImpuestos;
      detalle.push(['Volumen calculado', volumen.toFixed(2) + ' pie³']);
      detalle.push(['Pies cúbicos a cobrar (redondeo hacia arriba)', unidades + ' pie³']);
      detalle.push(['Tarifa marítima', dinero(tarifa) + ' por pie³']);
    } else {
      const a = cfg.aereo;
      const peso = pesoLb || 0;
      unidades = Math.max(Math.ceil(peso - EPS), a.libraMinima);
      tarifa = a.tarifaPorLibra;
      umbral = a.umbralImpuestos;
      detalle.push(['Peso ingresado', peso.toFixed(2) + ' lb']);
      detalle.push(['Libras a cobrar (redondeo hacia arriba)', unidades + ' lb']);
      detalle.push(['Tarifa aérea', dinero(tarifa) + ' por lb']);
    }

    const flete = centavos(unidades * tarifa);
    const excedente = Math.max(0, (valorFOB || 0) - umbral);
    const aplicaImpuestos = excedente > 0;
    const itbms = centavos(excedente * cfg.itbmsPorcentaje);

    if (aplicaImpuestos) {
      detalle.push(['Valor declarado', dinero(valorFOB)]);
      detalle.push(['Excedente sobre $' + umbral, dinero(excedente)]);
    }
    return { modo, unidades, flete, umbral, excedente, aplicaImpuestos, itbms, costoTotal: centavos(flete + itbms), detalle };
  }

  /* ===================== Interfaz ===================== */

  const CAMPOS_CONFIG = [
    ['aereo.tarifaPorLibra',           'Tarifa aérea por libra (USD)',                          '0.01'],
    ['aereo.libraMinima',              'Libras mínimas a cobrar',                               '1'],
    ['maritimo.tarifaPorPieCubico',    'Tarifa marítima por pie³ (USD)',                        '0.01'],
    ['maritimo.pieCubicoMinimo',       'Pies cúbicos mínimos a cobrar',                         '1'],
    ['aereo.umbralImpuestos',          'Impuestos aéreos: se cobran si el valor supera (USD)',  '1'],
    ['maritimo.umbralImpuestos',       'Impuestos marítimos: se cobran si el valor supera (USD)', '1'],
    ['itbmsPorcentaje',                'Impuesto sobre el excedente (%)',                       '0.1']
  ];

  function plantillaCalculadora(staff) {
    return `
    <div class="dash-card calc-flete">
      <div class="dash-card-head"><h3><i class="fas fa-calculator"></i> Calcula tu flete</h3></div>
      <div class="auth-tabs" style="max-width:360px; margin-bottom:18px;">
        <button type="button" class="auth-tab active" data-modo="aereo">Aéreo</button>
        <button type="button" class="auth-tab" data-modo="maritimo">Marítimo</button>
      </div>
      <p class="hint" data-campo="ayuda" style="margin-bottom:16px;"></p>
      ${staff ? `
      <div class="row-2">
        <div class="field"><label>Nombre del cliente</label><input type="text" data-campo="cliente" placeholder="Ej. María Pérez"></div>
        <div class="field"><label>Paquete o referencia</label><input type="text" data-campo="paquete" placeholder="Ej. SZ-2026-0201"></div>
      </div>` : ''}
      <div class="row-2">
        <div class="field"><label>Valor declarado del producto (USD)</label><input type="number" data-campo="valor" min="0" step="0.01" placeholder="Ej. 50"></div>
        <div class="field" data-grupo="aereo"><label>Peso (lb)</label><input type="number" data-campo="peso" min="0" step="0.1" placeholder="Ej. 3.5"></div>
        <div class="field" data-grupo="maritimo" style="display:none;">
          <label>Medidas del paquete en pulgadas</label>
          <div style="display:flex; gap:8px;">
            <input type="number" data-campo="largo" min="0" step="0.1" placeholder="Largo">
            <input type="number" data-campo="ancho" min="0" step="0.1" placeholder="Ancho">
            <input type="number" data-campo="alto"  min="0" step="0.1" placeholder="Alto">
          </div>
        </div>
      </div>
      <button class="btn btn-primary" type="button" data-accion="calcular" id="btnCalcular">Calcular</button>
      <p class="auth-error" data-campo="errorCalculo"></p>
      <div data-campo="resultado" style="display:none; margin-top:22px;">
        <div class="dash-card-head"><h3>Desglose estimado</h3></div>
        <table class="admin-table"><tbody data-campo="desglose"></tbody></table>
        ${staff ? `
        <div style="margin-top:14px; display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
          <button class="btn btn-secondary" type="button" data-accion="guardar-factura">Guardar como factura</button>
          <span class="auth-ok" data-campo="avisoFactura"></span>
        </div>` : ''}
      </div>
    </div>`;
  }

  function plantillaConfiguracion() {
    const campos = CAMPOS_CONFIG.map(([ruta, etiqueta, paso]) =>
      `<div class="field"><label>${etiqueta}</label><input type="number" min="0" step="${paso}" data-cfg="${ruta}"></div>`);
    const filas = [];
    for (let i = 0; i < campos.length; i += 2) filas.push(`<div class="row-2">${campos[i]}${campos[i + 1] || ''}</div>`);
    return `
    <div class="dash-card">
      <div class="dash-card-head"><h3><i class="fas fa-sliders"></i> Configuración de la calculadora</h3></div>
      <p class="hint" style="margin-bottom:14px;">Ajusta aquí tus propias reglas. Los cambios aplican a todos los cálculos.</p>
      ${filas.join('')}
      <div style="margin-top:16px; display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
        <button class="btn btn-primary" type="button" data-accion="guardar-config">Guardar configuración</button>
        <button class="btn btn-ghost" type="button" data-accion="restablecer-config">Restablecer valores por defecto</button>
        <span class="auth-ok" data-campo="avisoConfig"></span>
      </div>
    </div>`;
  }

  function plantillaFacturas() {
    return `
    <div class="dash-card">
      <div class="dash-card-head"><h3><i class="fas fa-file-invoice-dollar"></i> Facturas guardadas</h3></div>
      <div class="field">
        <label>Buscar por número, cliente o paquete</label>
        <input type="text" data-campo="buscar" placeholder="Ej. María, SZ-2026-0201 o COT-2026...">
      </div>
      <div class="paquete-list" data-campo="listaFacturas"></div>
      <p class="hint" data-campo="sinFacturas" style="display:none;">Todavía no hay facturas guardadas.</p>
    </div>`;
  }

  async function renderCalculadora(idContenedor, opciones) {
    const staff = !!(opciones && opciones.staff);
    const userId = opciones && opciones.userId;
    const raiz = document.getElementById(idContenedor);
    if (!raiz) return;

    await cargarTarifas();
    raiz.innerHTML = plantillaCalculadora(staff) + (staff ? plantillaConfiguracion() + plantillaFacturas() : '');

    const q = (sel) => raiz.querySelector(sel);
    const campo = (nombre) => q(`[data-campo="${nombre}"]`);
    const leerNum = (nombre) => parseFloat(campo(nombre).value) || 0;
    const avisar = (el, texto, ms) => { el.textContent = texto; if (ms) setTimeout(() => { el.textContent = ''; }, ms); };

    const estado = { modo: 'aereo', entrada: null, resultado: null };

    function textoAyuda(modo) {
      const base = modo === 'aereo'
        ? 'Envío aéreo: se cobra por libra y siempre se redondea hacia arriba (1.2 lb se cobra como 2 lb).'
        : 'Envío marítimo: se cobra por pie cúbico (largo × ancho × alto ÷ ' + (tarifas.maritimo.divisorPieCubico || 1728) + ', redondeado al entero siguiente).';
      const umbral = modo === 'aereo' ? tarifas.aereo.umbralImpuestos : tarifas.maritimo.umbralImpuestos;
      return `${base} Si el valor declarado supera $${umbral}, se cobra un ${pct(tarifas.itbmsPorcentaje)} solo sobre el excedente.`;
    }

    function cambiarModo(modo) {
      estado.modo = modo;
      raiz.querySelectorAll('.auth-tab[data-modo]').forEach(b => b.classList.toggle('active', b.dataset.modo === modo));
      raiz.querySelectorAll('[data-grupo]').forEach(g => { g.style.display = g.dataset.grupo === modo ? '' : 'none'; });
      campo('ayuda').textContent = textoAyuda(modo);
      campo('resultado').style.display = 'none';
      avisar(campo('errorCalculo'), '');
    }

    function calcular() {
      const entrada = {
        modo: estado.modo, valorFOB: leerNum('valor'), pesoLb: leerNum('peso'),
        largo: leerNum('largo'), ancho: leerNum('ancho'), alto: leerNum('alto')
      };
      const error = campo('errorCalculo');
      if (entrada.modo === 'aereo' && entrada.pesoLb <= 0) { avisar(error, 'Ingresa el peso del paquete en libras.'); return; }
      if (entrada.modo === 'maritimo' && (entrada.largo <= 0 || entrada.ancho <= 0 || entrada.alto <= 0)) {
        avisar(error, 'Ingresa las tres medidas del paquete (largo, ancho y alto).'); return;
      }
      avisar(error, '');

      const r = calcularFlete(entrada);
      estado.entrada = entrada;
      estado.resultado = r;

      const filas = [['Tipo de envío', entrada.modo === 'aereo' ? 'Aéreo' : 'Marítimo'], ...r.detalle, ['Flete', dinero(r.flete)]];
      filas.push(['Impuestos', r.aplicaImpuestos
        ? `Aplican: ${pct(tarifas.itbmsPorcentaje)} sobre el excedente de ${dinero(r.excedente)}`
        : `No aplican (valor declarado hasta $${r.umbral})`]);
      if (r.aplicaImpuestos) filas.push([`Impuesto (${pct(tarifas.itbmsPorcentaje)} del excedente)`, dinero(r.itbms)]);

      campo('desglose').innerHTML = filas.map(([k, v]) => `<tr><td>${esc(k)}</td><td style="text-align:right;">${esc(v)}</td></tr>`).join('')
        + `<tr style="font-weight:700; font-size:15px;"><td>Costo total estimado</td><td style="text-align:right;">${dinero(r.costoTotal)}</td></tr>`;
      campo('resultado').style.display = 'block';
    }

    /* ----- Solo personal: configuración y facturas ----- */
    function pintarConfig() {
      raiz.querySelectorAll('[data-cfg]').forEach(inp => {
        const v = leerRuta(tarifas, inp.dataset.cfg);
        inp.value = inp.dataset.cfg === 'itbmsPorcentaje' ? (v * 100).toFixed(2) : v;
      });
    }

    function leerConfig() {
      const nueva = clonar(tarifas);
      raiz.querySelectorAll('[data-cfg]').forEach(inp => {
        const ruta = inp.dataset.cfg;
        let v = parseFloat(inp.value);
        if (isNaN(v) || v < 0) return; // dato inválido: se conserva el valor actual
        if (ruta === 'itbmsPorcentaje') v = v / 100;
        escribirRuta(nueva, ruta, v);
      });
      return nueva;
    }

    async function aplicarConfig(nueva, mensajeLocal, mensajeOk) {
      const res = await guardarTarifas(nueva);
      avisar(campo('avisoConfig'), res.soloLocal ? mensajeLocal : mensajeOk, 4000);
      campo('ayuda').textContent = textoAyuda(estado.modo);
      pintarConfig();
    }

    async function guardarFactura() {
      const aviso = campo('avisoFactura');
      if (!estado.resultado) { avisar(aviso, 'Primero haz un cálculo.'); return; }
      const cliente = campo('cliente').value.trim();
      const paquete = campo('paquete').value.trim();
      if (!cliente && !paquete) { avisar(aviso, 'Escribe el nombre del cliente o del paquete.'); return; }

      const factura = {
        numero: numeroDeFactura(), cliente, paquete,
        modo: estado.resultado.modo,
        total: Number(estado.resultado.costoTotal.toFixed(2)),
        datos: { entrada: estado.entrada, resultado: estado.resultado, config: tarifas }
      };
      if (userId) factura.creado_por = userId;

      const res = await guardarCotizacion(factura);
      avisar(aviso, `✅ Factura ${factura.numero} guardada${res.soloLocal ? ' en este dispositivo.' : '.'}`, 5000);
      listarFacturas(campo('buscar').value);
    }

    async function listarFacturas(texto) {
      const facturas = await buscarCotizaciones(texto);
      campo('sinFacturas').style.display = facturas.length ? 'none' : 'block';
      campo('listaFacturas').innerHTML = facturas.map(f => `
        <div class="paquete-item" style="cursor:default;">
          <div>
            <strong>${esc(f.numero)} · ${esc(f.cliente || 'Sin cliente')}</strong>
            <span>${esc(f.paquete || 'Sin paquete')} · ${f.modo === 'maritimo' ? 'Marítimo' : 'Aéreo'} · ${new Date(f.created_at || Date.now()).toLocaleDateString('es-PA')}</span>
          </div>
          <span class="tl-status-pill">${dinero(f.total)}</span>
        </div>`).join('');
    }

    /* ----- Eventos (un solo oyente para todo el componente) ----- */
    raiz.addEventListener('click', (e) => {
      const tab = e.target.closest('.auth-tab[data-modo]');
      if (tab) { cambiarModo(tab.dataset.modo); return; }
      const btn = e.target.closest('[data-accion]');
      if (!btn) return;
      switch (btn.dataset.accion) {
        case 'calcular':           calcular(); break;
        case 'guardar-factura':    guardarFactura(); break;
        case 'guardar-config':
          aplicarConfig(leerConfig(), '✅ Guardado en este dispositivo (falta crear la tabla en la base de datos).', '✅ Configuración guardada.');
          break;
        case 'restablecer-config':
          if (confirm('¿Restablecer las tarifas a los valores por defecto?')) {
            aplicarConfig(clonar(TARIFAS_BASE), 'Valores por defecto restablecidos en este dispositivo.', 'Valores por defecto restablecidos.');
          }
          break;
      }
    });

    cambiarModo('aereo');
    if (staff) {
      pintarConfig();
      let espera = null;
      campo('buscar').addEventListener('input', (e) => {
        clearTimeout(espera);
        const texto = e.target.value;
        espera = setTimeout(() => listarFacturas(texto), 250);
      });
      listarFacturas('');
    }
  }

  global.renderCalculadora = renderCalculadora;
  global.calcularFlete = calcularFlete;
})(window);
