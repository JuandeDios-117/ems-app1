require('dotenv').config();
const express = require('express');
const http = require('http');
const compression = require('compression');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const db = require('./database');
const path = require('path');

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'clave_secreta_ems_origen_2026';

const DISCORD_CLIENT_ID = (process.env.DISCORD_CLIENT_ID || '').trim();
const DISCORD_CLIENT_SECRET = (process.env.DISCORD_CLIENT_SECRET || '').trim();
const DISCORD_REDIRECT_URI = (process.env.DISCORD_REDIRECT_URI || '').trim();
const DISCORD_BOT_TOKEN = (process.env.DISCORD_BOT_TOKEN || '').trim();
const DISCORD_GUILD_ID = (process.env.DISCORD_GUILD_ID || '').trim();

const OWNER_DISCORD_IDS = new Set(
  [...(process.env.OWNER_DISCORD_ID || '').split(','), ...(process.env.OWNER_DISCORD_ID_2 || '').split(',')]
    .map(id => id.replace(/\D/g, '').trim())
    .filter(Boolean)
);

const JERARQUIA_SERVER = {
  "Celador/a": 1, "Auxiliar de Enfermería": 2, "Enfermero": 3, "Enfermero/a General": 4,
  "Enfermero/a Especialista": 5, "Estudiante": 6, "Interno/a": 7, "Residente": 8,
  "Subespecialista": 9, "Especialista": 10, "Formador": 10.5, "Supervisor": 11,
  "Coordinador": 12, "Jefe de Formaciones": 13, "Director de Enfermería": 14,
  "Jefe de Medicina": 15, "Jefe de Cirugía": 16, "Jefa de Cirugía": 16,
  "Subdirectora": 17, "Director (Admin)": 18
};

const CARGOS_JEFATURA_LISTA = [
  "Jefe de Formaciones", "Director de Enfermería", "Jefe de Medicina",
  "Jefe de Cirugía", "Jefa de Cirugía", "Subdirectora", "Director (Admin)"
];

app.use(compression());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use(express.static(__dirname));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'), (err) => {
    if (err) res.sendFile(path.join(__dirname, 'public', 'index.html'));
  });
});

app.get('/ping', (req, res) => res.status(200).send('OK'));

// =========================================================================
// BOT DE DISCORD: MENSAJES POR ID, ASCENSOS, WARNS (EVENTUALES) Y BAJAS
// =========================================================================

function botListo() {
  return Boolean(DISCORD_BOT_TOKEN && DISCORD_GUILD_ID);
}

async function botFetch(endpoint, method = 'GET', body = null) {
  const opts = { method, headers: { Authorization: `Bot ${DISCORD_BOT_TOKEN}` } };
  if (body !== null) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const r = await fetch(`https://discord.com/api/v10${endpoint}`, opts);
  const txt = await r.text();
  let json = null;
  try { json = txt ? JSON.parse(txt) : null; } catch { json = null; }
  return { ok: r.ok || r.status === 204, status: r.status, data: json };
}

async function obtenerMiembroServidorDiscord(discordId) {
  const cleanId = String(discordId || '').replace(/\D/g, '');
  if (!cleanId || !botListo()) return null;
  try {
    const res = await botFetch(`/guilds/${DISCORD_GUILD_ID}/members/${cleanId}`);
    return res.ok ? res.data : null;
  } catch {
    return null;
  }
}

async function cargarConfigSistema() {
  const res = await db.execute("SELECT clave, valor FROM configuracion_sistema");
  const obj = {};
  for (const r of (res.rows || [])) obj[r.clave] = r.valor || '';
  return obj;
}

async function cargarMapaReglasBot() {
  const [regRes, sistema] = await Promise.all([
    db.execute("SELECT * FROM config_ascensos_bot ORDER BY orden ASC, rango ASC"),
    cargarConfigSistema()
  ]);

  const rows = regRes.rows || [];
  const mapa = new Map();
  const porArea = {
    basica: new Set(),
    enfermeria: new Set(),
    clinica: new Set(),
    supervisor: new Set(),
    coordinador: new Set(),
    jefatura: new Set()
  };

  for (const r of rows) {
    mapa.set(String(r.rango || '').toLowerCase().trim(), r);
    const rid = String(r.role_id || '').replace(/\D/g, '');
    const area = String(r.area || 'basica').toLowerCase().trim();
    if (rid && porArea[area]) porArea[area].add(rid);
  }

  return { rows, mapa, porArea, sistema };
}

function aplicarPrefijoApodo(nombreActual, nuevoPrefijo) {
  const sinCorchetes = String(nombreActual || '').replace(/^(\s*\[[^\]]*\]\s*)+/, '').trim();
  const base = sinCorchetes || String(nombreActual || '').trim();
  const pref = String(nuevoPrefijo || '').trim();
  if (!pref) return base.slice(0, 32);
  return `${pref} ${base}`.trim().slice(0, 32);
}

function dividirMensajeDiscord(texto, maxLen = 1950) {
  if (texto.length <= maxLen) return [texto];
  const lineas = texto.split('\n');
  const partes = [];
  let actual = '';
  for (const linea of lineas) {
    if ((actual + '\n' + linea).length > maxLen) {
      partes.push(actual);
      actual = linea;
    } else {
      actual = actual ? actual + '\n' + linea : linea;
    }
  }
  if (actual) partes.push(actual);
  return partes;
}

async function enviarMensajeBotACanal(channelId, contenido) {
  const cleanChannel = String(channelId || '').replace(/\D/g, '');
  if (!DISCORD_BOT_TOKEN) return { ok: false, error: 'Falta DISCORD_BOT_TOKEN en Render.' };
  if (!cleanChannel) return { ok: false, error: 'No hay ID de canal configurado.' };

  const fragmentos = dividirMensajeDiscord(String(contenido || '').trim(), 1950);
  for (const frag of fragmentos) {
    const res = await botFetch(`/channels/${cleanChannel}/messages`, 'POST', { content: frag });
    if (!res.ok) {
      const detalle = res.data?.message ? ` (${res.data.message})` : '';
      return { ok: false, error: `Discord rechazó el envío al canal ${cleanChannel} [${res.status}]${detalle}` };
    }
  }
  return { ok: true };
}

async function calcularCambioBotParaPersona(p, reglasData) {
  const { accion = 'rango', discord_id, nombre, rango_anterior, rango_nuevo, jefatura_nueva, salto = 1, con_warn = false } = p;
  const cleanId = String(discord_id || '').replace(/\D/g, '');
  const tieneIdValido = cleanId.length >= 15;
  const sys = reglasData.sistema || {};
  const pa = reglasData.porArea;

  const sepBasica = String(sys.bot_sep_basica || '').replace(/\D/g, '');
  const sepEnfermeria = String(sys.bot_sep_enfermeria || '').replace(/\D/g, '');
  const sepClinica = String(sys.bot_sep_clinica || '').replace(/\D/g, '');
  const sepCoord = String(sys.bot_sep_coordinacion || '').replace(/\D/g, '');
  const sepJefatura = String(sys.bot_sep_jefatura || '').replace(/\D/g, '');
  const sepEventuales = String(sys.bot_sep_eventuales || '').replace(/\D/g, '');
  const rolWarn = String(sys.bot_rol_warn || '').replace(/\D/g, '');
  const sepCiudadania = String(sys.bot_sep_ciudadania || '').replace(/\D/g, '');
  const rolCiudadano = String(sys.bot_rol_ciudadano || '').replace(/\D/g, '');
  const prefijoBaja = String(sys.bot_prefijo_baja || '[BAJA]').trim() || '[BAJA]';
  const rolAdminInterna = String(sys.bot_rol_admin_interna || '').replace(/\D/g, '');
  const rolCirugia = String(sys.bot_rol_escala_cirugia || '1489804255672926272').replace(/\D/g, '');
  const rolMedicina = String(sys.bot_rol_escala_medicina || '1485395813965238362').replace(/\D/g, '');
  const rolMiembroEms = String(sys.bot_rol_miembro_ems || '1485606548364464309').replace(/\D/g, '');

  let apodoActual = nombre || 'Sin Nombre';
  let rolesMiembroActual = null;

  if (tieneIdValido && botListo()) {
    const member = await obtenerMiembroServidorDiscord(cleanId);
    if (member) {
      apodoActual = member.nick || member.user?.global_name || member.user?.username || apodoActual;
      rolesMiembroActual = Array.isArray(member.roles) ? member.roles : [];
    }
  }

  // CASO 1: DESPIDO / BAJA -> Apodo [BAJA] Nombre y deja SOLO Ciudadanía + Ciudadano
  if (accion === 'despido') {
    const apodoNuevo = aplicarPrefijoApodo(apodoActual, prefijoBaja);
    const rolesFinales = [sepCiudadania, rolCiudadano].filter(Boolean);
    const finalesSet = new Set(rolesFinales);
    const rolesAgregarReales = rolesMiembroActual
      ? rolesFinales.filter(id => !rolesMiembroActual.includes(id))
      : rolesFinales;
    const rolesQuitarFinal = rolesMiembroActual
      ? rolesMiembroActual.filter(id => !finalesSet.has(id))
      : [];

    return {
      accion: 'despido',
      discord_id: cleanId || 'N/A',
      tiene_discord_valido: tieneIdValido,
      nombre,
      rango_anterior,
      rango_nuevo: 'BAJA / Ciudadano',
      salto: 1,
      con_warn: false,
      apodo_actual: apodoActual,
      apodo_nuevo: apodoNuevo,
      roles_agregar: rolesAgregarReales,
      roles_quitar: rolesQuitarFinal,
      roles_perfil_final: rolesFinales
    };
  }

  // CASO 2: SOLO WARN -> Agrega únicamente EVENTUALES + Warn (sin tocar apodo ni quitar roles)
  if (accion === 'warn') {
    const rolesWarn = [sepEventuales, rolWarn].filter(Boolean);
    const rolesAgregarReales = rolesMiembroActual
      ? rolesWarn.filter(id => !rolesMiembroActual.includes(id))
      : rolesWarn;

    return {
      accion: 'warn',
      discord_id: cleanId || 'N/A',
      tiene_discord_valido: tieneIdValido,
      nombre,
      rango_anterior,
      rango_nuevo: rango_anterior,
      salto: 1,
      con_warn: true,
      apodo_actual: apodoActual,
      apodo_nuevo: apodoActual,
      roles_agregar: rolesAgregarReales,
      roles_quitar: [],
      roles_perfil_final: rolesWarn
    };
  }

  // CASO 3: ASCENSO / DESCENSO DE RANGO
  const reglaNueva = reglasData.mapa.get(String(rango_nuevo || '').toLowerCase().trim()) || null;
  const reglaAnterior = reglasData.mapa.get(String(rango_anterior || '').toLowerCase().trim()) || null;
  const areaDestino = (reglaNueva?.area || 'basica').toLowerCase().trim();
  const rolPrincipalNuevo = String(reglaNueva?.role_id || '').replace(/\D/g, '');
  const extrasNuevos = String(reglaNueva?.roles_extra_ids || '').split(',').map(s => s.replace(/\D/g, '')).filter(Boolean);

  const apodoNuevo = reglaNueva && reglaNueva.prefijo
    ? aplicarPrefijoApodo(apodoActual, reglaNueva.prefijo)
    : apodoActual;

  const agregar = new Set();
  const candidatosQuitar = new Set();
  const addId = (id) => { if (id) agregar.add(id); };
  const delId = (id) => { if (id) candidatosQuitar.add(id); };
  const delSet = (setIds) => { setIds.forEach(id => candidatosQuitar.add(id)); };

  if (areaDestino === 'basica') {
    addId(sepBasica); addId(rolPrincipalNuevo); extrasNuevos.forEach(addId); addId(rolMiembroEms);
    delId(sepEnfermeria); delId(sepClinica); delId(sepCoord); delId(sepJefatura);
    delId(rolAdminInterna); delId(rolCirugia); delId(rolMedicina);
    delSet(pa.basica); delSet(pa.enfermeria); delSet(pa.clinica);
    delSet(pa.supervisor); delSet(pa.coordinador); delSet(pa.jefatura);
  } else if (areaDestino === 'enfermeria') {
    addId(sepEnfermeria); addId(rolPrincipalNuevo); extrasNuevos.forEach(addId); addId(rolMiembroEms);
    delId(sepBasica); delId(sepClinica); delId(sepCoord); delId(sepJefatura);
    delId(rolAdminInterna); delId(rolCirugia); delId(rolMedicina);
    delSet(pa.basica); delSet(pa.enfermeria); delSet(pa.clinica);
    delSet(pa.supervisor); delSet(pa.coordinador); delSet(pa.jefatura);
  } else if (areaDestino === 'clinica') {
    addId(sepClinica);
    if (jefatura_nueva === 'cirugia') addId(rolCirugia);
    if (jefatura_nueva === 'medicina') addId(rolMedicina);
    addId(rolPrincipalNuevo); extrasNuevos.forEach(addId); addId(rolMiembroEms);
    delId(sepBasica); delId(sepEnfermeria);
    delSet(pa.basica); delSet(pa.enfermeria); delSet(pa.clinica);
  } else if (areaDestino === 'supervisor') {
    addId(sepCoord); addId(rolPrincipalNuevo); extrasNuevos.forEach(addId); addId(rolMiembroEms);
    delId(sepBasica); delId(sepEnfermeria); delId(sepJefatura); delId(rolAdminInterna);
    delSet(pa.basica); delSet(pa.enfermeria); delSet(pa.coordinador); delSet(pa.jefatura);
  } else if (areaDestino === 'coordinador') {
    addId(sepCoord); addId(rolPrincipalNuevo); addId(rolAdminInterna); extrasNuevos.forEach(addId); addId(rolMiembroEms);
    delId(sepBasica); delId(sepEnfermeria); delId(sepJefatura);
    delSet(pa.basica); delSet(pa.enfermeria); delSet(pa.supervisor); delSet(pa.jefatura);
  } else if (areaDestino === 'jefatura') {
    addId(sepJefatura); addId(rolPrincipalNuevo); addId(sepCoord); addId(rolAdminInterna); extrasNuevos.forEach(addId); addId(rolMiembroEms);
    delId(sepBasica); delId(sepEnfermeria);
    delSet(pa.basica); delSet(pa.enfermeria); delSet(pa.supervisor); delSet(pa.coordinador); delSet(pa.jefatura);
  } else {
    addId(rolPrincipalNuevo); extrasNuevos.forEach(addId); addId(rolMiembroEms);
  }

  if (con_warn) {
    addId(sepEventuales);
    addId(rolWarn);
  }

  for (const id of agregar) candidatosQuitar.delete(id);

  let rolesQuitarFinal = [];
  const rolesPerfilFinal = [];
  const pushUnique = (id) => { if (id && !rolesPerfilFinal.includes(id)) rolesPerfilFinal.push(id); };

  if (rolesMiembroActual) {
    rolesQuitarFinal = Array.from(candidatosQuitar).filter(id => rolesMiembroActual.includes(id));
    for (const id of agregar) pushUnique(id);
    if (['supervisor', 'coordinador', 'jefatura'].includes(areaDestino)) {
      if (sepClinica && rolesMiembroActual.includes(sepClinica)) pushUnique(sepClinica);
      if (rolCirugia && rolesMiembroActual.includes(rolCirugia)) pushUnique(rolCirugia);
      if (rolMedicina && rolesMiembroActual.includes(rolMedicina)) pushUnique(rolMedicina);
      for (const rId of rolesMiembroActual) {
        if (pa.clinica.has(rId)) pushUnique(rId);
      }
    }
  } else {
    const oldRoleId = String(reglaAnterior?.role_id || '').replace(/\D/g, '');
    if (oldRoleId && candidatosQuitar.has(oldRoleId)) rolesQuitarFinal.push(oldRoleId);
    const areaAnt = (reglaAnterior?.area || '').toLowerCase();
    if (areaAnt === 'basica' && sepBasica && candidatosQuitar.has(sepBasica)) rolesQuitarFinal.push(sepBasica);
    if (areaAnt === 'enfermeria' && sepEnfermeria && candidatosQuitar.has(sepEnfermeria)) rolesQuitarFinal.push(sepEnfermeria);
    if (areaAnt === 'supervisor' && rolAdminInterna && candidatosQuitar.has(rolAdminInterna)) rolesQuitarFinal.push(rolAdminInterna);

    for (const id of agregar) pushUnique(id);
    if (['supervisor', 'coordinador', 'jefatura'].includes(areaDestino)) {
      if (sepClinica) pushUnique(sepClinica);
      if (oldRoleId && pa.clinica.has(oldRoleId)) pushUnique(oldRoleId);
    }
  }

  if (rolMiembroEms && rolesPerfilFinal.includes(rolMiembroEms)) {
    const idx = rolesPerfilFinal.indexOf(rolMiembroEms);
    rolesPerfilFinal.splice(idx, 1);
    rolesPerfilFinal.push(rolMiembroEms);
  }

  const rolesAgregarReales = rolesMiembroActual
    ? Array.from(agregar).filter(id => !rolesMiembroActual.includes(id))
    : Array.from(agregar);

  return {
    accion: 'rango',
    discord_id: cleanId || 'N/A',
    tiene_discord_valido: tieneIdValido,
    nombre,
    rango_anterior,
    rango_nuevo,
    salto,
    con_warn,
    apodo_actual: apodoActual,
    apodo_nuevo: apodoNuevo,
    roles_agregar: rolesAgregarReales,
    roles_quitar: rolesQuitarFinal,
    roles_perfil_final: rolesPerfilFinal
  };
}

async function ejecutarCambioBotIndividual(cambio) {
  if (!cambio.tiene_discord_valido) return { ok: false, motivo: 'Sin Discord ID válido' };
  if (!botListo()) return { ok: false, motivo: 'Falta DISCORD_BOT_TOKEN o DISCORD_GUILD_ID' };

  const errores = [];

  if (cambio.apodo_nuevo && cambio.apodo_nuevo !== cambio.apodo_actual) {
    const rNick = await botFetch(`/guilds/${DISCORD_GUILD_ID}/members/${cambio.discord_id}`, 'PATCH', { nick: cambio.apodo_nuevo.slice(0, 32) });
    if (!rNick.ok) errores.push(`apodo(${rNick.status})`);
  }

  for (const rId of (cambio.roles_quitar || [])) {
    const rDel = await botFetch(`/guilds/${DISCORD_GUILD_ID}/members/${cambio.discord_id}/roles/${rId}`, 'DELETE');
    if (!rDel.ok && rDel.status !== 404) errores.push(`quitar(${rDel.status})`);
  }

  for (const rId of (cambio.roles_agregar || [])) {
    const rAdd = await botFetch(`/guilds/${DISCORD_GUILD_ID}/members/${cambio.discord_id}/roles/${rId}`, 'PUT');
    if (!rAdd.ok) errores.push(`poner(${rAdd.status})`);
  }

  if (cambio.apodo_nuevo && cambio.apodo_nuevo !== cambio.apodo_actual) {
    await db.execute({
      sql: "UPDATE usuarios SET discord_nick = ? WHERE discord_id = ?",
      args: [cambio.apodo_nuevo, cambio.discord_id]
    }).catch(() => {});
  }

  return errores.length ? { ok: false, motivo: errores.join(', ') } : { ok: true, motivo: 'OK' };
}

// =========================================================================
// SOCKET.IO Y UTILIDADES
// =========================================================================

const onlineSockets = new Map();
io.on('connection', (socket) => {
  socket.on('user_connected', (userData) => {
    if (userData && userData.id) {
      onlineSockets.set(socket.id, {
        id: Number(userData.id),
        nombre: userData.discord_nick || userData.nombre,
        usuario: userData.usuario,
        rango: userData.rango,
        rol: userData.rol
      });
      emitirUsuariosOnline();
    }
  });
  socket.on('disconnect', () => {
    if (onlineSockets.has(socket.id)) {
      onlineSockets.delete(socket.id);
      emitirUsuariosOnline();
    }
  });
});

function emitirUsuariosOnline() {
  const unicos = new Map();
  for (const u of onlineSockets.values()) unicos.set(u.id, u);
  io.emit('online_users_update', Array.from(unicos.values()));
}

function notificar(evento, data = {}) {
  io.emit('db_update', { evento, ...data });
}

function parsearHorasServer(str) {
  if (!str) return 0;
  const limpio = String(str).toUpperCase().replace('HRS', '').replace('HR', '').trim();
  const partes = limpio.split(':');
  const h = parseFloat(partes[0]) || 0;
  const m = partes[1] ? (parseFloat(partes[1]) || 0) / 60 : 0;
  return Math.max(0, h + m);
}

function obtenerPermisosAutoPorCargo(rango) {
  const r = (rango || '').toLowerCase();
  if (r.includes('cirug')) return 'cirugia,censo';
  if (r.includes('medicin')) return 'medicina,censo';
  if (r.includes('enferm')) return 'enfermeria,censo';
  if (r.includes('formac')) return 'formaciones,censo';
  if (r.includes('coordinador')) return 'coordinacion,cirugia,medicina,enfermeria,censo';
  if (r.includes('supervisor')) return 'coordinacion';
  if (r.includes('subdirectora') || r.includes('director (admin)')) return 'cirugia,medicina,enfermeria,formaciones,coordinacion,pagos,censo,despidos,botconfig';
  return '';
}

async function sincronizarRangoYPermisosUsuario(nombre, discordId, nuevoRango) {
  const permisosAuto = obtenerPermisosAutoPorCargo(nuevoRango);
  const nuevoRol = (nuevoRango === 'Subdirectora' || nuevoRango === 'Director (Admin)') ? 'admin' : null;
  const userCheck = await db.execute({
    sql: "SELECT id, permisos_custom, rol FROM usuarios WHERE LOWER(TRIM(nombre)) = LOWER(TRIM(?)) OR (discord_id != 'N/A' AND discord_id != '' AND discord_id = ?)",
    args: [(nombre || '').trim(), (discordId || '').trim()]
  });

  if (userCheck.rows && userCheck.rows.length > 0) {
    for (const u of userCheck.rows) {
      const actuales = (u.permisos_custom || '').split(',').map(s => s.trim()).filter(Boolean);
      const nuevos = permisosAuto.split(',').map(s => s.trim()).filter(Boolean);
      const combinados = Array.from(new Set([...actuales, ...nuevos])).join(',');

      await db.execute({
        sql: "UPDATE usuarios SET rango = ?, rol = COALESCE(?, rol), permisos_custom = ? WHERE id = ?",
        args: [nuevoRango, nuevoRol, combinados, u.id]
      });
      notificar('usuario_modificado', { usuario_id: Number(u.id), rango: nuevoRango, rol: nuevoRol || u.rol, permisos_custom: combinados });
    }
  }
}

async function registrarPagoSinDuplicar(personal, rango, concepto, cantidad, hoy, registradoPor) {
  const check = await db.execute({
    sql: "SELECT id FROM registro_pagos WHERE LOWER(TRIM(personal)) = LOWER(TRIM(?)) AND concepto = ? AND estado = 'Pendiente' AND fecha_pago = ?",
    args: [personal.trim(), concepto.trim(), hoy]
  });
  if (check.rows && check.rows.length > 0) {
    await db.execute({ sql: "UPDATE registro_pagos SET cantidad = ?, rango = ? WHERE id = ?", args: [cantidad, rango || 'Personal EMS', check.rows[0].id] });
  } else {
    await db.execute({
      sql: "INSERT INTO registro_pagos (personal, rango, concepto, cantidad, estado, pagado_por, fecha_pago, registrado_por) VALUES (?, ?, ?, ?, 'Pendiente', 'Pendiente', ?, ?)",
      args: [personal.trim(), rango || 'Personal EMS', concepto.trim(), cantidad, hoy, registradoPor || 'Sistema Automático']
    });
  }
}

async function sumarInstruccionFormador(nombreFormador) {
  if (!nombreFormador) return;
  const clean = nombreFormador.trim();
  const check = await db.execute({ sql: "SELECT id, instrucciones_hechas FROM registro_formaciones WHERE LOWER(TRIM(instructor)) = LOWER(?)", args: [clean] });
  if (check.rows && check.rows.length > 0) {
    const nuevas = Number(check.rows[0].instrucciones_hechas || 0) + 1;
    await db.execute({ sql: "UPDATE registro_formaciones SET instrucciones_hechas = ?, total_pago = ? WHERE id = ?", args: [nuevas, nuevas * 50000, check.rows[0].id] });
  } else {
    await db.execute({
      sql: "INSERT INTO registro_formaciones (instructor, rango, instrucciones_hechas, instrucciones_totales, total_pago, notas, actualizado_por) VALUES (?, 'Formador', 1, 0, 50000, 'Ingreso de aspirante', ?)",
      args: [clean, clean]
    });
  }
}

// =========================================================================
// LOGIN CON DISCORD OAUTH2
// =========================================================================

function getRedirectUri(req) {
  return DISCORD_REDIRECT_URI || `${req.protocol}://${req.get('host')}/auth/discord/callback`;
}

app.get('/auth/discord', (req, res) => {
  if (!DISCORD_CLIENT_ID || !DISCORD_CLIENT_SECRET) {
    return res.redirect('/?auth_error=' + encodeURIComponent('Faltan DISCORD_CLIENT_ID y DISCORD_CLIENT_SECRET en Render.'));
  }
  const params = new URLSearchParams({
    client_id: DISCORD_CLIENT_ID,
    redirect_uri: getRedirectUri(req),
    response_type: 'code',
    scope: 'identify'
  });
  res.redirect(`https://discord.com/oauth2/authorize?${params.toString()}`);
});

app.get('/auth/discord/callback', async (req, res) => {
  try {
    const code = req.query.code;
    if (!code) return res.redirect('/?auth_error=' + encodeURIComponent('Inicio con Discord cancelado.'));

    const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: DISCORD_CLIENT_ID,
        client_secret: DISCORD_CLIENT_SECRET,
        grant_type: 'authorization_code',
        code: String(code),
        redirect_uri: getRedirectUri(req)
      })
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      return res.redirect('/?auth_error=' + encodeURIComponent('Error validando código con Discord.'));
    }

    const meRes = await fetch('https://discord.com/api/users/@me', { headers: { Authorization: `Bearer ${tokenData.access_token}` } });
    const dUser = await meRes.json();
    if (!meRes.ok || !dUser.id) return res.redirect('/?auth_error=' + encodeURIComponent('No se pudo leer tu perfil de Discord.'));

    const discordId = String(dUser.id).replace(/\D/g, '');
    const username = dUser.username || `discord_${discordId.slice(-4)}`;
    const avatarUrl = dUser.avatar ? `https://cdn.discordapp.com/avatars/${discordId}/${dUser.avatar}.png?size=128` : '';

    const guildMember = await obtenerMiembroServidorDiscord(discordId);
    const nombreServidor = (guildMember && (guildMember.nick || guildMember.user?.global_name)) || dUser.global_name || username;

    const existing = await db.execute({ sql: "SELECT * FROM usuarios WHERE discord_id = ? OR usuario = ?", args: [discordId, username.toLowerCase()] });
    let userId;
    const hoy = new Date().toISOString().split('T')[0];

    if (existing.rows && existing.rows.length > 0) {
      const row = existing.rows[0];
      userId = Number(row.id);
      const isOwner = OWNER_DISCORD_IDS.has(discordId) || row.rol === 'admin';
      const rangoFinal = isOwner && row.rango === 'Sin Rango (Pendiente)' ? 'Director (Admin)' : row.rango;
      const rolFinal = isOwner ? 'admin' : row.rol;
      const permFinal = isOwner ? 'cirugia,medicina,enfermeria,formaciones,coordinacion,pagos,censo,despidos,botconfig' : (row.permisos_custom || obtenerPermisosAutoPorCargo(rangoFinal));

      await db.execute({
        sql: "UPDATE usuarios SET discord_id = ?, discord_username = ?, discord_nick = ?, avatar_url = ?, nombre = ?, rango = ?, rol = ?, permisos_custom = ? WHERE id = ?",
        args: [discordId, username, nombreServidor, avatarUrl, nombreServidor, rangoFinal, rolFinal, permFinal, userId]
      });
    } else {
      const countRes = await db.execute("SELECT COUNT(*) as total FROM usuarios");
      const esPrimero = Number(countRes.rows[0].total) === 0 || OWNER_DISCORD_IDS.has(discordId);
      const rangoInicial = esPrimero ? 'Director (Admin)' : 'Sin Rango (Pendiente)';
      const rolInicial = esPrimero ? 'admin' : 'empleado';
      const permInicial = esPrimero ? 'cirugia,medicina,enfermeria,formaciones,coordinacion,pagos,censo,despidos,botconfig' : '';

      const ins = await db.execute({
        sql: "INSERT INTO usuarios (discord_id, discord_username, discord_nick, avatar_url, nombre, usuario, password, rango, rol, permisos_custom, fecha_ingreso) VALUES (?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?)",
        args: [discordId, username, nombreServidor, avatarUrl, nombreServidor, username.toLowerCase(), rangoInicial, rolInicial, permInicial, hoy]
      });
      userId = Number(ins.lastInsertRowid);
      notificar('nuevo_usuario');
    }

    const jwtToken = jwt.sign({ id: userId }, JWT_SECRET, { expiresIn: '7d' });
    res.redirect(`/?token=${encodeURIComponent(jwtToken)}`);
  } catch (err) {
    res.redirect('/?auth_error=' + encodeURIComponent(`Error al iniciar sesión con Discord: ${err.message}`));
  }
});

app.get('/api/auth/discord/me', async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) return res.status(401).json({ error: 'Token requerido' });
    const decoded = jwt.verify(authHeader.split(' ')[1], JWT_SECRET);
    const result = await db.execute({
      sql: "SELECT id, discord_id, discord_username, discord_nick, avatar_url, nombre, usuario, COALESCE(rango, 'Sin Rango (Pendiente)') as rango, COALESCE(rol, 'empleado') as rol, COALESCE(permisos_custom, '') as permisos_custom, fecha_ingreso FROM usuarios WHERE id = ?",
      args: [decoded.id]
    });
    if (!result.rows || !result.rows.length) return res.status(404).json({ error: 'Perfil no encontrado' });

    const u = result.rows[0];
    const member = await obtenerMiembroServidorDiscord(u.discord_id);
    if (member && (member.nick || member.user?.global_name)) {
      const nickActual = member.nick || member.user.global_name;
      if (nickActual !== u.discord_nick) {
        await db.execute({ sql: "UPDATE usuarios SET discord_nick = ?, nombre = ? WHERE id = ?", args: [nickActual, nickActual, u.id] });
        u.discord_nick = nickActual;
        u.nombre = nickActual;
      }
    }
    res.json({ user: u });
  } catch {
    res.status(401).json({ error: 'Sesión inválida' });
  }
});

// =========================================================================
// API DEL BOT: SEPARADORES, WARN, BAJA, CANALES, CATÁLOGO Y MENSAJES
// =========================================================================

app.get('/api/bot/config', async (req, res) => {
  try {
    const [catRes, regRes, sistema] = await Promise.all([
      db.execute("SELECT * FROM discord_roles_catalogo ORDER BY id ASC"),
      db.execute("SELECT * FROM config_ascensos_bot ORDER BY orden ASC, rango ASC"),
      cargarConfigSistema()
    ]);
    res.json({ catalogo: catRes.rows || [], reglas: regRes.rows || [], sistema });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/bot/sistema', async (req, res) => {
  const numericas = [
    'bot_canal_pruebas', 'bot_canal_oficial', 'bot_canal_direccion',
    'bot_sep_basica', 'bot_sep_enfermeria', 'bot_sep_clinica',
    'bot_sep_coordinacion', 'bot_sep_jefatura',
    'bot_sep_eventuales', 'bot_rol_warn',
    'bot_sep_ciudadania', 'bot_rol_ciudadano',
    'bot_rol_admin_interna', 'bot_rol_escala_cirugia',
    'bot_rol_escala_medicina', 'bot_rol_miembro_ems'
  ];
  try {
    for (const k of numericas) {
      if (req.body[k] !== undefined) {
        const val = String(req.body[k] || '').replace(/\D/g, '');
        await db.execute({ sql: "INSERT OR REPLACE INTO configuracion_sistema (clave, valor) VALUES (?, ?)", args: [k, val] });
      }
    }
    if (req.body.bot_prefijo_baja !== undefined) {
      const prefBaja = String(req.body.bot_prefijo_baja || '[BAJA]').trim().slice(0, 16) || '[BAJA]';
      await db.execute({ sql: "INSERT OR REPLACE INTO configuracion_sistema (clave, valor) VALUES ('bot_prefijo_baja', ?)", args: [prefBaja] });
    }
    notificar('bot_config_actualizada');
    res.json({ message: "Configuración del bot guardada correctamente." });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/bot/catalogo', async (req, res) => {
  const nombre = String(req.body.nombre || '').trim();
  const role_id = String(req.body.role_id || '').replace(/\D/g, '');
  const color = String(req.body.color || '#f472b6').trim();
  const categoria = String(req.body.categoria || 'rango').trim();
  if (!nombre || !role_id) return res.status(400).json({ error: "Nombre e ID de rol son obligatorios." });
  try {
    await db.execute({
      sql: "INSERT INTO discord_roles_catalogo (nombre, role_id, color, categoria) VALUES (?, ?, ?, ?)",
      args: [nombre, role_id, color, categoria]
    });
    notificar('bot_config_actualizada');
    res.json({ message: "Rol agregado al catálogo." });
  } catch {
    res.status(400).json({ error: "Ese ID de rol ya existe en el catálogo." });
  }
});

app.delete('/api/bot/catalogo/:id', async (req, res) => {
  await db.execute({ sql: "DELETE FROM discord_roles_catalogo WHERE id = ?", args: [req.params.id] });
  notificar('bot_config_actualizada');
  res.json({ message: "Rol eliminado del catálogo." });
});

app.put('/api/bot/reglas/:rango', async (req, res) => {
  const rango = decodeURIComponent(req.params.rango || '').trim();
  const area = String(req.body.area || 'basica').trim();
  const prefijo = String(req.body.prefijo || '').trim();
  const role_id = String(req.body.role_id || '').replace(/\D/g, '');
  const roles_extra_ids = String(req.body.roles_extra_ids || '').split(',').map(s => s.replace(/\D/g, '')).filter(Boolean).join(',');
  const orden = Number(req.body.orden || 15);
  if (!rango) return res.status(400).json({ error: "Rango requerido." });
  try {
    await db.execute({
      sql: `INSERT INTO config_ascensos_bot (rango, prefijo, role_id, roles_extra_ids, orden, area)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(rango) DO UPDATE SET prefijo = excluded.prefijo, role_id = excluded.role_id, roles_extra_ids = excluded.roles_extra_ids, area = excluded.area`,
      args: [rango, prefijo, role_id, roles_extra_ids, orden, area]
    });
    notificar('bot_config_actualizada');
    res.json({ message: "Regla actualizada." });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/bot/enviar-mensaje', async (req, res) => {
  const { contenido, tipo } = req.body;
  if (!contenido || !String(contenido).trim()) return res.status(400).json({ error: "El mensaje está vacío." });

  try {
    const sys = await cargarConfigSistema();
    const channelId = tipo === 'pruebas' ? sys.bot_canal_pruebas : sys.bot_canal_oficial;
    if (!channelId) {
      return res.status(400).json({
        error: tipo === 'pruebas'
          ? "Configura primero el ID del Canal de Pruebas en Panel Cuentas."
          : "Configura primero el ID del Canal Oficial en Panel Cuentas."
      });
    }
    const envRes = await enviarMensajeBotACanal(channelId, contenido);
    if (!envRes.ok) return res.status(500).json({ error: envRes.error });

    res.json({
      message: tipo === 'pruebas'
        ? "🧪 Mensaje enviado al Canal de Pruebas mediante el Bot."
        : "🚀 Mensaje publicado en el Canal Oficial mediante el Bot."
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// =========================================================================
// CIERRE SEMANAL + PREVIEW DE CAMBIOS DEL BOT + APLICAR CAMBIOS
// =========================================================================

async function construirDatosCierreSemanal() {
  const [todosRes, coordRes, controlRes] = await Promise.all([
    db.execute("SELECT * FROM registro_ascensos WHERE jefatura IN ('enfermeria', 'cirugia', 'medicina')"),
    db.execute("SELECT id, discord_id, supervisor, rango, rango_postular, horas_semana, estado, desempeno, nombre_png, nombre_pdf FROM registro_coordinacion"),
    db.execute("SELECT * FROM control_tablas_listas")
  ]);

  const todos = todosRes.rows || [];
  const listaCoord = coordRes.rows || [];
  const controles = controlRes.rows || [];
  const hoy = new Date().toISOString().split('T')[0];

  const emsManual = { enfermeria: null, medicina: null, cirugia: null };
  for (const c of controles) {
    if (['enfermeria', 'medicina', 'cirugia'].includes(c.jefatura) && c.ems_semana_nombre && c.ems_semana_nombre.trim() !== '') {
      emsManual[c.jefatura] = { nombre: c.ems_semana_nombre, discord_id: c.ems_semana_discord || 'N/A', horas: c.ems_semana_horas || 'Destacado', rango: 'EMS de la Semana' };
    }
  }

  const reporte = {
    fecha: hoy, expulsados: [], inactividad: [], descensos: [],
    ascensosOperativa: { "Auxiliar de Enfermería": [], "Enfermero": [], "Enfermero/a General": [], "Enfermero/a Especialista": [] },
    ascensosMedica: { "Estudiante": [], "Estudiante (En Espera)": [], "Interno/a": [], "Residente": [], "Subespecialista": [], "Especialista": [] },
    ascensosEspeciales: [], emsSemana: emsManual, bonos50k: [], bonos100k: []
  };

  const cambiosBotPendientes = [];
  const activos = [];

  for (const item of todos) {
    const h = parsearHorasServer(item.horas_semana);
    if (item.faltas === 'DESPIDO') {
      reporte.expulsados.push({ id: item.id, nombre: item.nombre, discord_id: item.discord_id, rango_anterior: item.rango_actual, jefatura: item.jefatura, descripcion: item.descripcion });
      cambiosBotPendientes.push({
        accion: 'despido',
        discord_id: item.discord_id,
        nombre: item.nombre,
        rango_anterior: item.rango_actual,
        rango_nuevo: 'BAJA / Ciudadano',
        jefatura_nueva: '',
        salto: 1
      });
      continue;
    }
    if (item.faltas === 'WARN') {
      reporte.inactividad.push({
        nombre: item.nombre,
        discord_id: item.discord_id,
        rango_actual: item.rango_actual,
        horas: item.horas_semana || '00:00 HRS',
        motivo: `WARN (${item.fecha_warn || hoy})`
      });
    }
    activos.push(item);
    if (h >= 50) reporte.bonos100k.push({ nombre: item.nombre, discord_id: item.discord_id, horas: item.horas_semana, rango: item.rango_actual, monto: 100000 });
    else if (h >= 25) reporte.bonos50k.push({ nombre: item.nombre, discord_id: item.discord_id, horas: item.horas_semana, rango: item.rango_actual, monto: 50000 });
  }

  for (const c of listaCoord) {
    const hCoord = parsearHorasServer(c.horas_semana);
    if (hCoord >= 50) reporte.bonos100k.push({ nombre: c.supervisor, discord_id: c.discord_id, horas: c.horas_semana, rango: c.rango || 'Supervisor', monto: 100000 });
    else if (hCoord >= 25) reporte.bonos50k.push({ nombre: c.supervisor, discord_id: c.discord_id, horas: c.horas_semana, rango: c.rango || 'Supervisor', monto: 50000 });
  }

  const operacionesAscensos = [];
  for (const item of activos) {
    const postular = (item.rango_postular || item.rango_actual || '').trim();
    const tieneWarn = item.faltas === 'WARN';
    let nuevaJefatura = item.jefatura;
    let nuevoRangoActual = postular;
    let nuevoExamen = item.examen;

    if (CARGOS_JEFATURA_LISTA.some(cargo => postular.toLowerCase() === cargo.toLowerCase())) {
      reporte.ascensosEspeciales.push({ nombre: item.nombre, discord_id: item.discord_id, rango_anterior: item.rango_actual, rango_nuevo: postular, salto: 1 });
      cambiosBotPendientes.push({ accion: 'rango', discord_id: item.discord_id, nombre: item.nombre, rango_anterior: item.rango_actual, rango_nuevo: postular, jefatura_nueva: '', salto: 1, con_warn: tieneWarn });
      operacionesAscensos.push({ tipo: 'a_jefatura', item, postular });
      continue;
    }

    if (postular === 'Supervisor' || postular === 'Coordinador' || postular.includes('Supervisor') || postular.includes('Coordinador')) {
      const rangoCoordFinal = postular.includes('Coordinador') ? 'Coordinador' : 'Supervisor';
      reporte.ascensosEspeciales.push({ nombre: item.nombre, discord_id: item.discord_id, rango_anterior: item.rango_actual, rango_nuevo: rangoCoordFinal, salto: 1 });
      cambiosBotPendientes.push({ accion: 'rango', discord_id: item.discord_id, nombre: item.nombre, rango_anterior: item.rango_actual, rango_nuevo: rangoCoordFinal, jefatura_nueva: '', salto: 1, con_warn: tieneWarn });
      operacionesAscensos.push({ tipo: 'a_coordinacion', item, rangoCoordFinal });
      continue;
    }

    const veniaDeEnfermeria = item.jefatura === 'enfermeria';
    if (postular.includes('(Cirugía)')) { nuevaJefatura = 'cirugia'; nuevoRangoActual = postular.replace(' (Cirugía)', '').replace(' (Doble)', '').trim(); nuevoExamen = 'NO APLICA'; }
    else if (postular.includes('(Medicina)')) { nuevaJefatura = 'medicina'; nuevoRangoActual = postular.replace(' (Medicina)', '').replace(' (Doble)', '').trim(); nuevoExamen = 'NO APLICA'; }
    else if (postular.includes('(Bajar)')) { nuevaJefatura = 'enfermeria'; nuevoRangoActual = postular.replace(' (Bajar)', '').trim(); }
    else if (postular.includes('(En Espera)')) { nuevaJefatura = 'enfermeria'; nuevoRangoActual = postular.replace(' (En Espera)', '').trim(); nuevoExamen = 'PENDIENTE'; }

    const pesoAnt = JERARQUIA_SERVER[item.rango_actual] || 0;
    const pesoNuevo = JERARQUIA_SERVER[nuevoRangoActual] || 0;
    const salto = Math.max(1, Math.round(pesoNuevo - pesoAnt));
    let huboCambioRango = false;

    if (pesoNuevo < pesoAnt || postular.includes('(Bajar)')) {
      huboCambioRango = true;
      reporte.descensos.push({ nombre: item.nombre, discord_id: item.discord_id, rango_anterior: item.rango_actual, rango_nuevo: nuevoRangoActual, salto: 1 });
      cambiosBotPendientes.push({ accion: 'rango', discord_id: item.discord_id, nombre: item.nombre, rango_anterior: item.rango_actual, rango_nuevo: nuevoRangoActual, jefatura_nueva: nuevaJefatura, salto: 1, con_warn: tieneWarn });
    } else if (pesoNuevo > pesoAnt || (veniaDeEnfermeria && nuevaJefatura !== 'enfermeria')) {
      huboCambioRango = true;
      const info = { nombre: item.nombre, discord_id: item.discord_id, rango_anterior: item.rango_actual, rango_nuevo: nuevoRangoActual, jefatura_nueva: nuevaJefatura, salto };
      if (nuevoRangoActual === 'Estudiante' && nuevaJefatura === 'enfermeria') reporte.ascensosMedica["Estudiante (En Espera)"].push(info);
      else if (reporte.ascensosOperativa[nuevoRangoActual]) reporte.ascensosOperativa[nuevoRangoActual].push(info);
      else if (reporte.ascensosMedica[nuevoRangoActual]) reporte.ascensosMedica[nuevoRangoActual].push(info);
      else reporte.ascensosEspeciales.push(info);

      cambiosBotPendientes.push({ accion: 'rango', discord_id: item.discord_id, nombre: item.nombre, rango_anterior: item.rango_actual, rango_nuevo: nuevoRangoActual, jefatura_nueva: nuevaJefatura, salto, con_warn: tieneWarn });
    }

    if (tieneWarn && !huboCambioRango) {
      cambiosBotPendientes.push({
        accion: 'warn',
        discord_id: item.discord_id,
        nombre: item.nombre,
        rango_anterior: item.rango_actual,
        rango_nuevo: item.rango_actual,
        jefatura_nueva: item.jefatura,
        salto: 1
      });
    }

    operacionesAscensos.push({ tipo: 'regular', item, nuevoRangoActual, nuevaJefatura, nuevoExamen });
  }

  for (const c of listaCoord) {
    const rActual = (c.rango || 'Supervisor').trim();
    const rPostular = (c.rango_postular || rActual).trim();
    if (rPostular !== rActual) {
      reporte.ascensosEspeciales.push({ nombre: c.supervisor, discord_id: c.discord_id, rango_anterior: rActual, rango_nuevo: rPostular, salto: 1 });
      cambiosBotPendientes.push({ accion: 'rango', discord_id: c.discord_id, nombre: c.supervisor, rango_anterior: rActual, rango_nuevo: rPostular, jefatura_nueva: '', salto: 1 });
    }
  }

  return { reporte, operacionesAscensos, listaCoord, cambiosBotPendientes, hoy };
}

app.get('/api/bot/preview-cambios', async (req, res) => {
  try {
    const [{ cambiosBotPendientes }, reglasData] = await Promise.all([
      construirDatosCierreSemanal(),
      cargarMapaReglasBot()
    ]);
    const cambios = await Promise.all(
      cambiosBotPendientes.map(p => calcularCambioBotParaPersona(p, reglasData))
    );
    res.json({ botActivo: botListo(), cambios });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/ascensos/simular-cierre', async (req, res) => {
  try {
    const { reporte } = await construirDatosCierreSemanal();
    res.json({ reporte });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/ascensos/ultimo-reporte', async (req, res) => {
  try {
    const r = await db.execute("SELECT reporte_json, fecha, updated_at FROM historial_reportes WHERE id = 1");
    if (!r.rows?.length) return res.status(404).json({ error: "Sin reporte previo." });
    res.json({ reporte: JSON.parse(r.rows[0].reporte_json), fecha: r.rows[0].fecha, updated_at: r.rows[0].updated_at });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/ascensos/aplicar-todos-global', async (req, res) => {
  try {
    const aplicarBot = Boolean(req.body?.aplicarBot);
    const publicarMensaje = Boolean(req.body?.publicarMensaje);
    const contenidoMensaje = String(req.body?.contenidoMensaje || '').trim();

    const [{ reporte, operacionesAscensos, listaCoord, cambiosBotPendientes, hoy }, reglasData] = await Promise.all([
      construirDatosCierreSemanal(),
      cargarMapaReglasBot()
    ]);

    let botOk = 0;
    const fallosBot = [];
    if (aplicarBot && botListo() && cambiosBotPendientes.length > 0) {
      for (const p of cambiosBotPendientes) {
        const cambio = await calcularCambioBotParaPersona(p, reglasData);
        const rBot = await ejecutarCambioBotIndividual(cambio);
        if (rBot.ok) botOk++;
        else fallosBot.push(`${p.nombre}: ${rBot.motivo}`);
      }
    }

    for (const exp of reporte.expulsados) {
      await db.execute({
        sql: "INSERT INTO historial_despidos (discord_id, nombre, rango_anterior, jefatura, fecha_despido, motivo, registrado_por) VALUES (?, ?, ?, ?, ?, ?, 'Cierre Semanal')",
        args: [exp.discord_id || 'N/A', exp.nombre, exp.rango_anterior, exp.jefatura, hoy, exp.descripcion?.trim() || 'Expulsión en Cierre Semanal']
      });
    }
    await db.execute("DELETE FROM registro_ascensos WHERE faltas = 'DESPIDO' AND jefatura IN ('enfermeria', 'cirugia', 'medicina')");

    let aplicados = 0;
    for (const op of operacionesAscensos) {
      const item = op.item;
      if (op.tipo === 'a_jefatura') {
        await sincronizarRangoYPermisosUsuario(item.nombre, item.discord_id, op.postular);
        await db.execute({ sql: "DELETE FROM registro_ascensos WHERE id = ?", args: [item.id] });
        aplicados++;
      } else if (op.tipo === 'a_coordinacion') {
        const ex = await db.execute({ sql: "SELECT id FROM registro_coordinacion WHERE LOWER(TRIM(supervisor)) = LOWER(TRIM(?))", args: [item.nombre] });
        if (ex.rows?.length) {
          await db.execute({ sql: "UPDATE registro_coordinacion SET rango = ?, rango_postular = ?, discord_id = ?, horas_semana = '00:00 HRS' WHERE id = ?", args: [op.rangoCoordFinal, op.rangoCoordFinal, item.discord_id || 'N/A', ex.rows[0].id] });
        } else {
          await db.execute({ sql: "INSERT INTO registro_coordinacion (discord_id, supervisor, rango, rango_postular, horas_semana, estado, desempeno, actualizado_por) VALUES (?, ?, ?, ?, '00:00 HRS', 'Activo', 'Excelente', 'Cierre Semanal')", args: [item.discord_id || 'N/A', item.nombre, op.rangoCoordFinal, op.rangoCoordFinal] });
        }
        await sincronizarRangoYPermisosUsuario(item.nombre, item.discord_id, op.rangoCoordFinal);
        await db.execute({ sql: "DELETE FROM registro_ascensos WHERE id = ?", args: [item.id] });
        aplicados++;
      } else {
        await db.execute({
          sql: "UPDATE registro_ascensos SET rango_actual = ?, rango_postular = ?, rango_propuesto = ?, jefatura = ?, examen = ?, horas_semana = '00:00 HRS' WHERE id = ?",
          args: [op.nuevoRangoActual, op.nuevoRangoActual, op.nuevoRangoActual, op.nuevaJefatura, op.nuevoExamen, item.id]
        });
        aplicados++;
      }
    }

    for (const c of listaCoord) {
      const rActual = (c.rango || 'Supervisor').trim();
      const rPostular = (c.rango_postular || rActual).trim();
      if (rPostular !== rActual) {
        await sincronizarRangoYPermisosUsuario(c.supervisor, c.discord_id, rPostular);
        if (CARGOS_JEFATURA_LISTA.some(cargo => rPostular.toLowerCase() === cargo.toLowerCase())) {
          await db.execute({ sql: "DELETE FROM registro_coordinacion WHERE id = ?", args: [c.id] });
          continue;
        }
      }
      await db.execute({
        sql: "UPDATE registro_coordinacion SET rango = ?, rango_postular = ?, horas_semana = '00:00 HRS', png_feedback = '', nombre_png = '', pdf_feedback = '', nombre_pdf = '', feedback_semanal = '' WHERE id = ?",
        args: [rPostular, rPostular, c.id]
      });
    }

    await db.execute("UPDATE registro_formaciones SET instrucciones_totales = COALESCE(instrucciones_totales, 0) + COALESCE(instrucciones_hechas, 0), instrucciones_hechas = 0, total_pago = 0");
    await db.execute("UPDATE usuarios SET horas_semana = '00:00 HRS'");
    await db.execute("UPDATE control_tablas_listas SET esta_lista = 0, fecha_hora_mexico = '', marcado_por = '', ems_semana_nombre = '', ems_semana_discord = '', ems_semana_horas = ''");
    await db.execute({ sql: "INSERT OR REPLACE INTO historial_reportes (id, reporte_json, fecha, updated_at) VALUES (1, ?, ?, CURRENT_TIMESTAMP)", args: [JSON.stringify(reporte), hoy] });

    let notaMensaje = '';
    if (publicarMensaje && contenidoMensaje) {
      const canalOficial = reglasData.sistema?.bot_canal_oficial || '';
      if (canalOficial) {
        const env = await enviarMensajeBotACanal(canalOficial, contenidoMensaje);
        notaMensaje = env.ok ? ' · Mensaje publicado en el Canal Oficial.' : ` · Aviso mensaje: ${env.error}`;
      } else {
        notaMensaje = ' · Sin ID de Canal Oficial configurado (mensaje no publicado).';
      }
    }

    notificar('ascensos_actualizados');
    notificar('coordinacion_actualizada');
    notificar('formaciones_actualizadas');
    notificar('tablas_listas_actualizadas');
    notificar('despidos_actualizados');

    const extraBot = aplicarBot
      ? ` · Bot actualizó ${botOk}/${cambiosBotPendientes.length} perfiles${fallosBot.length ? ` (fallos: ${fallosBot.slice(0, 3).join(' | ')})` : ''}.`
      : '';
    res.json({ message: `Cambios aplicados (${aplicados} evaluados)${extraBot}${notaMensaje}`, reporte });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// =========================================================================
// CUENTAS Y CRUD GENERAL
// =========================================================================

app.get('/api/usuarios', async (req, res) => {
  try {
    const result = await db.execute("SELECT id, discord_id, discord_username, discord_nick, avatar_url, nombre, usuario, COALESCE(rango, 'Sin Rango (Pendiente)') as rango, COALESCE(rol, 'empleado') as rol, COALESCE(permisos_custom, '') as permisos_custom, fecha_ingreso, horas_semana FROM usuarios ORDER BY id ASC");
    res.json(result.rows || []);
  } catch { res.json([]); }
});

app.put('/api/usuarios/:id', async (req, res) => {
  const { rango, rango_actual, rol, permisos_custom, discord_id, horas_semana, fecha_ingreso, nombre, discord_nick } = req.body;
  const rangoFinal = rango || rango_actual || null;
  const discordLimpio = discord_id !== undefined && discord_id !== null ? String(discord_id).replace(/[^0-9]/g, '') : null;
  const permisosStr = permisos_custom !== undefined ? (Array.isArray(permisos_custom) ? permisos_custom.join(',') : String(permisos_custom)) : null;
  const apodoFinal = discord_nick !== undefined ? String(discord_nick).trim() : (nombre !== undefined ? String(nombre).trim() : null);

  try {
    await db.execute({
      sql: `UPDATE usuarios SET rango = COALESCE(?, rango), rol = COALESCE(?, rol), permisos_custom = COALESCE(?, permisos_custom), discord_id = COALESCE(?, discord_id), horas_semana = COALESCE(?, horas_semana), fecha_ingreso = COALESCE(?, fecha_ingreso), nombre = COALESCE(?, nombre), discord_nick = COALESCE(?, discord_nick) WHERE id = ?`,
      args: [rangoFinal, rol || null, permisosStr, discordLimpio, horas_semana ?? null, fecha_ingreso || null, apodoFinal, apodoFinal, req.params.id]
    });
    notificar('usuario_modificado', { usuario_id: Number(req.params.id), rango: rangoFinal, rol, permisos_custom: permisosStr });
    res.json({ message: "Perfil web guardado." });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/usuarios/:id', async (req, res) => {
  await db.execute({ sql: "DELETE FROM usuarios WHERE id = ?", args: [req.params.id] });
  notificar('usuario_eliminado', { usuario_id: Number(req.params.id) });
  res.json({ message: "Usuario eliminado." });
});

app.get('/api/ascensos', async (req, res) => {
  try { res.json((await db.execute("SELECT * FROM registro_ascensos ORDER BY id DESC")).rows || []); } catch { res.json([]); }
});

app.post('/api/ascensos', async (req, res) => {
  const { jefatura, discord_id, nombre, fecha_ingreso, actualizado_por, es_aspirante_formacion } = req.body;
  if (!jefatura || !nombre) return res.status(400).json({ error: "Faltan datos." });
  const rangoBase = jefatura === 'enfermeria' ? 'Celador/a' : 'Estudiante';
  try {
    await db.execute({
      sql: "INSERT INTO registro_ascensos (jefatura, discord_id, nombre_ems, nombre, rango_actual, rango_postular, rango_propuesto, faltas, fecha_warn, horas_semana, examen, estado, descripcion, fecha_ingreso, actualizado_por) VALUES (?, ?, ?, ?, ?, ?, ?, 'NINGUNA', '', '', 'NO APLICA', 'Activo', ?, ?, ?)",
      args: [jefatura, (discord_id || '').replace(/[^0-9]/g, '') || 'N/A', nombre.trim(), nombre.trim(), rangoBase, rangoBase, rangoBase, es_aspirante_formacion ? 'PRUEBA_ACTIVA' : '', fecha_ingreso || new Date().toISOString().split('T')[0], actualizado_por || 'Jefatura']
    });
    if (es_aspirante_formacion && actualizado_por) { await sumarInstruccionFormador(actualizado_por); notificar('formaciones_actualizadas'); }
    notificar('ascensos_actualizados', { jefatura });
    res.json({ message: "Ingresado." });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/ascensos/:id', async (req, res) => {
  const { jefatura, discord_id, nombre, rango_actual, rango_postular, faltas, fecha_warn, horas_semana, examen, estado, descripcion, fecha_ingreso } = req.body;
  try {
    const curRes = await db.execute({ sql: "SELECT * FROM registro_ascensos WHERE id = ?", args: [req.params.id] });
    if (!curRes.rows?.length) return res.status(404).json({ error: "No encontrado" });
    const reg = curRes.rows[0];
    const hoy = new Date().toISOString().split('T')[0];
    let fWarn = fecha_warn !== undefined ? fecha_warn : (reg.fecha_warn || '');
    if (faltas !== undefined) fWarn = faltas === 'WARN' ? (fWarn || hoy) : '';

    await db.execute({
      sql: "UPDATE registro_ascensos SET jefatura = COALESCE(?, jefatura), discord_id = COALESCE(?, discord_id), nombre = COALESCE(?, nombre), nombre_ems = COALESCE(?, nombre_ems), rango_actual = COALESCE(?, rango_actual), rango_postular = COALESCE(?, rango_postular), rango_propuesto = COALESCE(?, rango_propuesto), faltas = COALESCE(?, faltas), fecha_warn = ?, horas_semana = COALESCE(?, horas_semana), examen = COALESCE(?, examen), estado = COALESCE(?, estado), descripcion = COALESCE(?, descripcion), fecha_ingreso = COALESCE(?, fecha_ingreso) WHERE id = ?",
      args: [jefatura || null, discord_id !== undefined ? (String(discord_id).replace(/[^0-9]/g, '') || 'N/A') : null, nombre ? nombre.trim() : null, nombre ? nombre.trim() : null, rango_actual || null, rango_postular || null, rango_postular || null, faltas || null, fWarn, horas_semana !== undefined ? horas_semana.trim() : null, examen || null, estado || null, descripcion !== undefined ? descripcion.trim() : null, fecha_ingreso || null, req.params.id]
    });
    notificar('ascensos_actualizados');
    res.json({ message: "Actualizado." });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/ascensos/:id', async (req, res) => {
  await db.execute({ sql: "DELETE FROM registro_ascensos WHERE id = ?", args: [req.params.id] });
  notificar('ascensos_actualizados');
  res.json({ message: "Eliminado." });
});

app.get('/api/control-tablas', async (req, res) => {
  try { res.json((await db.execute("SELECT * FROM control_tablas_listas")).rows || []); } catch { res.json([]); }
});

app.post('/api/control-tablas/toggle', async (req, res) => {
  const { jefatura, marcado_por } = req.body;
  const cur = (await db.execute({ sql: "SELECT * FROM control_tablas_listas WHERE jefatura = ?", args: [jefatura] })).rows?.[0];
  const nuevoEstado = cur && cur.esta_lista === 1 ? 0 : 1;
  const ahoraMex = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date());
  const hoy = new Date().toISOString().split('T')[0];

  await db.execute({
    sql: "INSERT OR REPLACE INTO control_tablas_listas (jefatura, esta_lista, fecha_hora_mexico, marcado_por, ems_semana_nombre, ems_semana_discord, ems_semana_horas) VALUES (?, ?, ?, ?, ?, ?, ?)",
    args: [jefatura, nuevoEstado, nuevoEstado === 1 ? ahoraMex : '', nuevoEstado === 1 ? (marcado_por || 'Jefatura') : '', cur?.ems_semana_nombre || '', cur?.ems_semana_discord || '', cur?.ems_semana_horas || '']
  });

  if (nuevoEstado === 1) {
    if (['cirugia', 'medicina', 'enfermeria'].includes(jefatura)) {
      const pRes = await db.execute({ sql: "SELECT * FROM registro_ascensos WHERE jefatura = ? AND faltas != 'DESPIDO'", args: [jefatura] });
      for (const p of (pRes.rows || [])) {
        const h = parsearHorasServer(p.horas_semana);
        if (h >= 50) await registrarPagoSinDuplicar(p.nombre, p.rango_actual, `Bono por Horas (${p.horas_semana})`, 100000, hoy, marcado_por);
        else if (h >= 25) await registrarPagoSinDuplicar(p.nombre, p.rango_actual, `Bono por Horas (${p.horas_semana})`, 50000, hoy, marcado_por);
      }
    } else if (jefatura === 'formaciones') {
      const fRes = await db.execute("SELECT * FROM registro_formaciones");
      for (const f of (fRes.rows || [])) {
        const inst = Number(f.instrucciones_hechas || 0);
        const monto = Number(f.total_pago || inst * 50000);
        if (inst > 0 && monto > 0) await registrarPagoSinDuplicar(f.instructor, f.rango || 'Formador', `Pago Instrucciones (${inst})`, monto, hoy, marcado_por);
      }
      await db.execute("UPDATE registro_formaciones SET instrucciones_totales = COALESCE(instrucciones_totales, 0) + COALESCE(instrucciones_hechas, 0), instrucciones_hechas = 0, total_pago = 0");
      notificar('formaciones_actualizadas');
    }
    notificar('pagos_actualizados');
  }
  notificar('tablas_listas_actualizadas');
  res.json({ message: nuevoEstado === 1 ? "Tabla marcada LISTA." : "Tabla En Revisión." });
});

app.post('/api/control-tablas/ems-semana', async (req, res) => {
  const { jefatura, nombre, discord_id, rango, horas_semana, registrado_por } = req.body;
  const hoy = new Date().toISOString().split('T')[0];
  await db.execute({ sql: "UPDATE control_tablas_listas SET ems_semana_nombre = ?, ems_semana_discord = ?, ems_semana_horas = ? WHERE jefatura = ?", args: [nombre, discord_id || 'N/A', horas_semana || 'Destacado', jefatura] });
  await registrarPagoSinDuplicar(nombre, rango || 'Personal EMS', `🌟 Bono EMS Semana (${jefatura})`, 200000, hoy, registrado_por);
  notificar('tablas_listas_actualizadas');
  notificar('pagos_actualizados');
  res.json({ message: `🌟 ${nombre} designado EMS de la Semana (+$200,000).` });
});

app.get('/api/formaciones', async (req, res) => { try { res.json((await db.execute("SELECT * FROM registro_formaciones ORDER BY id DESC")).rows || []); } catch { res.json([]); } });
app.post('/api/formaciones', async (req, res) => {
  const { instructor, rango, actualizado_por } = req.body;
  await db.execute({ sql: "INSERT INTO registro_formaciones (instructor, rango, instrucciones_hechas, instrucciones_totales, total_pago, notas, actualizado_por) VALUES (?, ?, 0, 0, 0, '', ?)", args: [instructor, rango || 'Formador', actualizado_por || 'Formaciones'] });
  notificar('formaciones_actualizadas');
  res.json({ message: "Guardado." });
});
app.put('/api/formaciones/:id', async (req, res) => {
  const { instrucciones_hechas, instrucciones_totales, notas, rango } = req.body;
  const sem = instrucciones_hechas !== undefined ? Math.max(0, parseFloat(instrucciones_hechas) || 0) : null;
  await db.execute({
    sql: "UPDATE registro_formaciones SET instrucciones_hechas = COALESCE(?, instrucciones_hechas), instrucciones_totales = COALESCE(?, instrucciones_totales), total_pago = COALESCE(?, total_pago), notas = COALESCE(?, notas), rango = COALESCE(?, rango) WHERE id = ?",
    args: [sem, instrucciones_totales !== undefined ? Math.max(0, parseFloat(instrucciones_totales) || 0) : null, sem !== null ? sem * 50000 : null, notas ?? null, rango || null, req.params.id]
  });
  notificar('formaciones_actualizadas');
  res.json({ message: "Actualizado." });
});
app.post('/api/formaciones/corte-semanal', async (req, res) => {
  const hoy = new Date().toISOString().split('T')[0];
  const fRes = await db.execute("SELECT * FROM registro_formaciones");
  for (const f of (fRes.rows || [])) {
    const inst = Number(f.instrucciones_hechas || 0);
    if (inst > 0) await registrarPagoSinDuplicar(f.instructor, f.rango || 'Formador', `Pago Instrucciones (${inst})`, inst * 50000, hoy, req.body?.registrado_por || 'Formaciones');
  }
  await db.execute("UPDATE registro_formaciones SET instrucciones_totales = COALESCE(instrucciones_totales, 0) + COALESCE(instrucciones_hechas, 0), instrucciones_hechas = 0, total_pago = 0");
  notificar('formaciones_actualizadas');
  notificar('pagos_actualizados');
  res.json({ message: "Corte de formaciones aplicado." });
});
app.delete('/api/formaciones/:id', async (req, res) => { await db.execute({ sql: "DELETE FROM registro_formaciones WHERE id = ?", args: [req.params.id] }); notificar('formaciones_actualizadas'); res.json({ message: "Eliminado." }); });

app.get('/api/formaciones/limbo', async (req, res) => { try { res.json((await db.execute("SELECT * FROM aspirantes_limbo ORDER BY id DESC")).rows || []); } catch { res.json([]); } });
app.post('/api/formaciones/limbo', async (req, res) => {
  const { discord_id, nombre, fecha_ingreso, notas, registrado_por } = req.body;
  await db.execute({ sql: "INSERT INTO aspirantes_limbo (discord_id, nombre, fecha_ingreso, notas, registrado_por) VALUES (?, ?, ?, ?, ?)", args: [discord_id || 'N/A', nombre, fecha_ingreso || new Date().toISOString().split('T')[0], notas || 'Pendiente IC', registrado_por || 'Formaciones'] });
  notificar('limbo_actualizado');
  res.json({ message: "Guardado en limbo." });
});
app.put('/api/formaciones/limbo/:id', async (req, res) => {
  const { discord_id, nombre, fecha_ingreso, notas } = req.body;
  await db.execute({
    sql: "UPDATE aspirantes_limbo SET discord_id = COALESCE(?, discord_id), nombre = COALESCE(?, nombre), fecha_ingreso = COALESCE(?, fecha_ingreso), notas = COALESCE(?, notas) WHERE id = ?",
    args: [discord_id !== undefined ? (String(discord_id).replace(/[^0-9]/g, '') || 'N/A') : null, nombre ? nombre.trim() : null, fecha_ingreso || null, notas ?? null, req.params.id]
  });
  notificar('limbo_actualizado');
  res.json({ message: "Actualizado." });
});
app.post('/api/formaciones/limbo/:id/aprobar', async (req, res) => {
  const asp = (await db.execute({ sql: "SELECT * FROM aspirantes_limbo WHERE id = ?", args: [req.params.id] })).rows?.[0];
  if (!asp) return res.status(404).json({ error: "No encontrado" });
  const hoy = new Date().toISOString().split('T')[0];
  await db.execute({
    sql: "INSERT INTO registro_ascensos (jefatura, discord_id, nombre_ems, nombre, rango_actual, rango_postular, rango_propuesto, faltas, fecha_warn, horas_semana, examen, estado, descripcion, fecha_ingreso, actualizado_por) VALUES ('enfermeria', ?, ?, ?, 'Celador/a', 'Celador/a', 'Celador/a', 'NINGUNA', '', '', 'NO APLICA', 'Activo', 'PRUEBA_ACTIVA', ?, ?)",
    args: [asp.discord_id || 'N/A', asp.nombre, asp.nombre, asp.fecha_ingreso || hoy, req.body?.aprobado_por || asp.registrado_por || 'Formaciones']
  });
  await sumarInstruccionFormador(req.body?.aprobado_por || asp.registrado_por);
  await db.execute({ sql: "DELETE FROM aspirantes_limbo WHERE id = ?", args: [req.params.id] });
  notificar('limbo_actualizado'); notificar('formaciones_actualizadas'); notificar('ascensos_actualizados');
  res.json({ message: "Aprobado." });
});
app.delete('/api/formaciones/limbo/:id', async (req, res) => { await db.execute({ sql: "DELETE FROM aspirantes_limbo WHERE id = ?", args: [req.params.id] }); notificar('limbo_actualizado'); res.json({ message: "Eliminado." }); });

app.get('/api/coordinacion', async (req, res) => {
  try {
    res.json((await db.execute("SELECT id, discord_id, supervisor, rango, COALESCE(rango_postular, rango) as rango_postular, horas_semana, estado, COALESCE(desempeno, 'Excelente') as desempeno, nombre_png, CASE WHEN (png_feedback IS NOT NULL AND png_feedback != '') THEN 1 ELSE 0 END as tiene_png, updated_at FROM registro_coordinacion ORDER BY CASE WHEN rango = 'Coordinador' THEN 0 ELSE 1 END ASC, id ASC")).rows || []);
  } catch { res.json([]); }
});
app.get('/api/coordinacion/:id/png', async (req, res) => {
  const r = (await db.execute({ sql: "SELECT png_feedback, nombre_png, supervisor FROM registro_coordinacion WHERE id = ?", args: [req.params.id] })).rows?.[0];
  if (!r?.png_feedback) return res.status(404).json({ error: "Sin PNG" });
  res.json(r);
});
app.post('/api/coordinacion', async (req, res) => {
  const { discord_id, supervisor, rango, rango_postular, horas_semana, estado, desempeno, actualizado_por } = req.body;
  await db.execute({ sql: "INSERT INTO registro_coordinacion (discord_id, supervisor, rango, rango_postular, horas_semana, estado, desempeno, actualizado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", args: [discord_id || 'N/A', supervisor, rango || 'Supervisor', rango_postular || rango || 'Supervisor', horas_semana || '', estado || 'Activo', desempeno || 'Excelente', actualizado_por || 'Coordinación'] });
  notificar('coordinacion_actualizada');
  res.json({ message: "Guardado." });
});
app.put('/api/coordinacion/:id', async (req, res) => {
  const { estado, desempeno, rango, rango_postular, horas_semana, discord_id, supervisor, png_feedback, nombre_png } = req.body;
  await db.execute({
    sql: "UPDATE registro_coordinacion SET estado = COALESCE(?, estado), desempeno = COALESCE(?, desempeno), rango = COALESCE(?, rango), rango_postular = COALESCE(?, rango_postular), horas_semana = COALESCE(?, horas_semana), discord_id = COALESCE(?, discord_id), supervisor = COALESCE(?, supervisor), png_feedback = COALESCE(?, png_feedback), nombre_png = COALESCE(?, nombre_png) WHERE id = ?",
    args: [estado || null, desempeno || null, rango || null, rango_postular || null, horas_semana !== undefined ? horas_semana.trim() : null, discord_id || null, supervisor || null, png_feedback ?? null, nombre_png ?? null, req.params.id]
  });
  if (rango) {
    const sup = (await db.execute({ sql: "SELECT supervisor, discord_id FROM registro_coordinacion WHERE id = ?", args: [req.params.id] })).rows?.[0];
    if (sup) await sincronizarRangoYPermisosUsuario(sup.supervisor, sup.discord_id, rango);
  }
  notificar('coordinacion_actualizada');
  res.json({ message: "Actualizado." });
});
app.delete('/api/coordinacion/:id', async (req, res) => { await db.execute({ sql: "DELETE FROM registro_coordinacion WHERE id = ?", args: [req.params.id] }); notificar('coordinacion_actualizada'); res.json({ message: "Eliminado." }); });

app.get('/api/pagos', async (req, res) => { try { res.json((await db.execute("SELECT * FROM registro_pagos ORDER BY id DESC")).rows || []); } catch { res.json([]); } });
app.post('/api/pagos', async (req, res) => {
  const { personal, rango, concepto, cantidad, estado, pagado_por, fecha_pago, registrado_por } = req.body;
  await db.execute({ sql: "INSERT INTO registro_pagos (personal, rango, concepto, cantidad, estado, pagado_por, fecha_pago, registrado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", args: [personal, rango || 'Personal EMS', concepto, Math.max(0, parseFloat(cantidad) || 0), estado || 'Pendiente', pagado_por || 'Pendiente', fecha_pago || new Date().toISOString().split('T')[0], registrado_por || 'Dirección'] });
  notificar('pagos_actualizados');
  res.json({ message: "Pago guardado." });
});
app.put('/api/pagos/:id', async (req, res) => {
  const { estado, cantidad, concepto } = req.body;
  await db.execute({ sql: "UPDATE registro_pagos SET estado = COALESCE(?, estado), cantidad = COALESCE(?, cantidad), concepto = COALESCE(?, concepto) WHERE id = ?", args: [estado || null, cantidad !== undefined ? Math.max(0, parseFloat(cantidad) || 0) : null, concepto || null, req.params.id] });
  notificar('pagos_actualizados');
  res.json({ message: "Pago actualizado." });
});
app.post('/api/pagos/corte-semanal', async (req, res) => {
  await db.execute("UPDATE registro_pagos SET estado = 'Pagado', pagado_por = 'Corte Semanal' WHERE estado = 'Pendiente'");
  notificar('pagos_actualizados');
  res.json({ message: "Liquidado." });
});
app.delete('/api/pagos/:id', async (req, res) => { await db.execute({ sql: "DELETE FROM registro_pagos WHERE id = ?", args: [req.params.id] }); notificar('pagos_actualizados'); res.json({ message: "Eliminado." }); });

app.get('/api/despidos', async (req, res) => { try { res.json((await db.execute("SELECT * FROM historial_despidos ORDER BY id DESC")).rows || []); } catch { res.json([]); } });
app.post('/api/despidos', async (req, res) => {
  const { discord_id, nombre, rango_anterior, jefatura, fecha_despido, motivo, registrado_por } = req.body;
  await db.execute({ sql: "INSERT INTO historial_despidos (discord_id, nombre, rango_anterior, jefatura, fecha_despido, motivo, registrado_por) VALUES (?, ?, ?, ?, ?, ?, ?)", args: [discord_id || 'N/A', nombre, rango_anterior || 'Personal EMS', jefatura || 'General', fecha_despido || new Date().toISOString().split('T')[0], motivo || 'Baja', registrado_por || 'Dirección'] });
  notificar('despidos_actualizados');
  res.json({ message: "Archivado." });
});
app.put('/api/despidos/:id', async (req, res) => {
  const { discord_id, nombre, rango_anterior, jefatura, fecha_despido, motivo } = req.body;
  await db.execute({
    sql: "UPDATE historial_despidos SET discord_id = COALESCE(?, discord_id), nombre = COALESCE(?, nombre), rango_anterior = COALESCE(?, rango_anterior), jefatura = COALESCE(?, jefatura), fecha_despido = COALESCE(?, fecha_despido), motivo = COALESCE(?, motivo) WHERE id = ?",
    args: [discord_id !== undefined ? (String(discord_id).replace(/[^0-9]/g, '') || 'N/A') : null, nombre ? nombre.trim() : null, rango_anterior || null, jefatura || null, fecha_despido || null, motivo ?? null, req.params.id]
  });
  notificar('despidos_actualizados');
  res.json({ message: "Actualizado." });
});
app.delete('/api/despidos/:id', async (req, res) => { await db.execute({ sql: "DELETE FROM historial_despidos WHERE id = ?", args: [req.params.id] }); notificar('despidos_actualizados'); res.json({ message: "Eliminado." }); });

server.listen(PORT, () => console.log(`Servidor EMS online en puerto ${PORT}`));