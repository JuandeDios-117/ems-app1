const socket = io();
let usuarioActual = null;
let tokenSesion = localStorage.getItem('ems_discord_token') || null;
let cachePagosGlobal = [];
let cacheCensoGlobal = [];
let cacheAscensosGlobal = [];
let cacheDespidosGlobal = [];
let cacheCatalogoRoles = [];
let cacheReglasBot = [];
let cachePreviewBot = [];
let cacheConfigSistema = {};
let ultimoReporteSemanal = null;
let debounceTimers = {};

const FALLBACK_DISCORD_ROLES = {
  "Auxiliar de Enfermería": "1485396855419441333",
  "Enfermero": "1485396487021134107",
  "Enfermero/a General": "1485396822363996381",
  "Enfermero/a Especialista": "1485396789086392494",
  "Estudiante": "1485396051861962812",
  "Estudiante (En Espera)": "1485396051861962812",
  "Interno/a": "1485396205126156428",
  "Residente": "1485396134674301039",
  "Subespecialista": "1485395892700971068",
  "Especialista": "1485395842599882904",
  "Supervisor": "1485396737890713710",
  "Coordinador": "1497740296463847555",
  "Jefe de Cirugía": "1485395756264329286",
  "Jefa de Cirugía": "1485395756264329286",
  "Jefe de Medicina": "1485395756264329286",
  "Director de Enfermería": "1485395756264329286",
  "Jefe de Formaciones": "1485395756264329286",
  "Subdirectora": "1485395756264329286"
};

const LISTA_PERMISOS_MODULOS = [
  { id: 'cirugia', label: '🏥 Cirugía' },
  { id: 'medicina', label: '💊 Medicina' },
  { id: 'enfermeria', label: '💉 Enfermería' },
  { id: 'formaciones', label: '📚 Formaciones' },
  { id: 'coordinacion', label: '🛡️ Coordinación' },
  { id: 'pagos', label: '💰 Tesorería' },
  { id: 'censo', label: '🩺 Censo' },
  { id: 'despidos', label: '🚪 Despidos' },
  { id: 'botconfig', label: '🤖 Bot Roles/Apodos' }
];

const RANGOS_EMS = [
  "Sin Rango (Pendiente)", "Director (Admin)", "Subdirectora",
  "Jefa de Cirugía", "Jefe de Cirugía", "Jefe de Medicina",
  "Director de Enfermería", "Jefe de Formaciones", "Coordinador",
  "Supervisor", "Formador"
];

const JERARQUIA_MENOR_A_MAYOR = {
  "Aspirante (Pendiente IC)": 0.5, "Celador/a": 1, "Auxiliar de Enfermería": 2,
  "Enfermero": 3, "Enfermero/a General": 4, "Enfermero/a Especialista": 5,
  "Estudiante": 6, "Interno/a": 7, "Residente": 8, "Subespecialista": 9,
  "Especialista": 10, "Formador": 10.5, "Supervisor": 11, "Coordinador": 12,
  "Jefe de Formaciones": 13, "Director de Enfermería": 14, "Jefe de Medicina": 15,
  "Jefe de Cirugía": 16, "Jefa de Cirugía": 16, "Subdirectora": 17, "Director (Admin)": 18
};

const RANGOS_EVALUACION = [
  { id: "Celador/a", label: "『👀』Celador/a", escala: "basica" },
  { id: "Auxiliar de Enfermería", label: "『🧴』Auxiliar de Enfermería", escala: "basica" },
  { id: "Enfermero", label: "『💉』Enfermero", escala: "enfermeria" },
  { id: "Enfermero/a General", label: "『💉』Enfermero/a General", escala: "enfermeria" },
  { id: "Enfermero/a Especialista", label: "『🧵』Enfermero/a Especialista", escala: "enfermeria" },
  { id: "Estudiante", label: "『📘』Estudiante", escala: "medica" },
  { id: "Interno/a", label: "『📝』Interno/a", escala: "medica" },
  { id: "Residente", label: "『📚』Residente", escala: "medica" },
  { id: "Subespecialista", label: "『🔬』Subespecialista", escala: "medica" },
  { id: "Especialista", label: "『🩺』Especialista", escala: "medica" }
];

const TODOS_LOS_RANGOS = [
  { id: "Aspirante (Pendiente IC)", label: "⏳ Aspirante (Pendiente IC)", escala: "limbo" },
  ...RANGOS_EVALUACION,
  { id: "Formador", label: "📚 Formador", escala: "mando" },
  { id: "Supervisor", label: "📋🥼 Supervisor", escala: "mando" },
  { id: "Coordinador", label: "👑📋 Coordinador", escala: "mando" },
  { id: "Jefe de Formaciones", label: "🥼📚 Jefe de Formaciones", escala: "jefatura" },
  { id: "Director de Enfermería", label: "🥼💉 Director de Enfermería", escala: "jefatura" },
  { id: "Jefe de Medicina", label: "🥼💊 Jefe de Medicina", escala: "jefatura" },
  { id: "Jefe de Cirugía", label: "🥼✂️ Jefe de Cirugía", escala: "jefatura" },
  { id: "Jefa de Cirugía", label: "🥼✂️ Jefa de Cirugía", escala: "jefatura" },
  { id: "Subdirectora", label: "🩺🏢 Subdirectora", escala: "direccion" },
  { id: "Director (Admin)", label: "🩺🏥 Director (Admin)", escala: "direccion" }
];

const RANGOS_POSTULAR_COORDINACION = [
  { id: "Supervisor", label: "🛡️ Mantener Supervisor" },
  { id: "Coordinador", label: "👑 Ascender a Coordinador" },
  { id: "Jefe de Formaciones", label: "🥼📚 Ascender a Jefe de Formaciones" },
  { id: "Director de Enfermería", label: "🥼💉 Ascender a Director de Enfermería" },
  { id: "Jefe de Medicina", label: "🥼💊 Ascender a Jefe de Medicina" },
  { id: "Jefe de Cirugía", label: "🥼✂️ Ascender a Jefe de Cirugía" },
  { id: "Jefa de Cirugía", label: "🥼✂️ Ascender a Jefa de Cirugía" },
  { id: "Subdirectora", label: "🩺🏢 Ascender a Subdirectora" }
];

const RANGOS_ESCALA_BASICA = [
  { id: "Celador/a", label: "『👀』Celador/a" },
  { id: "Auxiliar de Enfermería", label: "『🧴』Auxiliar de Enfermería" }
];

const RANGOS_ESCALA_ENFERMERIA = [
  { id: "Enfermero", label: "『💉』Enfermero" },
  { id: "Enfermero/a General", label: "『💉』Enfermero/a General" },
  { id: "Enfermero/a Especialista", label: "『🧵』Enfermero/a Especialista" }
];

const JEFATURAS = [
  { id: 'cirugia', tituloNav: '🏥 CIRUGÍA', titulo: '🏥 Jefatura de Cirugía · Evaluación de Ascensos', colorBorde: 'border-purple-500', colorHeader: 'bg-purple-950/40 text-purple-200', colorTexto: 'text-purple-400' },
  { id: 'medicina', tituloNav: '💊 MEDICINA', titulo: '💊 Jefatura de Medicina · Evaluación de Ascensos', colorBorde: 'border-blue-600', colorHeader: 'bg-blue-950/40 text-blue-200', colorTexto: 'text-blue-400' },
  { id: 'enfermeria', tituloNav: '💉 ENFERMERÍA & BÁSICA', titulo: '💉 Escala Básica y Dirección de Enfermería', colorBorde: 'border-emerald-500', colorHeader: 'bg-emerald-950/40 text-emerald-200', colorTexto: 'text-emerald-400' }
];

const AREAS_BOT_OPTIONS = [
  { id: 'basica', label: 'Escala Básica' },
  { id: 'enfermeria', label: 'Escala Enfermería' },
  { id: 'clinica', label: 'Área Clínica' },
  { id: 'supervisor', label: 'Supervisor/a' },
  { id: 'coordinador', label: 'Coordinador/a' },
  { id: 'jefatura', label: 'Jefatura General' }
];

const Notif = {
  exito: (msg, titulo = "¡Operación Exitosa!") => Swal.fire({ icon: 'success', title: titulo, text: msg, customClass: { popup: 'swal-dark-ems' }, confirmButtonColor: '#ec4899' }),
  error: (msg, titulo = "Atención") => Swal.fire({ icon: 'error', title: titulo, text: msg, customClass: { popup: 'swal-dark-ems' }, confirmButtonColor: '#e11d48' }),
  confirmar: async (pregunta, textoDetalle = "") => {
    const res = await Swal.fire({
      title: pregunta, text: textoDetalle, icon: 'warning', showCancelButton: true,
      confirmButtonColor: '#10b981', cancelButtonColor: '#e11d48',
      confirmButtonText: 'Sí, confirmar', cancelButtonText: 'Cancelar', customClass: { popup: 'swal-dark-ems' }
    });
    return res.isConfirmed;
  }
};

function escHtml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function obtenerNombreServidorDiscord(u) {
  if (!u) return 'Usuario';
  return (u.discord_nick && u.discord_nick.trim()) || (u.nombre && u.nombre.trim()) || u.discord_username || u.usuario || 'Usuario';
}

function getSysVal(clave, fallback = '') {
  const v = cacheConfigSistema[clave];
  return (v !== undefined && String(v).trim() !== '') ? String(v).trim() : fallback;
}

function obtenerReglaBot(rango) {
  const limpio = String(rango || '').replace(/\s*\((En Espera|Cirugía|Medicina|Bajar|Doble)\)/gi, '').trim();
  return cacheReglasBot.find(r => r.rango.toLowerCase() === limpio.toLowerCase()) || null;
}

function obtenerRoleIdPorRango(rango) {
  const regla = obtenerReglaBot(rango);
  if (regla && regla.role_id) return regla.role_id;
  const limpio = String(rango || '').replace(/\s*\((En Espera|Cirugía|Medicina|Bajar|Doble)\)/gi, '').trim();
  return FALLBACK_DISCORD_ROLES[rango] || FALLBACK_DISCORD_ROLES[limpio] || '';
}

function obtenerMencionRolPorRango(rango) {
  const id = obtenerRoleIdPorRango(rango);
  return id ? `<@&${id}>` : `**${rango}**`;
}

function construirApodoPreview(nombreBase, prefijo) {
  const sinPrefijo = String(nombreBase || 'Nombre Apellido').replace(/^(\s*\[[^\]]*\]\s*)+/, '').trim() || 'Nombre Apellido';
  const p = String(prefijo || '').trim();
  if (!p) return sinPrefijo.slice(0, 32);
  return `${p} ${sinPrefijo}`.trim().slice(0, 32);
}

function obtenerInfoRolCatalogo(roleId) {
  const idClean = String(roleId || '').replace(/\D/g, '');
  if (!idClean) return null;
  const enCat = cacheCatalogoRoles.find(r => r.role_id === idClean);
  if (enCat) return enCat;

  const nombresEspeciales = [
    { key: 'bot_sep_basica', nombre: '────✧ESCALA BÁSICA✧────', color: '#9ca3af' },
    { key: 'bot_sep_enfermeria', nombre: '────✧ESCALA ENFERMERÍA✧────', color: '#9ca3af' },
    { key: 'bot_sep_clinica', nombre: '────✧ÁREA CLÍNICA✧────', color: '#9ca3af' },
    { key: 'bot_sep_coordinacion', nombre: '────✧COORDINACIÓN✧────', color: '#9ca3af' },
    { key: 'bot_sep_jefatura', nombre: '────✧JEFATURA GENERAL✧────', color: '#9ca3af' },
    { key: 'bot_sep_eventuales', nombre: '────✧EVENTUALES✧────', color: '#9ca3af' },
    { key: 'bot_rol_warn', nombre: '『⚠️』・Warn', color: '#f59e0b' },
    { key: 'bot_sep_ciudadania', nombre: '────✧CIUDADANIA✧────', color: '#9ca3af' },
    { key: 'bot_rol_ciudadano', nombre: '『🎭』・Ciudadano', color: '#fca5a5' },
    { key: 'bot_rol_admin_interna', nombre: 'Administración interna EMS', color: '#38bdf8' },
    { key: 'bot_rol_escala_cirugia', nombre: '『🥼』・ Escala Cirugía', color: '#a78bfa' },
    { key: 'bot_rol_escala_medicina', nombre: '『🩺』・ Escala Medicina', color: '#60a5fa' },
    { key: 'bot_rol_miembro_ems', nombre: '『🚑』・ Miembro de EMS', color: '#ef4444' }
  ];
  for (const item of nombresEspeciales) {
    if (getSysVal(item.key) === idClean) return { nombre: item.nombre, role_id: idClean, color: item.color };
  }
  return { nombre: `Rol ${idClean.slice(-4)}`, role_id: idClean, color: '#f472b6' };
}

async function apiFetch(url, options = {}) {
  try {
    const headers = { ...(options.headers || {}) };
    if (tokenSesion) headers.Authorization = `Bearer ${tokenSesion}`;
    const res = await fetch(url, { ...options, headers });
    if (!res.ok) return null;
    return await res.json();
  } catch (error) {
    console.error("Error en " + url, error);
    return null;
  }
}

async function apiPost(url, bodyObj = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (tokenSesion) headers.Authorization = `Bearer ${tokenSesion}`;
  return fetch(url, { method: 'POST', headers, body: JSON.stringify(bodyObj) });
}

async function apiPut(url, bodyObj = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (tokenSesion) headers.Authorization = `Bearer ${tokenSesion}`;
  return fetch(url, { method: 'PUT', headers, body: JSON.stringify(bodyObj) });
}

async function apiDelete(url) {
  const headers = {};
  if (tokenSesion) headers.Authorization = `Bearer ${tokenSesion}`;
  return fetch(url, { method: 'DELETE', headers });
}

(function procesarRetornoDiscord() {
  const params = new URLSearchParams(window.location.search);
  const t = (params.get('token') || '').trim();
  const errMsg = (params.get('auth_error') || '').trim();
  if (t) {
    tokenSesion = t;
    localStorage.setItem('ems_discord_token', t);
  }
  if (errMsg) setTimeout(() => Notif.error(errMsg, "Error de Discord"), 150);
  if (t || errMsg) history.replaceState(null, '', window.location.pathname);
})();

async function restaurarSesionDiscord() {
  if (!tokenSesion) return;
  try {
    const res = await fetch('/api/auth/discord/me', { headers: { Authorization: `Bearer ${tokenSesion}` } });
    if (!res.ok) {
      localStorage.removeItem('ems_discord_token');
      tokenSesion = null;
      return;
    }
    const data = await res.json();
    if (data && data.user) {
      usuarioActual = data.user;
      actualizarUIUsuario();
    }
  } catch (e) {}
}

function cerrarSesionDiscord() {
  localStorage.removeItem('ems_discord_token');
  tokenSesion = null;
  usuarioActual = null;
  location.reload();
}

function formatearInputMoneda(inputElement) {
  const val = inputElement.value.replace(/[^0-9]/g, '');
  inputElement.value = val ? '$' + parseInt(val, 10).toLocaleString('en-US') : '';
}

function parsearMonedaLimpia(str) {
  return parseFloat(String(str).replace(/[^0-9.-]+/g, "")) || 0;
}

function calcularInfoAntiguedadWarn(fechaWarnStr) {
  if (!fechaWarnStr || fechaWarnStr.trim() === '') {
    return { textoCorto: 'Reciente (Hoy)', dias: 0, fecha: new Date().toISOString().split('T')[0] };
  }
  const fWarn = new Date(fechaWarnStr + 'T00:00:00');
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const diffDias = Math.max(0, Math.floor((hoy - fWarn) / (1000 * 60 * 60 * 24)));
  const etiquetaDias = diffDias === 0 ? 'Hoy' : (diffDias === 1 ? 'Hace 1 día' : `Hace ${diffDias} días`);
  return { textoCorto: `⏱️ ${etiquetaDias} (${fechaWarnStr})`, dias: diffDias, fecha: fechaWarnStr };
}

function actualizarRelojes() {
  const ahora = new Date();
  const zonas = [
    { id: 'clockMX', tz: 'America/Mexico_City', loc: 'es-MX' },
    { id: 'clockAR', tz: 'America/Argentina/Buenos_Aires', loc: 'es-AR' },
    { id: 'clockES', tz: 'Europe/Madrid', loc: 'es-ES' },
    { id: 'clockNY', tz: 'America/New_York', loc: 'en-US' }
  ];
  zonas.forEach(z => {
    const el = document.getElementById(z.id);
    if (el) {
      el.innerText = new Intl.DateTimeFormat(z.loc, {
        timeZone: z.tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
      }).format(ahora);
    }
  });
}
setInterval(actualizarRelojes, 1000);
actualizarRelojes();

function aplicarFaviconCircular() {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = "/logo.png";
  img.onload = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 64; canvas.height = 64;
    const ctx = canvas.getContext("2d");
    ctx.beginPath(); ctx.arc(32, 32, 32, 0, Math.PI * 2, true); ctx.closePath(); ctx.clip();
    ctx.drawImage(img, 0, 0, 64, 64);
    const fav = document.getElementById("dynamic-favicon");
    if (fav) fav.href = canvas.toDataURL("image/png");
  };
}
aplicarFaviconCircular();

function esDirector() {
  return usuarioActual && (usuarioActual.rol === 'admin' || usuarioActual.rango === 'Director (Admin)' || usuarioActual.rango === 'Subdirectora');
}

function tieneAccesoTesoreria() { return tienePermisoModulo('pagos'); }

function tienePermisoModulo(moduloId) {
  if (!usuarioActual) return false;
  if (esDirector()) return true;
  const customArr = (usuarioActual.permisos_custom || '').split(',').map(s => s.trim()).filter(Boolean);
  if (customArr.includes(moduloId)) return true;
  if (moduloId === 'cirugia' && ["Jefa de Cirugía", "Jefe de Cirugía", "Coordinador"].includes(usuarioActual.rango)) return true;
  if (moduloId === 'medicina' && ["Jefe de Medicina", "Coordinador"].includes(usuarioActual.rango)) return true;
  if (moduloId === 'enfermeria' && ["Director de Enfermería", "Coordinador"].includes(usuarioActual.rango)) return true;
  if (moduloId === 'formaciones' && ["Jefe de Formaciones", "Formador"].includes(usuarioActual.rango)) return true;
  if (moduloId === 'coordinacion' && ["Coordinador", "Supervisor"].includes(usuarioActual.rango)) return true;
  return false;
}

function calcularEstadoPrueba(fechaIngresoStr, descripcion) {
  const esNuevo = descripcion && descripcion.includes('PRUEBA_ACTIVA');
  if (!esNuevo || !fechaIngresoStr || fechaIngresoStr === '—') return { enPrueba: false, diasPasados: 99, diasRestantes: 0 };
  const fIng = new Date(fechaIngresoStr + 'T00:00:00');
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const diasPasados = Math.floor((hoy - fIng) / (1000 * 60 * 60 * 24)) + 1;
  return { enPrueba: diasPasados <= 4 && diasPasados >= 1, diasPasados: Math.max(1, diasPasados), diasRestantes: Math.max(0, 4 - diasPasados) };
}

function obtenerBadgeRango(rango) {
  const r = (rango || '').toLowerCase();
  if (r.includes('director (admin)')) return `<span class="inline-flex items-center gap-1 bg-rose-500/20 text-rose-300 border border-rose-500/50 px-2.5 py-0.5 rounded-lg text-xs font-black uppercase">🩺🏥 ${rango}</span>`;
  if (r.includes('subdirectora')) return `<span class="inline-flex items-center gap-1 bg-rose-500/20 text-rose-300 border border-rose-500/50 px-2.5 py-0.5 rounded-lg text-xs font-black uppercase">🩺🏢 ${rango}</span>`;
  if (r.includes('cirugía') || r.includes('cirugia')) return `<span class="inline-flex items-center gap-1 bg-purple-500/20 text-purple-300 border border-purple-500/50 px-2.5 py-0.5 rounded-lg text-xs font-black uppercase">🥼✂️ ${rango}</span>`;
  if (r.includes('medicina')) return `<span class="inline-flex items-center gap-1 bg-blue-600/25 text-blue-200 border border-blue-500/50 px-2.5 py-0.5 rounded-lg text-xs font-black uppercase">🥼💊 ${rango}</span>`;
  if (r.includes('enfermería') || r.includes('enfermeria')) return `<span class="inline-flex items-center gap-1 bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 px-2.5 py-0.5 rounded-lg text-xs font-black uppercase">🥼💉 ${rango}</span>`;
  if (r.includes('formaciones') || r.includes('formacion')) return `<span class="inline-flex items-center gap-1 bg-amber-400/20 text-amber-300 border border-amber-400/50 px-2.5 py-0.5 rounded-lg text-xs font-black uppercase">🥼📚 ${rango}</span>`;
  if (r === 'formador') return `<span class="inline-flex items-center gap-1 bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2.5 py-0.5 rounded-lg text-xs font-black uppercase">📚 Formador</span>`;
  if (r.includes('coordinador')) return `<span class="inline-flex items-center gap-1 bg-pink-500/25 text-pink-200 border border-pink-400/50 px-2.5 py-0.5 rounded-lg text-xs font-black uppercase">👑📋 ${rango}</span>`;
  if (r.includes('supervisor')) return `<span class="inline-flex items-center gap-1 bg-fuchsia-600/25 text-fuchsia-200 border border-fuchsia-500/50 px-2.5 py-0.5 rounded-lg text-xs font-black uppercase">📋🥼 ${rango}</span>`;
  return `<span class="text-zinc-300 font-semibold">${rango}</span>`;
}

function parsearHorasNumericas(str) {
  if (!str) return 0;
  const limpio = String(str).toUpperCase().replace('HRS', '').replace('HR', '').trim();
  const partes = limpio.split(':');
  const h = parseFloat(partes[0]) || 0;
  const m = partes[1] ? (parseFloat(partes[1]) || 0) / 60 : 0;
  return Math.max(0, h + m);
}

function formatearTextoHoras(valorRaw) {
  if (!valorRaw) return '';
  let val = String(valorRaw).toUpperCase().replace(/[^0-9:]/g, '').trim();
  if (!val) return '';
  if (!val.includes(':')) {
    const num = Math.max(0, parseInt(val, 10));
    if (!isNaN(num)) val = String(num).padStart(2, '0') + ':00';
  } else {
    const [h, m] = val.split(':');
    const horas = Math.max(0, parseInt(h, 10) || 0);
    const mins = Math.max(0, Math.min(59, parseInt(m, 10) || 0));
    val = String(horas).padStart(2, '0') + ':' + String(mins).padStart(2, '0');
  }
  return `${val} HRS`;
}

function obtenerClaseSemaforoCasilla(str) {
  if (!str || String(str).trim() === '') return 'border border-zinc-800 text-zinc-400';
  const h = parsearHorasNumericas(str);
  if (h < 6) return 'semaforo-horas-rojo';
  if (h < 8) return 'semaforo-horas-amarillo';
  return 'semaforo-horas-verde';
}

function obtenerClaseSemaforoDesempeno(desempeno) {
  if (desempeno === 'Deficiente') return 'semaforo-horas-rojo';
  if (desempeno === 'Regular') return 'semaforo-horas-amarillo';
  return 'semaforo-horas-verde';
}

function etiquetaConPrefijo(rangoId, labelBase) {
  const regla = obtenerReglaBot(rangoId);
  if (regla && regla.prefijo) return `${regla.prefijo} ${labelBase}`;
  return labelBase;
}

function generarOpcionesPostular(rangoActual, examenRealizado, jefaturaActual, postularSeleccionado) {
  let lista = [];
  if (jefaturaActual === 'enfermeria') {
    lista = [...RANGOS_ESCALA_BASICA, ...RANGOS_ESCALA_ENFERMERIA].map(r => ({ id: r.id, label: etiquetaConPrefijo(r.id, r.label) }));
    if (rangoActual === 'Estudiante' || rangoActual === 'Interno/a') {
      lista.push(
        { id: `${rangoActual} (En Espera)`, label: `『📘』${rangoActual} ➔ Mantener en Espera` },
        { id: `${rangoActual} (Cirugía)`, label: `『📘』${rangoActual} ➔ Asignar a Cirugía` },
        { id: `${rangoActual} (Medicina)`, label: `『📘』${rangoActual} ➔ Asignar a Medicina` }
      );
    }
    if (['Enfermero/a Especialista', 'Enfermero/a General', 'Enfermero'].includes(rangoActual)) {
      lista.push(
        { id: "Estudiante (En Espera)", label: "[EST] 『📘』Estudiante ➔ En Espera de Rama" },
        { id: "Interno/a (En Espera)", label: "[INT] 『📝』Interno/a ➔ En Espera de Rama (Doble)" },
        { id: "Estudiante (Cirugía)", label: "[EST] 『📘』Estudiante ➔ Cirugía" },
        { id: "Interno/a (Cirugía)", label: "[INT] 『📝』Interno/a ➔ Cirugía (Doble)" },
        { id: "Estudiante (Medicina)", label: "[EST] 『📘』Estudiante ➔ Medicina" },
        { id: "Interno/a (Medicina)", label: "[INT] 『📝』Interno/a ➔ Medicina (Doble)" }
      );
    }
  } else {
    lista = RANGOS_EVALUACION.filter(r => r.escala === 'medica').map(r => ({ id: r.id, label: etiquetaConPrefijo(r.id, r.label) }));
    lista.push(
      { id: "Supervisor", label: "[SUP] 🛡️ Supervisor ➔ Coordinación" },
      { id: "Coordinador", label: "[COORD] 👑 Coordinador ➔ Coordinación" },
      { id: "Jefe de Cirugía", label: "[JFA] 🥼✂️ Jefe de Cirugía" },
      { id: "Jefa de Cirugía", label: "[JFA] 🥼✂️ Jefa de Cirugía" },
      { id: "Jefe de Medicina", label: "[JFA] 🥼💊 Jefe de Medicina" },
      { id: "Director de Enfermería", label: "[JFA] 🥼💉 Director de Enfermería" },
      { id: "Jefe de Formaciones", label: "[JFA] 🥼📚 Jefe de Formaciones" },
      { id: "Subdirectora", label: "[JFA] 🩺🏢 Subdirectora" },
      { id: "Enfermero/a Especialista (Bajar)", label: "[ENF.E] 『🧵』Bajar a Enfermería Especialista" },
      { id: "Celador/a (Bajar)", label: "[Celador] 『👀』Bajar a Escala Básica" }
    );
  }
  if (!lista.some(r => r.id === postularSeleccionado) && postularSeleccionado) {
    lista.push({ id: postularSeleccionado, label: postularSeleccionado });
  }
  return lista.map(r => `<option value="${escHtml(r.id)}" ${r.id === postularSeleccionado ? 'selected' : ''}>${escHtml(r.label)}</option>`).join('');
}

function generarOpcionesActual(jefaturaActual, actualSeleccionado) {
  const base = jefaturaActual === 'enfermeria'
    ? [...RANGOS_ESCALA_BASICA, ...RANGOS_ESCALA_ENFERMERIA, { id: "Estudiante", label: "『📘』Estudiante (En Espera)" }, { id: "Interno/a", label: "『📝』Interno/a (En Espera)" }]
    : RANGOS_EVALUACION.filter(r => r.escala === 'medica');
  const lista = base.map(r => ({ id: r.id, label: etiquetaConPrefijo(r.id, r.label) }));
  if (!lista.some(r => r.id === actualSeleccionado) && actualSeleccionado) {
    lista.push({ id: actualSeleccionado, label: actualSeleccionado });
  }
  return lista.map(r => `<option value="${escHtml(r.id)}" ${r.id === actualSeleccionado ? 'selected' : ''}>${escHtml(r.label)}</option>`).join('');
}

function renderizarFilaEvaluacion(r, index, jefaturaId, colorTexto) {
  const esEnfermeria = jefaturaId === 'enfermeria';
  const opcionesPostular = generarOpcionesPostular(r.rango_actual, r.examen, jefaturaId, r.rango_postular);
  const opcionesActual = generarOpcionesActual(jefaturaId, r.rango_actual);
  const semaforoCasilla = obtenerClaseSemaforoCasilla(r.horas_semana);
  const claseFaltaTd = r.faltas === 'WARN' ? 'td-falta-warn' : (r.faltas === 'DESPIDO' ? 'td-falta-despido' : '');
  const infoWarn = r.faltas === 'WARN' ? calcularInfoAntiguedadWarn(r.fecha_warn) : null;
  const estadoActual = r.estado || 'Activo';
  const claseEstadoBadge = estadoActual === 'Ausencia' ? 'badge-estado-ausente' : (estadoActual === 'Excedencia' ? 'badge-estado-excedencia' : (estadoActual === 'Baja' ? 'badge-estado-baja' : 'badge-estado-activo'));
  const maxFecha = new Date().toISOString().split('T')[0];
  const prueba = calcularEstadoPrueba(r.fecha_ingreso, r.descripcion);
  const esExamenPendiente = r.examen === 'PENDIENTE';
  const esLimbo = (r.rango_actual === 'Estudiante' || r.rango_actual === 'Interno/a') && jefaturaId === 'enfermeria';
  const claseFilaGlobal = esLimbo ? 'fluid-row fila-limbo transition' : (esExamenPendiente ? 'fluid-row fila-ascenso-condicionado transition' : 'fluid-row hover:bg-zinc-900/60 transition');

  const rangoDestinoLimpio = String(r.rango_postular || r.rango_actual || '').replace(/\s*\((En Espera|Cirugía|Medicina|Bajar|Doble)\)/gi, '').trim();
  const salto = (JERARQUIA_MENOR_A_MAYOR[rangoDestinoLimpio] || 0) - (JERARQUIA_MENOR_A_MAYOR[r.rango_actual] || 0);
  const badgeSalto = salto >= 2 ? `<span class="text-[10px] font-black px-1.5 py-0.5 rounded bg-pink-500/30 text-pink-200 border border-pink-400/50">X${salto}</span>` : '';

  return `
    <tr class="${claseFilaGlobal}">
      <td class="fluid-td text-center font-mono-code font-bold text-zinc-500">${index + 1}</td>
      <td class="fluid-td font-mono-code text-zinc-400">
        <input type="text" value="${escHtml(r.discord_id || 'N/A')}" oninput="this.value = this.value.replace(/[^0-9]/g, '')" onblur="editarCampo(${r.id}, 'discord_id', this.value)" class="cell-input font-mono-code text-xs">
      </td>
      <td class="fluid-td font-semibold text-white">
        <div class="flex items-center gap-1.5 flex-wrap">
          <input type="text" value="${escHtml(r.nombre)}" onblur="editarCampo(${r.id}, 'nombre', this.value)" class="cell-input font-bold text-white text-sm flex-1">
          ${badgeSalto}
          ${esLimbo ? `<span class="text-indigo-300 text-[10px] font-black px-1.5 py-0.5 rounded bg-indigo-500/25 border border-indigo-400/50">⏳ Espera Rama</span>` : ''}
          ${esExamenPendiente ? `<span class="text-orange-400 text-xs" title="Condicionado a Examen">⚠️</span>` : ''}
          ${prueba.enPrueba ? `<span class="text-amber-400 text-xs" title="Día ${prueba.diasPasados}/4">⏳ D${prueba.diasPasados}</span>` : ''}
        </div>
      </td>
      <td class="fluid-td">
        <select onchange="editarCampo(${r.id}, 'rango_actual', this.value)" class="cell-input font-bold ${colorTexto}">${opcionesActual}</select>
      </td>
      <td class="fluid-td">
        <select onchange="editarCampo(${r.id}, 'rango_postular', this.value)" class="cell-input font-bold text-pink-300">${opcionesPostular}</select>
      </td>
      <td class="fluid-td text-center">
        <select onchange="editarCampo(${r.id}, 'estado', this.value)" class="cell-input font-bold text-center text-xs py-1 rounded-lg ${claseEstadoBadge}">
          <option value="Activo" ${estadoActual === 'Activo' ? 'selected' : ''}>🟢 Activo</option>
          <option value="Ausencia" ${estadoActual === 'Ausencia' ? 'selected' : ''}>🟡 Ausencia</option>
          <option value="Excedencia" ${estadoActual === 'Excedencia' ? 'selected' : ''}>🟠 Excedencia</option>
          <option value="Baja" ${estadoActual === 'Baja' ? 'selected' : ''}>🔴 Baja</option>
        </select>
      </td>
      <td class="fluid-td text-center ${claseFaltaTd}">
        <select onchange="editarCampo(${r.id}, 'faltas', this.value)" class="cell-input font-black text-center text-xs">
          <option value="NINGUNA" ${r.faltas === 'NINGUNA' ? 'selected' : ''}>—</option>
          <option value="WARN" ${r.faltas === 'WARN' ? 'selected' : ''}>WARN</option>
          <option value="DESPIDO" ${r.faltas === 'DESPIDO' ? 'selected' : ''}>DESPIDO</option>
        </select>
        ${infoWarn ? `<div class="mt-1"><span class="text-[10px] font-mono-code font-bold text-amber-200 bg-black/50 px-1.5 py-0.5 rounded border border-amber-400/40">${infoWarn.textoCorto}</span></div>` : ''}
      </td>
      <td class="fluid-td text-center">
        <input type="text" value="${escHtml(r.horas_semana || '')}" placeholder="00:00 HRS" oninput="this.value = this.value.replace(/[^0-9:]/g, '')" onblur="editarCampo(${r.id}, 'horas_semana', this.value)" class="cell-input text-center font-mono-code font-black rounded-lg py-1 px-2 ${semaforoCasilla}">
      </td>
      ${esEnfermeria ? `
      <td class="fluid-td text-center">
        <select onchange="editarCampo(${r.id}, 'examen', this.value)" class="cell-input font-bold text-center ${esExamenPendiente ? 'text-orange-400 bg-orange-900/30' : ''}">
          <option value="NO APLICA" ${r.examen === 'NO APLICA' ? 'selected' : ''}>NO APLICA</option>
          <option value="PENDIENTE" ${r.examen === 'PENDIENTE' ? 'selected' : ''}>PENDIENTE</option>
          <option value="REALIZADO" ${r.examen === 'REALIZADO' ? 'selected' : ''}>REALIZADO</option>
        </select>
      </td>` : ''}
      <td class="fluid-td text-center">
        <input type="date" value="${escHtml(r.fecha_ingreso || '')}" max="${maxFecha}" onchange="editarCampo(${r.id}, 'fecha_ingreso', this.value)" class="cell-input text-center font-mono-code text-xs text-zinc-300">
      </td>
      <td class="fluid-td">
        <textarea rows="2" onblur="editarCampo(${r.id}, 'descripcion', this.value)" class="cell-input text-zinc-300 text-xs resize-y min-h-[45px] bg-black/40 border border-zinc-800 rounded-lg p-2">${escHtml(r.descripcion || '')}</textarea>
      </td>
      <td class="fluid-td text-right">
        <button onclick="eliminarRegistro(${r.id})" class="text-rose-400 hover:text-rose-300 font-bold bg-rose-500/10 px-2.5 py-1 rounded text-xs">Eliminar</button>
      </td>
    </tr>
  `;
}

function inicializarEstructuraHtml() {
  const container = document.getElementById('contenedor-secciones');
  const hoy = new Date().toISOString().split('T')[0];

  container.innerHTML = JEFATURAS.map(j => {
    const esEnfermeria = j.id === 'enfermeria';
    return `
      <section id="seccion-${j.id}" class="hidden space-y-4 tab-animada">
        <div class="card-ems p-6 rounded-3xl space-y-5 border-l-4 ${j.colorBorde}">
          <div class="flex flex-wrap justify-between items-center gap-4 border-b border-zinc-800 pb-4">
            <div>
              <h2 class="text-2xl font-black text-white uppercase tracking-wider">${j.titulo}</h2>
              <div class="flex flex-wrap items-center gap-2 mt-1">
                <span id="badgeEstadoTabla_${j.id}" class="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-rose-950/80 text-rose-300 border border-rose-500/40">🔴 Tabla No Lista / En Revisión</span>
                <span id="badgeEmsSemana_${j.id}" class="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-amber-950/80 text-amber-300 border border-amber-500/40">🌟 EMS de la Semana: Sin designar</span>
              </div>
            </div>
            <button onclick="toggleTablaLista('${j.id}')" id="btnTablaLista_${j.id}" class="bg-zinc-800 hover:bg-zinc-700 text-emerald-300 border border-emerald-500/40 px-3.5 py-2 rounded-xl text-xs font-black uppercase">✅ Marcar Tabla Lista</button>
          </div>

          <div class="bg-amber-950/20 p-4 rounded-2xl border border-amber-500/30 flex flex-wrap items-end justify-between gap-3 text-xs">
            <div class="flex-1 min-w-[260px]">
              <label class="block font-black text-amber-300 mb-1 text-[11px] uppercase">🌟 Designar EMS de la Semana (+$200k)</label>
              <select id="selectEmsSemana_${j.id}" class="w-full input-ems px-3 py-2 rounded-xl font-bold text-white"><option value="">-- Seleccionar --</option></select>
            </div>
            <button onclick="designarEmsDeLaSemana('${j.id}')" class="bg-amber-500 hover:bg-amber-400 text-black font-black px-5 py-2.5 rounded-xl uppercase text-xs">🏆 Confirmar EMS Semana</button>
          </div>

          <div class="bg-black/50 p-4 rounded-2xl border border-zinc-800 flex flex-wrap items-end gap-3 text-xs">
            <div class="w-48">
              <label class="block font-bold text-zinc-400 mb-1 text-[11px] uppercase">Discord ID</label>
              <input type="text" id="discord_${j.id}" placeholder="4239841..." oninput="this.value = this.value.replace(/[^0-9]/g, '')" class="w-full input-ems px-3 py-2.5 rounded-xl font-mono-code text-sm">
            </div>
            <div class="flex-1 min-w-[240px]">
              <label class="block font-bold text-zinc-400 mb-1 text-[11px] uppercase">Nombre Completo (IC)</label>
              <input type="text" id="nombre_${j.id}" placeholder="Dr. Mark Sloan" class="w-full input-ems px-3 py-2.5 rounded-xl font-bold text-sm">
            </div>
            <div class="w-44">
              <label class="block font-bold text-zinc-400 mb-1 text-[11px] uppercase">Fecha de Ingreso</label>
              <input type="date" id="fechaIngreso_${j.id}" max="${hoy}" value="${hoy}" class="w-full input-ems px-3 py-2.5 rounded-xl text-xs font-bold text-zinc-300">
            </div>
            <button onclick="agregarPersonalRapido('${j.id}')" class="btn-origen px-6 py-2.5 rounded-xl uppercase text-xs">+ AGREGAR</button>
          </div>

          ${esEnfermeria ? `
            <div class="space-y-6 pt-2">
              <div class="rounded-2xl border border-zinc-800 overflow-hidden">
                <table class="fluid-table">
                  <thead><tr class="bg-emerald-950/60 text-emerald-200"><th class="fluid-th text-center w-12">#</th><th class="fluid-th w-36">DISCORD</th><th class="fluid-th w-1/4">NOMBRE</th><th class="fluid-th w-52">ROL ACTUAL</th><th class="fluid-th w-56">ROL DESTINO</th><th class="fluid-th text-center w-36">ESTADO</th><th class="fluid-th text-center w-36">WARNS</th><th class="fluid-th text-center w-36">HORAS</th><th class="fluid-th text-center w-32">EXAMEN</th><th class="fluid-th text-center w-32">INGRESO</th><th class="fluid-th w-1/4">NOTAS</th><th class="fluid-th text-right w-20">ACCIÓN</th></tr></thead>
                  <tbody id="cuerpoTabla_enfermeria_basica"></tbody>
                </table>
              </div>
              <div class="rounded-2xl border border-zinc-800 overflow-hidden">
                <table class="fluid-table">
                  <thead><tr class="bg-teal-950/60 text-teal-200"><th class="fluid-th text-center w-12">#</th><th class="fluid-th w-36">DISCORD</th><th class="fluid-th w-1/4">NOMBRE</th><th class="fluid-th w-52">ROL ACTUAL</th><th class="fluid-th w-56">ROL DESTINO</th><th class="fluid-th text-center w-36">ESTADO</th><th class="fluid-th text-center w-36">WARNS</th><th class="fluid-th text-center w-36">HORAS</th><th class="fluid-th text-center w-32">EXAMEN</th><th class="fluid-th text-center w-32">INGRESO</th><th class="fluid-th w-1/4">NOTAS</th><th class="fluid-th text-right w-20">ACCIÓN</th></tr></thead>
                  <tbody id="cuerpoTabla_enfermeria_general"></tbody>
                </table>
              </div>
            </div>
          ` : `
            <div class="rounded-2xl border border-zinc-800 overflow-hidden">
              <table class="fluid-table">
                <thead><tr class="${j.colorHeader}"><th class="fluid-th text-center w-12">#</th><th class="fluid-th w-36">DISCORD</th><th class="fluid-th w-1/4">NOMBRE</th><th class="fluid-th w-52">ROL ACTUAL</th><th class="fluid-th w-56">ROL DESTINO</th><th class="fluid-th text-center w-36">ESTADO</th><th class="fluid-th text-center w-36">WARNS</th><th class="fluid-th text-center w-36">HORAS</th><th class="fluid-th text-center w-32">INGRESO</th><th class="fluid-th w-1/4">NOTAS</th><th class="fluid-th text-right w-20">ACCIÓN</th></tr></thead>
                <tbody id="cuerpoTabla_${j.id}"></tbody>
              </table>
            </div>
          `}
        </div>
      </section>
    `;
  }).join('');

  const selForm = document.getElementById('formRango');
  if (selForm) selForm.innerHTML = TODOS_LOS_RANGOS.filter(r => r.escala !== 'limbo').map(r => `<option value="${r.id}">${r.label}</option>`).join('');
  const selDesp = document.getElementById('despRango');
  if (selDesp) selDesp.innerHTML = TODOS_LOS_RANGOS.filter(r => r.escala !== 'limbo').map(r => `<option value="${r.id}">${r.label}</option>`).join('');
  const elAspFecha = document.getElementById('aspFecha');
  if (elAspFecha) elAspFecha.value = hoy;
}

function actualizarUIUsuario() {
  if (!usuarioActual) return;
  document.getElementById('seccion-auth').classList.add('hidden');
  const nombreSrv = obtenerNombreServidorDiscord(usuarioActual);

  const customPermisos = (usuarioActual.permisos_custom || '').trim();
  if (usuarioActual.rango === 'Sin Rango (Pendiente)' && !customPermisos && usuarioActual.rol !== 'admin') {
    document.getElementById('navBarContenedor').classList.add('hidden');
    document.getElementById('seccion-pendiente').classList.remove('hidden');
    document.getElementById('lblUsuarioPendiente').innerText = `${nombreSrv} (${usuarioActual.discord_id})`;
    document.getElementById('userInfo').innerHTML = `
      <span class="text-white font-bold">${escHtml(nombreSrv)}</span>
      <span class="bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2 py-0.5 rounded-lg text-[10px] font-black uppercase">Pendiente</span>
      <button onclick="cerrarSesionDiscord()" class="text-rose-400 font-bold ml-2">Salir</button>
    `;
    return;
  }

  document.getElementById('seccion-pendiente').classList.add('hidden');
  const nav = document.getElementById('navBarContenedor');
  nav.classList.remove('hidden');

  const avatarHtml = usuarioActual.avatar_url
    ? `<img src="${escHtml(usuarioActual.avatar_url)}" alt="Avatar" class="w-7 h-7 rounded-full border border-pink-400/50 object-cover">`
    : '';

  document.getElementById('userInfo').innerHTML = `
    <div class="flex items-center gap-2 bg-black/50 px-3 py-1 rounded-2xl border border-zinc-800">
      ${avatarHtml}
      <span class="text-white font-bold">${escHtml(nombreSrv)}</span>
      ${obtenerBadgeRango(usuarioActual.rango)}
    </div>
    <button onclick="abrirModalMiPerfil()" class="bg-zinc-800 hover:bg-zinc-700 text-pink-300 px-3 py-1 rounded-xl font-bold text-xs border border-pink-500/30">👤 Mi Perfil</button>
    <button onclick="cerrarSesionDiscord()" class="text-pink-400 hover:text-pink-300 font-bold">Salir</button>
  `;

  let primeraPestana = null;
  let htmlNav = '';
  const agregarBtn = (id, label, clsExtra = '') => {
    htmlNav += `<button onclick="cambiarPestana('${id}')" id="tab-${id}" class="tab-btn px-5 py-2.5 rounded-xl font-bold text-xs btn-tab-inactive ${clsExtra}">${label}</button>`;
    if (!primeraPestana) primeraPestana = id;
  };

  JEFATURAS.forEach(j => { if (tienePermisoModulo(j.id)) agregarBtn(j.id, j.tituloNav); });
  if (tienePermisoModulo('formaciones')) agregarBtn('formaciones', '📚 FORMACIONES', 'text-amber-400');
  if (tienePermisoModulo('coordinacion')) agregarBtn('coordinacion', '🛡️ COORDINACIÓN', 'text-pink-300');
  if (tienePermisoModulo('pagos')) agregarBtn('pagos', '💰 TESORERÍA & PAGOS', 'text-emerald-400');
  if (tienePermisoModulo('censo')) agregarBtn('censo', '🩺 CENSO GENERAL', 'text-rose-400');
  if (tienePermisoModulo('despidos')) agregarBtn('despidos', '🚪 HISTORIAL DESPIDOS', 'text-red-400');
  if (tienePermisoModulo('botconfig')) agregarBtn('botconfig', '🤖 BOT APODOS Y ROLES', 'text-indigo-300');
  if (esDirector()) agregarBtn('admin', '⚙️ PANEL CUENTAS', 'text-red-400');

  nav.innerHTML = htmlNav;

  cargarConfigBot().then(() => {
    cargarTablas();
    cargarFormaciones();
    cargarLimboFormaciones();
    cargarCoordinacion();
    cargarEstadosTablasListas();
    cargarCensoGeneral();
    cargarDespidos();
    if (tieneAccesoTesoreria()) cargarPagos();
    if (tienePermisoModulo('botconfig')) cargarPreviewCambiosBot();
  });

  if (primeraPestana) cambiarPestana(primeraPestana);
  socket.emit('user_connected', usuarioActual);
}

function cambiarPestana(pestana) {
  const todas = [...JEFATURAS.map(j => j.id), 'formaciones', 'coordinacion', 'pagos', 'censo', 'despidos', 'botconfig', 'admin'];
  todas.forEach(p => {
    const sec = document.getElementById(`seccion-${p}`);
    if (sec) { sec.classList.add('hidden'); sec.classList.remove('tab-animada'); }
    const btn = document.getElementById(`tab-${p}`);
    if (btn) btn.className = 'tab-btn px-5 py-2.5 rounded-xl font-bold text-xs btn-tab-inactive';
  });

  const secActiva = document.getElementById(`seccion-${pestana}`);
  if (secActiva) { secActiva.classList.remove('hidden'); secActiva.classList.add('tab-animada'); }
  const btnActivo = document.getElementById(`tab-${pestana}`);
  if (btnActivo) btnActivo.className = 'tab-btn px-5 py-2.5 rounded-xl font-bold text-xs btn-origen text-white';

  if (pestana === 'formaciones') { cargarFormaciones(); cargarLimboFormaciones(); }
  if (pestana === 'coordinacion') cargarCoordinacion();
  if (pestana === 'pagos' && tieneAccesoTesoreria()) cargarPagos();
  if (pestana === 'censo') cargarCensoGeneral();
  if (pestana === 'despidos') cargarDespidos();
  if (pestana === 'botconfig') cargarConfigBot().then(cargarPreviewCambiosBot);
  if (pestana === 'admin') { cargarGestionAdmin(); cargarConfigBot(); }
}

async function abrirModalMiPerfil() {
  if (!usuarioActual) return;
  const nombreSrv = obtenerNombreServidorDiscord(usuarioActual);
  Swal.fire({
    title: '👤 Perfil Guardado de Discord',
    html: `
      <div class="text-left space-y-2.5 mt-3 text-sm bg-black/40 p-5 rounded-2xl border border-zinc-800">
        <p><strong class="text-pink-400">Nombre en Servidor Discord:</strong> <span class="text-white font-bold">${escHtml(nombreSrv)}</span></p>
        <p><strong class="text-pink-400">Usuario Discord:</strong> <span class="text-zinc-300 font-mono-code">@${escHtml(usuarioActual.discord_username || usuarioActual.usuario)}</span></p>
        <p><strong class="text-pink-400">Discord ID:</strong> <span class="text-zinc-300 font-mono-code">${escHtml(usuarioActual.discord_id)}</span></p>
        <p><strong class="text-pink-400">Rango Asignado:</strong> <span class="text-white">${escHtml(usuarioActual.rango)}</span></p>
        <p><strong class="text-pink-400">Permisos Extra:</strong> <span class="text-indigo-300">${escHtml(usuarioActual.permisos_custom || 'Estándar por rango')}</span></p>
      </div>
    `,
    customClass: { popup: 'swal-dark-ems' },
    confirmButtonColor: '#ec4899'
  });
}

// =========================================================================
// BOT: SEPARADORES, WARN, BAJA/CIUDADANÍA, CANALES, CATÁLOGO Y PREVIEW
// =========================================================================

async function cargarConfigBot() {
  const data = await apiFetch('/api/bot/config');
  if (!data) return;
  cacheCatalogoRoles = Array.isArray(data.catalogo) ? data.catalogo : [];
  cacheReglasBot = Array.isArray(data.reglas) ? data.reglas : [];
  cacheConfigSistema = data.sistema || {};

  const mapInputs = {
    cfgSepBasica: 'bot_sep_basica',
    cfgSepEnfermeria: 'bot_sep_enfermeria',
    cfgSepClinica: 'bot_sep_clinica',
    cfgSepCoordinacion: 'bot_sep_coordinacion',
    cfgSepJefatura: 'bot_sep_jefatura',
    cfgRolAdminInterna: 'bot_rol_admin_interna',
    cfgRolEscalaCirugia: 'bot_rol_escala_cirugia',
    cfgRolEscalaMedicina: 'bot_rol_escala_medicina',
    cfgRolMiembroEms: 'bot_rol_miembro_ems',
    cfgCanalDireccion: 'bot_canal_direccion',
    cfgSepEventuales: 'bot_sep_eventuales',
    cfgRolWarn: 'bot_rol_warn',
    cfgSepCiudadania: 'bot_sep_ciudadania',
    cfgRolCiudadano: 'bot_rol_ciudadano',
    cfgPrefijoBaja: 'bot_prefijo_baja',
    inputCanalPruebas: 'bot_canal_pruebas',
    inputCanalOficial: 'bot_canal_oficial'
  };

  Object.entries(mapInputs).forEach(([elId, key]) => {
    const el = document.getElementById(elId);
    if (el && cacheConfigSistema[key] !== undefined) el.value = cacheConfigSistema[key];
  });

  renderizarCatalogoRoles();
  renderizarTablaReglasBot();
}

async function guardarSeparadoresYBase() {
  const payload = {
    bot_sep_basica: (document.getElementById('cfgSepBasica')?.value || '').replace(/\D/g, ''),
    bot_sep_enfermeria: (document.getElementById('cfgSepEnfermeria')?.value || '').replace(/\D/g, ''),
    bot_sep_clinica: (document.getElementById('cfgSepClinica')?.value || '').replace(/\D/g, ''),
    bot_sep_coordinacion: (document.getElementById('cfgSepCoordinacion')?.value || '').replace(/\D/g, ''),
    bot_sep_jefatura: (document.getElementById('cfgSepJefatura')?.value || '').replace(/\D/g, ''),
    bot_rol_admin_interna: (document.getElementById('cfgRolAdminInterna')?.value || '').replace(/\D/g, ''),
    bot_rol_escala_cirugia: (document.getElementById('cfgRolEscalaCirugia')?.value || '').replace(/\D/g, ''),
    bot_rol_escala_medicina: (document.getElementById('cfgRolEscalaMedicina')?.value || '').replace(/\D/g, ''),
    bot_rol_miembro_ems: (document.getElementById('cfgRolMiembroEms')?.value || '').replace(/\D/g, ''),
    bot_canal_direccion: (document.getElementById('cfgCanalDireccion')?.value || '').replace(/\D/g, ''),
    bot_sep_eventuales: (document.getElementById('cfgSepEventuales')?.value || '').replace(/\D/g, ''),
    bot_rol_warn: (document.getElementById('cfgRolWarn')?.value || '').replace(/\D/g, ''),
    bot_sep_ciudadania: (document.getElementById('cfgSepCiudadania')?.value || '').replace(/\D/g, ''),
    bot_rol_ciudadano: (document.getElementById('cfgRolCiudadano')?.value || '').replace(/\D/g, ''),
    bot_prefijo_baja: (document.getElementById('cfgPrefijoBaja')?.value || '[BAJA]').trim()
  };

  const resp = await apiPost('/api/bot/sistema', payload);
  const data = await resp.json().catch(() => ({}));
  if (resp.ok) {
    await cargarConfigBot();
    await cargarPreviewCambiosBot();
    Notif.exito(data.message || "Configuración de separadores, Warn y Baja guardada.");
  } else {
    Notif.error(data.error || "No se pudo guardar la configuración.");
  }
}

async function guardarCanalesBot() {
  const bot_canal_pruebas = (document.getElementById('inputCanalPruebas')?.value || '').replace(/\D/g, '');
  const bot_canal_oficial = (document.getElementById('inputCanalOficial')?.value || '').replace(/\D/g, '');
  const resp = await apiPost('/api/bot/sistema', { bot_canal_pruebas, bot_canal_oficial });
  const data = await resp.json().catch(() => ({}));
  if (resp.ok) {
    await cargarConfigBot();
    Notif.exito(data.message || "IDs de canales del bot guardados.");
  } else {
    Notif.error(data.error || "No se pudieron guardar los canales.");
  }
}

function renderizarCatalogoRoles() {
  const cont = document.getElementById('listaCatalogoRoles');
  if (!cont) return;
  if (!cacheCatalogoRoles.length) {
    cont.innerHTML = '<span class="text-xs text-zinc-500 italic">Sin roles en el catálogo. Agrega uno arriba.</span>';
    return;
  }
  cont.innerHTML = cacheCatalogoRoles.map(r => `
    <div class="role-chip-preview" style="border-color:${escHtml(r.color)}55;">
      <span class="w-2.5 h-2.5 rounded-full" style="background:${escHtml(r.color)};"></span>
      <span style="color:${escHtml(r.color)};">${escHtml(r.nombre)}</span>
      <span class="font-mono-code text-[10px] text-zinc-400">(${escHtml(r.role_id)})</span>
      <button onclick="eliminarRolCatalogo(${r.id})" title="Quitar del catálogo" class="text-rose-400 hover:text-rose-300 font-black ml-1">✕</button>
    </div>
  `).join('');
}

async function agregarRolCatalogo() {
  const nombre = (document.getElementById('catRolNombre')?.value || '').trim();
  const role_id = (document.getElementById('catRolId')?.value || '').replace(/[^0-9]/g, '');
  const categoria = document.getElementById('catRolCategoria')?.value || 'rango';
  const color = document.getElementById('catRolColor')?.value || '#f472b6';

  if (!nombre || !role_id) return Notif.error("Escribe el nombre del rol y su ID numérico de Discord.");
  const resp = await apiPost('/api/bot/catalogo', { nombre, role_id, categoria, color });
  const data = await resp.json().catch(() => ({}));
  if (resp.ok) {
    document.getElementById('catRolNombre').value = '';
    document.getElementById('catRolId').value = '';
    await cargarConfigBot();
    Notif.exito("Rol agregado al catálogo.");
  } else {
    Notif.error(data.error || "No se pudo agregar el rol.");
  }
}

async function eliminarRolCatalogo(id) {
  if (!(await Notif.confirmar("¿Eliminar este rol del catálogo?"))) return;
  await apiDelete(`/api/bot/catalogo/${id}`);
  await cargarConfigBot();
}

function renderizarTablaReglasBot() {
  const tbody = document.getElementById('cuerpoTablaConfigBot');
  if (!tbody) return;
  if (!cacheReglasBot.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-zinc-500 italic">Cargando reglas...</td></tr>`;
    return;
  }

  const opcionesRol = (selId) => {
    const base = `<option value="">-- Sin rol asignado --</option>`;
    return base + cacheCatalogoRoles.map(r => `<option value="${escHtml(r.role_id)}" ${r.role_id === selId ? 'selected' : ''}>${escHtml(r.nombre)} (${escHtml(r.role_id)})</option>`).join('');
  };

  tbody.innerHTML = cacheReglasBot.map((regla, idx) => {
    const extrasActivos = (regla.roles_extra_ids || '').split(',').map(s => s.trim()).filter(Boolean);
    const checksExtra = cacheCatalogoRoles.filter(r => r.role_id !== regla.role_id).map(r => `
      <label class="inline-flex items-center gap-1 bg-black/50 border border-zinc-800 px-2 py-0.5 rounded-lg text-[10px] cursor-pointer">
        <input type="checkbox" class="chk-extra-bot-${idx} accent-pink-500" value="${escHtml(r.role_id)}" ${extrasActivos.includes(r.role_id) ? 'checked' : ''}>
        <span style="color:${escHtml(r.color)};">${escHtml(r.nombre)}</span>
      </label>
    `).join('');

    const ejemploApodo = construirApodoPreview('Mark Guerrero', regla.prefijo);
    const areaActual = regla.area || 'basica';

    return `
      <tr class="fluid-row">
        <td class="fluid-td font-bold text-white text-xs">${escHtml(regla.rango)}</td>
        <td class="fluid-td">
          <select id="botAreaSel-${idx}" class="input-ems px-2 py-1.5 rounded-xl text-[11px] font-bold text-sky-300 w-full">
            ${AREAS_BOT_OPTIONS.map(a => `<option value="${a.id}" ${areaActual === a.id ? 'selected' : ''}>${a.label}</option>`).join('')}
          </select>
        </td>
        <td class="fluid-td">
          <input type="text" id="botPrefijo-${idx}" value="${escHtml(regla.prefijo || '')}" placeholder="[AUX]"
                 oninput="actualizarEjemploApodo(${idx})"
                 class="input-ems px-2 py-1.5 rounded-xl font-mono-code font-bold text-amber-300 text-xs w-full">
        </td>
        <td class="fluid-td font-mono-code text-xs text-emerald-300" id="botEjemplo-${idx}">${escHtml(ejemploApodo)}</td>
        <td class="fluid-td">
          <select id="botRoleSel-${idx}" class="input-ems px-2 py-1.5 rounded-xl text-xs font-bold text-pink-200 w-full">
            ${opcionesRol(regla.role_id || '')}
          </select>
        </td>
        <td class="fluid-td">
          <div class="flex flex-wrap gap-1 max-h-20 overflow-y-auto">${checksExtra || '<span class="text-zinc-500 text-[10px]">Agrega roles al catálogo</span>'}</div>
        </td>
        <td class="fluid-td text-right">
          <button onclick="guardarReglaBot(${idx}, '${escHtml(regla.rango).replace(/'/g, "\\'")}')" class="btn-origen px-3 py-1.5 rounded-xl text-xs">Guardar</button>
        </td>
      </tr>
    `;
  }).join('');
}

function actualizarEjemploApodo(idx) {
  const pref = document.getElementById(`botPrefijo-${idx}`)?.value || '';
  const el = document.getElementById(`botEjemplo-${idx}`);
  if (el) el.innerText = construirApodoPreview('Mark Guerrero', pref);
}

async function guardarReglaBot(idx, rango) {
  const area = document.getElementById(`botAreaSel-${idx}`)?.value || 'basica';
  const prefijo = (document.getElementById(`botPrefijo-${idx}`)?.value || '').trim();
  const role_id = (document.getElementById(`botRoleSel-${idx}`)?.value || '').trim();
  const roles_extra_ids = Array.from(document.querySelectorAll(`.chk-extra-bot-${idx}:checked`)).map(c => c.value).join(',');

  const resp = await apiPut(`/api/bot/reglas/${encodeURIComponent(rango)}`, { area, prefijo, role_id, roles_extra_ids });
  const data = await resp.json().catch(() => ({}));
  if (resp.ok) {
    await cargarConfigBot();
    cargarTablas();
    cargarPreviewCambiosBot();
    Notif.exito(`Regla guardada para ${rango}.`);
  } else {
    Notif.error(data.error || "No se pudo guardar la regla.");
  }
}

function renderRolePillHtml(roleId, prefix = '') {
  const info = obtenerInfoRolCatalogo(roleId);
  const color = info?.color || '#9ca3af';
  const label = info?.nombre || roleId;
  return `<span class="dc-role-pill"><span class="dc-role-dot" style="background:${escHtml(color)};"></span><span>${escHtml(prefix)}${escHtml(label)}</span></span>`;
}

async function cargarPreviewCambiosBot() {
  const tbody = document.getElementById('cuerpoTablaPreviewBot');
  const countEl = document.getElementById('countCambiosBot');
  if (tbody) tbody.innerHTML = `<tr><td colspan="5" class="p-6 text-center text-zinc-400 text-xs">Consultando perfiles actuales en Discord...</td></tr>`;

  const data = await apiFetch('/api/bot/preview-cambios');
  cachePreviewBot = Array.isArray(data?.cambios) ? data.cambios : [];
  if (countEl) countEl.innerText = cachePreviewBot.length;

  if (!tbody) return;
  if (!cachePreviewBot.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="p-6 text-center text-zinc-500 italic text-xs">No hay ascensos, warns ni despidos pendientes en las tablas.</td></tr>`;
    return;
  }

  tbody.innerHTML = cachePreviewBot.map(c => {
    const listaPerfil = (c.roles_perfil_final && c.roles_perfil_final.length) ? c.roles_perfil_final : (c.roles_agregar || []);
    const rolesAddHtml = listaPerfil.map(rid => renderRolePillHtml(rid, c.accion === 'warn' ? '+ ' : '')).join(' ') || '<span class="text-zinc-500 text-xs">Ninguno (configura IDs arriba)</span>';

    let rolesDelHtml = (c.roles_quitar || []).map(rid => renderRolePillHtml(rid, '− ')).join(' ');
    if (!rolesDelHtml) {
      rolesDelHtml = c.accion === 'despido'
        ? '<span class="text-rose-300 text-xs font-bold">Todos los roles anteriores (deja solo Ciudadanía + Ciudadano)</span>'
        : '<span class="text-zinc-500 text-xs">Ninguno</span>';
    }

    let accionHtml = '';
    if (c.accion === 'despido') {
      accionHtml = `<span class="px-2 py-0.5 rounded bg-rose-500/25 text-rose-200 border border-rose-500/50 text-[10px] font-black uppercase">🚪 DESPIDO / BAJA</span><div class="text-zinc-400 text-[11px] mt-1">Era ${escHtml(c.rango_anterior)}</div>`;
    } else if (c.accion === 'warn') {
      accionHtml = `<span class="px-2 py-0.5 rounded bg-amber-500/25 text-amber-200 border border-amber-500/50 text-[10px] font-black uppercase">⚠️ WARN INACTIVIDAD</span><div class="text-zinc-400 text-[11px] mt-1">Solo agrega Eventuales + Warn</div>`;
    } else {
      const saltoTag = c.salto >= 2 ? `<span class="text-[10px] font-black bg-pink-500/30 text-pink-200 px-1.5 py-0.5 rounded ml-1">X${c.salto}</span>` : '';
      const warnExtra = c.con_warn ? `<span class="text-[10px] font-black bg-amber-500/30 text-amber-200 px-1.5 py-0.5 rounded ml-1">+WARN</span>` : '';
      accionHtml = `<span class="text-zinc-400">${escHtml(c.rango_anterior)}</span> <span class="text-pink-400 font-black mx-1">➔</span> <strong class="text-white">${escHtml(c.rango_nuevo)}</strong>${saltoTag}${warnExtra}`;
    }

    const apodoHtml = c.apodo_nuevo !== c.apodo_actual
      ? `<div class="text-zinc-400 line-through">${escHtml(c.apodo_actual)}</div><div class="${c.accion === 'despido' ? 'text-rose-300' : 'text-emerald-300'} font-bold">➔ ${escHtml(c.apodo_nuevo)}</div>`
      : `<div class="text-zinc-300">${escHtml(c.apodo_actual)}</div><div class="text-[10px] text-zinc-500">(Sin cambio de apodo)</div>`;

    const sinIdTag = !c.tiene_discord_valido ? `<span class="text-[10px] text-amber-300 block">⚠️ Sin Discord ID</span>` : '';

    return `
      <tr class="fluid-row">
        <td class="fluid-td font-mono-code text-xs text-zinc-300">${escHtml(c.discord_id || 'N/A')}${sinIdTag}</td>
        <td class="fluid-td text-xs">${accionHtml}</td>
        <td class="fluid-td font-mono-code text-xs">${apodoHtml}</td>
        <td class="fluid-td"><div class="flex flex-wrap gap-1">${rolesAddHtml}</div></td>
        <td class="fluid-td"><div class="flex flex-wrap gap-1">${rolesDelHtml}</div></td>
      </tr>
    `;
  }).join('');
}

// =========================================================================
// PREVISUALIZACIÓN DEL MENSAJE DEL BOT Y APLICAR CAMBIOS (SIN WEBHOOKS)
// =========================================================================

function generarResumenReporte(repRaw) {
  const r = repRaw || {};
  const nExp = (r.expulsados || []).length;
  const nInact = (r.inactividad || []).length;
  const nDesc = (r.descensos || []).length;
  const nEsp = (r.ascensosEspeciales || []).length;
  const nOp = Object.values(r.ascensosOperativa || {}).reduce((acc, arr) => acc + (arr ? arr.length : 0), 0);
  const nMed = Object.values(r.ascensosMedica || {}).reduce((acc, arr) => acc + (arr ? arr.length : 0), 0);
  const nBonos = (r.bonos50k || []).length + (r.bonos100k || []).length;
  return `📊 <strong>Resumen (${escHtml(r.fecha || '')}):</strong> ${nOp + nMed} ascensos médicos/operativos · ${nEsp} especiales · ${nExp} expulsados (BAJA) · ${nInact} inactividad (WARN) · ${nDesc} descensos · ${nBonos} bonos por horas.`;
}

function formatoTagUsuario(persona, incluirSalto = false) {
  if (!persona) return '—';
  const base = (persona.discord_id && persona.discord_id !== 'N/A' && String(persona.discord_id).trim() !== '')
    ? `<@${String(persona.discord_id).trim()}>`
    : `@${persona.nombre || 'Personal EMS'}`;
  const salto = Number(persona.salto || 1);
  return (incluirSalto && salto >= 2) ? `${base} X${salto}` : base;
}

function normalizarObjetoReporte(repRaw) {
  const hoy = new Date().toISOString().split('T')[0];
  const r = repRaw || {};
  return {
    fecha: r.fecha || hoy,
    expulsados: Array.isArray(r.expulsados) ? r.expulsados : [],
    inactividad: Array.isArray(r.inactividad) ? r.inactividad : [],
    descensos: Array.isArray(r.descensos) ? r.descensos : [],
    ascensosOperativa: {
      "Auxiliar de Enfermería": r.ascensosOperativa?.["Auxiliar de Enfermería"] || [],
      "Enfermero": r.ascensosOperativa?.["Enfermero"] || [],
      "Enfermero/a General": r.ascensosOperativa?.["Enfermero/a General"] || [],
      "Enfermero/a Especialista": r.ascensosOperativa?.["Enfermero/a Especialista"] || []
    },
    ascensosMedica: {
      "Estudiante (En Espera)": r.ascensosMedica?.["Estudiante (En Espera)"] || [],
      "Estudiante": r.ascensosMedica?.["Estudiante"] || [],
      "Interno/a": r.ascensosMedica?.["Interno/a"] || [],
      "Residente": r.ascensosMedica?.["Residente"] || [],
      "Subespecialista": r.ascensosMedica?.["Subespecialista"] || [],
      "Especialista": r.ascensosMedica?.["Especialista"] || []
    },
    ascensosEspeciales: Array.isArray(r.ascensosEspeciales) ? r.ascensosEspeciales : [],
    emsSemana: {
      enfermeria: r.emsSemana?.enfermeria || null,
      medicina: r.emsSemana?.medicina || null,
      cirugia: r.emsSemana?.cirugia || null
    },
    bonos50k: Array.isArray(r.bonos50k) ? r.bonos50k : [],
    bonos100k: Array.isArray(r.bonos100k) ? r.bonos100k : []
  };
}

function construirTextoPlantillaDiscord(repRaw) {
  const rep = normalizarObjetoReporte(repRaw);
  const roleCirugia = getSysVal('bot_rol_escala_cirugia', '1489804255672926272');
  const roleMedicina = getSysVal('bot_rol_escala_medicina', '1485395813965238362');
  const roleMiembro = getSysVal('bot_rol_miembro_ems', '1485606548364464309');
  const canalDireccion = getSysVal('bot_canal_direccion', '1495794084009349394');

  const expTxt = rep.expulsados.length ? rep.expulsados.map(x => formatoTagUsuario(x)).join('\n') : '—';
  const inactTxt = rep.inactividad.length ? rep.inactividad.map(x => formatoTagUsuario(x)).join('\n') : '—';
  const descTxt = rep.descensos.length
    ? rep.descensos.map(x => `${formatoTagUsuario(x)}------ ${obtenerMencionRolPorRango(x.rango_nuevo)}`).join('\n')
    : '—';

  const opAux = rep.ascensosOperativa["Auxiliar de Enfermería"].map(x => formatoTagUsuario(x, true)).join('\n') || '—';
  const opEnf = rep.ascensosOperativa["Enfermero"].map(x => formatoTagUsuario(x, true)).join('\n') || '—';
  const opGen = rep.ascensosOperativa["Enfermero/a General"].map(x => formatoTagUsuario(x, true)).join('\n') || '—';
  const opEsp = rep.ascensosOperativa["Enfermero/a Especialista"].map(x => formatoTagUsuario(x, true)).join('\n') || '—';

  const medEst = [...rep.ascensosMedica["Estudiante (En Espera)"], ...rep.ascensosMedica["Estudiante"]].map(x => formatoTagUsuario(x, true)).join('\n') || '—';
  const medInt = rep.ascensosMedica["Interno/a"].map(x => formatoTagUsuario(x, true)).join('\n') || '—';
  const medRes = rep.ascensosMedica["Residente"].map(x => formatoTagUsuario(x, true)).join('\n') || '—';
  const medSub = rep.ascensosMedica["Subespecialista"].map(x => formatoTagUsuario(x, true)).join('\n') || '—';
  const medEsp = rep.ascensosMedica["Especialista"].map(x => formatoTagUsuario(x, true)).join('\n') || '—';

  const emsEnf = rep.emsSemana.enfermeria ? formatoTagUsuario(rep.emsSemana.enfermeria) : 'Sin definir';
  const emsMed = rep.emsSemana.medicina ? formatoTagUsuario(rep.emsSemana.medicina) : 'Sin definir';
  const emsCir = rep.emsSemana.cirugia ? formatoTagUsuario(rep.emsSemana.cirugia) : 'Sin definir';

  const espTxt = rep.ascensosEspeciales.length
    ? rep.ascensosEspeciales.map(x => `${formatoTagUsuario(x)} ------ ${obtenerMencionRolPorRango(x.rango_nuevo)}`).join('\n')
    : '—';

  const bloqueBonos = [
    rep.bonos50k.map(x => formatoTagUsuario(x)).join('\n'),
    rep.bonos100k.map(x => formatoTagUsuario(x)).join('\n')
  ].filter(Boolean).join('\n') || '—';

  return `# 🔔 ASCENSOS / DESCENSOS 🔔

## 🚪 DESPIDOS
**❌ Expulsados**
${expTxt}

**📋 Inactividad**
${inactTxt}

**⬇️ Descensos**
${descTxt}

━━━━━━━━━━━━━━━━━━━━━━━

## 🏥 ÁREA OPERATIVA

**ASCENSO A ${obtenerMencionRolPorRango("Auxiliar de Enfermería")}**
${opAux}

**ASCENSO A ${obtenerMencionRolPorRango("Enfermero")}**
${opEnf}

**ASCENSO A ${obtenerMencionRolPorRango("Enfermero/a General")}**
${opGen}

**ASCENSO A ${obtenerMencionRolPorRango("Enfermero/a Especialista")}**
${opEsp}

━━━━━━━━━━━━━━━━━━━━━━━

## 🎓 ÁREA MÉDICA

**ASCENSO A ${obtenerMencionRolPorRango("Estudiante")}**
*Recuerden hacer sus selecciones de <@&${roleCirugia}> / <@&${roleMedicina}> abriendo un ticket en #🎫・contactar-jefatura*
${medEst}

**ASCENSO A ${obtenerMencionRolPorRango("Interno/a")}**
${medInt}

**ASCENSO A ${obtenerMencionRolPorRango("Residente")}**
${medRes}

**ASCENSO A ${obtenerMencionRolPorRango("Subespecialista")}**
${medSub}

**ASCENSO A ${obtenerMencionRolPorRango("Especialista")}**
${medEsp}

━━━━━━━━━━━━━━━━━━━━━━━

# 🌟 EMS DE LA SEMANA ENFERMERIA: ${emsEnf}
# 🌟 EMS DE LA SEMANA MEDICINA: ${emsMed}
# 🌟 EMS DE LA SEMANA CIRUGIA: ${emsCir}

# 🔔 ASCENSOS ESPECIALES 🔔
${espTxt}

## 🔔 BONOS POR HORAS 🔔
${bloqueBonos}

***🏆 Reconocimiento especial al miembro que destacó durante la semana por su esfuerzo, actividad y compromiso dentro del EMS.***

<@&${roleMiembro}>

# CUALQUIER DUDA SOBRE SU ASCENSO POR FAVOR ABRAN TICKET EN DIRECCION <#${canalDireccion}>`;
}

function construirMapaNombresPorDiscordId() {
  const mapa = new Map();
  cacheCensoGlobal.forEach(p => {
    const id = String(p.discord_id || '').replace(/\D/g, '');
    if (id) {
      const regla = obtenerReglaBot(p.rango_actual);
      mapa.set(id, construirApodoPreview(p.nombre, regla?.prefijo || ''));
    }
  });
  cachePreviewBot.forEach(c => {
    const id = String(c.discord_id || '').replace(/\D/g, '');
    if (id && c.apodo_nuevo) mapa.set(id, c.apodo_nuevo);
  });
  return mapa;
}

function renderizarPreviewVisualDesdeTexto() {
  const cont = document.getElementById('discordVisualPreview');
  const txt = document.getElementById('txtPlantillaDiscord')?.value || '';
  if (!cont) return;

  const mapaUsuarios = construirMapaNombresPorDiscordId();
  const canalDireccion = getSysVal('bot_canal_direccion', '1495794084009349394');

  const formatearInline = (lineaRaw) => {
    let s = escHtml(lineaRaw);
    s = s.replace(/&lt;@&amp;(\d+)&gt;/g, (_, rid) => {
      const info = obtenerInfoRolCatalogo(rid);
      return `<span class="discord-mention-role" style="--rc:${escHtml(info?.color || '#f472b6')};">@${escHtml(info?.nombre || 'Rol')}</span>`;
    });
    s = s.replace(/&lt;@(\d+)&gt;/g, (_, uid) => {
      const nombre = mapaUsuarios.get(uid) || `Usuario-${uid.slice(-4)}`;
      return `<span class="discord-mention-user">@${escHtml(nombre)}</span>`;
    });
    s = s.replace(/&lt;#(\d+)&gt;/g, (_, cid) => {
      const label = cid === canalDireccion ? '#├・🎫・contactar-direccion' : `#canal-${cid.slice(-4)}`;
      return `<span class="discord-mention-channel">${escHtml(label)}</span>`;
    });
    s = s.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong class="text-white">$1</strong>');
    s = s.replace(/\*([^*]+)\*/g, '<em class="text-zinc-200">$1</em>');
    return s;
  };

  cont.innerHTML = txt.split('\n').map(linea => {
    const trimmed = linea.trim();
    if (!trimmed) return '<div style="height:6px;"></div>';
    if (trimmed.startsWith('━━━')) return `<div class="discord-hr">${escHtml(trimmed)}</div>`;
    if (trimmed.startsWith('# ')) return `<div class="discord-h1">${formatearInline(trimmed.slice(2))}</div>`;
    if (trimmed.startsWith('## ')) return `<div class="discord-h2">${formatearInline(trimmed.slice(3))}</div>`;
    return `<div>${formatearInline(linea)}</div>`;
  }).join('');
}

function cambiarModoPreviewReporte(modo) {
  const esVisual = modo === 'visual';
  document.getElementById('panelPreviewVisual').classList.toggle('hidden', !esVisual);
  document.getElementById('panelPreviewTexto').classList.toggle('hidden', esVisual);
  document.getElementById('btnVerTabVisual').className = esVisual ? 'btn-origen px-3.5 py-2 rounded-xl text-xs uppercase' : 'bg-zinc-800 text-zinc-300 px-3.5 py-2 rounded-xl text-xs font-bold uppercase';
  document.getElementById('btnVerTabTexto').className = !esVisual ? 'btn-origen px-3.5 py-2 rounded-xl text-xs uppercase' : 'bg-zinc-800 text-zinc-300 px-3.5 py-2 rounded-xl text-xs font-bold uppercase';
  if (esVisual) renderizarPreviewVisualDesdeTexto();
}

function mostrarModalReporteAscensos(repRaw, esModoSimulacionPrevia = false) {
  const rep = normalizarObjetoReporte(repRaw);
  ultimoReporteSemanal = rep;
  document.getElementById('txtPlantillaDiscord').value = construirTextoPlantillaDiscord(rep);
  document.getElementById('resumenTextoReporte').innerHTML = generarResumenReporte(rep);
  renderizarPreviewVisualDesdeTexto();
  cambiarModoPreviewReporte('visual');

  const banner = document.getElementById('bannerConfirmacionCierre');
  banner.classList.toggle('hidden', !esModoSimulacionPrevia);
  document.getElementById('modalReporteAscensos').classList.remove('hidden');
}

function cerrarModalReporte() { document.getElementById('modalReporteAscensos').classList.add('hidden'); }

function copiarPlantillaDiscord() {
  const ta = document.getElementById('txtPlantillaDiscord');
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(ta.value);
  } else {
    ta.select();
    document.execCommand('copy');
  }
  Notif.exito("Mensaje copiado al portapapeles.");
}

async function iniciarFlujoCierreSemanalConPrueba() {
  await Promise.all([cargarConfigBot(), cargarPreviewCambiosBot()]);
  const res = await apiFetch('/api/ascensos/simular-cierre');
  if (!res || !res.reporte) return Notif.error("No se pudo generar la vista previa.");
  mostrarModalReporteAscensos(res.reporte, true);
}

async function enviarMensajePorBot(tipoDestino = 'pruebas') {
  const contenido = (document.getElementById('txtPlantillaDiscord')?.value || '').trim();
  if (!contenido) return Notif.error("El mensaje está vacío.");

  const esPruebas = tipoDestino === 'pruebas';
  const ok = await Notif.confirmar(
    esPruebas ? "🧪 ¿Enviar mensaje al Canal de Pruebas con el Bot?" : "🚀 ¿Publicar mensaje en el Canal Oficial con el Bot?",
    "El bot publicará exactamente el texto de la vista previa en el ID de canal configurado."
  );
  if (!ok) return;

  const resp = await apiPost('/api/bot/enviar-mensaje', { contenido, tipo: tipoDestino });
  const data = await resp.json().catch(() => ({}));
  if (resp.ok) Notif.exito(data.message);
  else Notif.error(data.error || "El bot no pudo enviar el mensaje.");
}

async function confirmarYAplicarCierreDefinitivo() {
  const aplicarBot = Boolean(document.getElementById('chkAplicarBotEnCierre')?.checked);
  const publicarMensaje = Boolean(document.getElementById('chkPublicarMensajeEnCierre')?.checked);
  const contenidoMensaje = (document.getElementById('txtPlantillaDiscord')?.value || '').trim();

  const detalles = [];
  if (aplicarBot) detalles.push("aplicará ascensos, warns y bajas en Discord");
  if (publicarMensaje) detalles.push("publicará el anuncio en el Canal Oficial");
  detalles.push("actualizará las tablas, archivará despidos y reiniciará horas");

  const ok = await Notif.confirmar("⚡ ¿Aplicar Todos los Cambios?", `El bot ${detalles.join(', ')}.`);
  if (!ok) return;

  const btn = document.getElementById('btnConfirmarCierreDefinitivo');
  const txtOrig = btn ? btn.innerText : '';
  if (btn) { btn.disabled = true; btn.innerText = '⏳ Aplicando cambios...'; }

  try {
    const resp = await apiPost('/api/ascensos/aplicar-todos-global', {
      aplicarBot,
      publicarMensaje,
      contenidoMensaje
    });
    const data = await resp.json().catch(() => ({}));
    if (resp.ok) {
      document.getElementById('bannerConfirmacionCierre').classList.add('hidden');
      if (data.reporte) mostrarModalReporteAscensos(data.reporte, false);
      await cargarPreviewCambiosBot();
      Notif.exito(data.message || "Cambios aplicados con éxito.");
    } else {
      Notif.error(data.error || "Error al aplicar cambios.");
    }
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = txtOrig; }
  }
}

async function verUltimoReporteGuardado() {
  await cargarConfigBot();
  const resp = await apiFetch('/api/ascensos/ultimo-reporte');
  if (resp && resp.reporte) mostrarModalReporteAscensos(resp.reporte, false);
  else Notif.error("Aún no hay reporte guardado.");
}

// =========================================================================
// TABLAS DE EVALUACIÓN, FORMACIONES, COORDINACIÓN, TESORERÍA, CENSO Y ADMIN
// =========================================================================

async function agregarPersonalRapido(jefaturaId) {
  const discord_id = (document.getElementById(`discord_${jefaturaId}`)?.value || '').replace(/[^0-9]/g, '');
  const nombre = (document.getElementById(`nombre_${jefaturaId}`)?.value || '').trim();
  const fecha_ingreso = document.getElementById(`fechaIngreso_${jefaturaId}`)?.value || new Date().toISOString().split('T')[0];
  if (!nombre) return Notif.error("Ingresa el nombre completo.");
  const resp = await apiPost('/api/ascensos', {
    jefatura: jefaturaId, discord_id: discord_id || 'N/A', nombre, fecha_ingreso,
    actualizado_por: obtenerNombreServidorDiscord(usuarioActual)
  });
  if (resp.ok) {
    document.getElementById(`discord_${jefaturaId}`).value = '';
    document.getElementById(`nombre_${jefaturaId}`).value = '';
    Notif.exito("Personal ingresado.");
  }
}

async function editarCampo(id, campo, valor) {
  const valFinal = campo === 'horas_semana' ? formatearTextoHoras(valor) : valor;
  await apiPut(`/api/ascensos/${id}`, { [campo]: valFinal });
}

async function eliminarRegistro(id) {
  if (!(await Notif.confirmar("¿Eliminar registro?", "Se retirará del departamento."))) return;
  await apiDelete(`/api/ascensos/${id}`);
}

async function cargarTablas() {
  const data = await apiFetch('/api/ascensos');
  cacheAscensosGlobal = Array.isArray(data) ? data : [];
  JEFATURAS.forEach(j => {
    const filtrados = cacheAscensosGlobal.filter(x => x.jefatura === j.id).sort((a, b) => (JERARQUIA_MENOR_A_MAYOR[a.rango_actual] || 99) - (JERARQUIA_MENOR_A_MAYOR[b.rango_actual] || 99));
    const selEms = document.getElementById(`selectEmsSemana_${j.id}`);
    if (selEms) {
      const prev = selEms.value;
      selEms.innerHTML = `<option value="">-- Seleccionar --</option>` + filtrados.map(p => `<option value="${p.id}">${escHtml(p.nombre)} (${escHtml(p.rango_actual)})</option>`).join('');
      if (prev) selEms.value = prev;
    }
    if (j.id === 'enfermeria') {
      const basica = filtrados.filter(x => x.rango_actual === 'Celador/a' || x.rango_actual === 'Auxiliar de Enfermería');
      const enf = filtrados.filter(x => x.rango_actual !== 'Celador/a' && x.rango_actual !== 'Auxiliar de Enfermería');
      const bEl = document.getElementById('cuerpoTabla_enfermeria_basica');
      const eEl = document.getElementById('cuerpoTabla_enfermeria_general');
      if (bEl) bEl.innerHTML = basica.length ? basica.map((r, i) => renderizarFilaEvaluacion(r, i, 'enfermeria', 'text-emerald-400')).join('') : `<tr><td colspan="12" class="p-6 text-center text-zinc-500 italic">Sin registros.</td></tr>`;
      if (eEl) eEl.innerHTML = enf.length ? enf.map((r, i) => renderizarFilaEvaluacion(r, i, 'enfermeria', 'text-teal-400')).join('') : `<tr><td colspan="12" class="p-6 text-center text-zinc-500 italic">Sin registros.</td></tr>`;
    } else {
      const cEl = document.getElementById(`cuerpoTabla_${j.id}`);
      if (cEl) cEl.innerHTML = filtrados.length ? filtrados.map((r, i) => renderizarFilaEvaluacion(r, i, j.id, j.colorTexto)).join('') : `<tr><td colspan="11" class="p-6 text-center text-zinc-500 italic">Sin registros.</td></tr>`;
    }
  });
}

async function toggleTablaLista(jefaturaId) {
  const resp = await apiPost('/api/control-tablas/toggle', { jefatura: jefaturaId, marcado_por: obtenerNombreServidorDiscord(usuarioActual) });
  const data = await resp.json().catch(() => ({}));
  if (resp.ok) Notif.exito(data.message || "Tabla actualizada.");
}

async function designarEmsDeLaSemana(jefaturaId) {
  const idSel = Number(document.getElementById(`selectEmsSemana_${jefaturaId}`)?.value || 0);
  const persona = cacheAscensosGlobal.find(x => x.id === idSel);
  if (!persona) return Notif.error("Selecciona un miembro.");
  const resp = await apiPost('/api/control-tablas/ems-semana', {
    jefatura: jefaturaId, nombre: persona.nombre, discord_id: persona.discord_id || 'N/A',
    rango: persona.rango_actual, horas_semana: persona.horas_semana || 'Destacado', registrado_por: obtenerNombreServidorDiscord(usuarioActual)
  });
  const data = await resp.json().catch(() => ({}));
  if (resp.ok) Notif.exito(data.message);
}

async function cargarEstadosTablasListas() {
  const data = await apiFetch('/api/control-tablas');
  if (!Array.isArray(data)) return;
  data.forEach(item => {
    const badge = document.getElementById(`badgeEstadoTabla_${item.jefatura}`);
    const badgeEms = document.getElementById(`badgeEmsSemana_${item.jefatura}`);
    if (badge) {
      badge.className = item.esta_lista === 1
        ? "px-2.5 py-0.5 rounded-lg text-xs font-bold bg-emerald-950/80 text-emerald-300 border border-emerald-500/40"
        : "px-2.5 py-0.5 rounded-lg text-xs font-bold bg-rose-950/80 text-rose-300 border border-rose-500/40";
      badge.innerText = item.esta_lista === 1 ? `🟢 Lista (${item.fecha_hora_mexico}) · ${item.marcado_por}` : "🔴 Tabla No Lista / En Revisión";
    }
    if (badgeEms) {
      badgeEms.innerText = item.ems_semana_nombre ? `🌟 EMS Semana: ${item.ems_semana_nombre} (+$200k)` : "🌟 EMS de la Semana: Sin designar";
    }
  });
}

async function ingresarAspiranteCelador() {
  const discord_id = (document.getElementById('aspDiscord')?.value || '').replace(/[^0-9]/g, '') || 'N/A';
  const nombre = (document.getElementById('aspNombre')?.value || '').trim();
  const fecha_ingreso = document.getElementById('aspFecha')?.value || new Date().toISOString().split('T')[0];
  const modalidad = document.getElementById('aspModalidad')?.value || 'directo';
  if (!nombre) return Notif.error("Ingresa el nombre del aspirante.");
  const autor = obtenerNombreServidorDiscord(usuarioActual);

  if (modalidad === 'limbo') {
    await apiPost('/api/formaciones/limbo', { discord_id, nombre, fecha_ingreso, notas: 'Pendiente de Instrucción IC', registrado_por: autor });
  } else {
    await apiPost('/api/ascensos', { jefatura: 'enfermeria', discord_id, nombre, fecha_ingreso, es_aspirante_formacion: true, actualizado_por: autor });
  }
  document.getElementById('aspDiscord').value = '';
  document.getElementById('aspNombre').value = '';
  Notif.exito("Aspirante registrado.");
}

async function cargarLimboFormaciones() {
  const data = await apiFetch('/api/formaciones/limbo');
  const cuerpo = document.getElementById('cuerpoTablaLimboFormaciones');
  const badgeCount = document.getElementById('countLimboFormaciones');
  if (badgeCount) badgeCount.innerText = `${Array.isArray(data) ? data.length : 0} Pendientes`;
  if (!cuerpo) return;
  if (!Array.isArray(data) || !data.length) {
    cuerpo.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-zinc-500 italic text-xs">Sin aspirantes en limbo.</td></tr>`;
    return;
  }
  cuerpo.innerHTML = data.map((a, i) => `
    <tr class="fluid-row fila-limbo">
      <td class="fluid-td text-center font-mono-code text-zinc-400">${i + 1}</td>
      <td class="fluid-td font-mono-code text-xs">${escHtml(a.discord_id || 'N/A')}</td>
      <td class="fluid-td font-bold text-white">${escHtml(a.nombre)}</td>
      <td class="fluid-td text-center font-mono-code text-xs">${escHtml(a.fecha_ingreso || '—')}</td>
      <td class="fluid-td text-xs text-indigo-200">${escHtml(a.notas || 'Pendiente IC')}</td>
      <td class="fluid-td text-xs text-zinc-400">${escHtml(a.registrado_por || 'Formaciones')}</td>
      <td class="fluid-td text-right">
        <button onclick="aprobarAspiranteLimbo(${a.id})" class="bg-emerald-600 hover:bg-emerald-500 text-white font-black px-2.5 py-1 rounded-lg text-[11px] uppercase">✅ Aprobar</button>
        <button onclick="eliminarAspiranteLimbo(${a.id})" class="text-rose-400 font-bold bg-rose-500/10 px-2 py-1 rounded-lg text-xs ml-1">✕</button>
      </td>
    </tr>
  `).join('');
}

async function aprobarAspiranteLimbo(id) {
  await apiPost(`/api/formaciones/limbo/${id}/aprobar`, { aprobado_por: obtenerNombreServidorDiscord(usuarioActual) });
  Notif.exito("Aspirante transferido a Enfermería.");
}

async function eliminarAspiranteLimbo(id) { await apiDelete(`/api/formaciones/limbo/${id}`); }

async function guardarNuevoInstructor() {
  const instructor = (document.getElementById('formInstructor')?.value || '').trim();
  const rango = document.getElementById('formRango')?.value || 'Formador';
  if (!instructor) return Notif.error("Ingresa el nombre del instructor.");
  const resp = await apiPost('/api/formaciones', { instructor, rango, actualizado_por: obtenerNombreServidorDiscord(usuarioActual) });
  if (resp.ok) { document.getElementById('formInstructor').value = ''; Notif.exito("Instructor registrado."); }
}

function calcularPagoInstantaneo(id, inputEl) {
  const cant = Math.max(0, parseInt(inputEl.value, 10) || 0);
  const el = document.getElementById(`totalPagoForm_${id}`);
  if (el) el.innerText = `$${(cant * 50000).toLocaleString('en-US')}`;
  clearTimeout(debounceTimers[id]);
  debounceTimers[id] = setTimeout(() => apiPut(`/api/formaciones/${id}`, { instrucciones_hechas: cant }), 350);
}

async function editarFormacionEnTabla(id, campo, valor) { await apiPut(`/api/formaciones/${id}`, { [campo]: valor }); }
async function eliminarFormacion(id) { if (await Notif.confirmar("¿Eliminar instructor?")) await apiDelete(`/api/formaciones/${id}`); }
async function ejecutarCorteSemanalFormaciones() {
  if (!(await Notif.confirmar("⚠️ ¿Liquidar Nómina de Formadores?"))) return;
  const resp = await apiPost('/api/formaciones/corte-semanal', { registrado_por: obtenerNombreServidorDiscord(usuarioActual) });
  const data = await resp.json().catch(() => ({}));
  if (resp.ok) Notif.exito(data.message || "Corte completado.");
}

async function cargarFormaciones() {
  const data = await apiFetch('/api/formaciones');
  const cuerpo = document.getElementById('cuerpoTablaFormaciones');
  if (!cuerpo) return;
  if (!Array.isArray(data) || !data.length) {
    cuerpo.innerHTML = `<tr><td colspan="8" class="p-6 text-center text-zinc-500 italic">Sin instructores registrados.</td></tr>`;
    return;
  }
  cuerpo.innerHTML = data.map((f, i) => `
    <tr class="fluid-row">
      <td class="fluid-td text-center font-mono-code text-zinc-500">${i + 1}</td>
      <td class="fluid-td font-bold text-white">${escHtml(f.instructor)}</td>
      <td class="fluid-td"><select onchange="editarFormacionEnTabla(${f.id}, 'rango', this.value)" class="cell-input text-pink-300 font-semibold">${TODOS_LOS_RANGOS.filter(r => r.escala !== 'limbo').map(r => `<option value="${escHtml(r.id)}" ${r.id === f.rango ? 'selected' : ''}>${escHtml(r.label)}</option>`).join('')}</select></td>
      <td class="fluid-td text-center"><input type="number" min="0" value="${f.instrucciones_hechas || 0}" oninput="calcularPagoInstantaneo(${f.id}, this)" class="cell-input text-center font-mono-code font-black text-yellow-400"></td>
      <td class="fluid-td text-center"><input type="number" min="0" value="${f.instrucciones_totales || 0}" onblur="editarFormacionEnTabla(${f.id}, 'instrucciones_totales', this.value)" class="cell-input text-center font-mono-code font-black text-sky-400"></td>
      <td class="fluid-td text-center font-mono-code font-black text-emerald-400" id="totalPagoForm_${f.id}">$${Number(f.total_pago || 0).toLocaleString('en-US')}</td>
      <td class="fluid-td"><textarea rows="2" onblur="editarFormacionEnTabla(${f.id}, 'notas', this.value)" class="cell-input text-xs bg-black/40 border border-zinc-800 rounded-lg p-2">${escHtml(f.notas || '')}</textarea></td>
      <td class="fluid-td text-right"><button onclick="eliminarFormacion(${f.id})" class="text-rose-400 font-bold bg-rose-500/10 px-2.5 py-1 rounded text-xs">Eliminar</button></td>
    </tr>
  `).join('');
}

function abrirSelectorPngCoordinacion(id) { document.getElementById(`filePngCoord_${id}`)?.click(); }

async function procesarSubidaPngCoordinacion(id, inputEl) {
  const file = inputEl.files[0];
  if (!file) return;
  if (!(file.type === 'image/png' || file.name.toLowerCase().endsWith('.png'))) return Notif.error("Solo formato .PNG.");
  const reader = new FileReader();
  reader.onload = async (ev) => {
    const resp = await apiPut(`/api/coordinacion/${id}`, { png_feedback: ev.target.result, nombre_png: file.name });
    if (resp.ok) Notif.exito(`PNG "${file.name}" guardado.`);
  };
  reader.readAsDataURL(file);
}

async function verPngCoordinacionInApp(id) {
  const data = await apiFetch(`/api/coordinacion/${id}/png`);
  if (!data || !data.png_feedback) return Notif.error("Sin captura PNG.");
  document.getElementById('modalPngTitulo').innerText = `🖼️ Evidencia: ${data.supervisor}`;
  document.getElementById('modalPngImagen').src = data.png_feedback;
  document.getElementById('modalVisorPng').classList.remove('hidden');
}

function cerrarModalVisorPng() { document.getElementById('modalVisorPng').classList.add('hidden'); }

async function borrarPngCoordinacion(id) {
  if (await Notif.confirmar("¿Borrar captura PNG?")) await apiPut(`/api/coordinacion/${id}`, { png_feedback: '', nombre_png: '' });
}

async function guardarSupervisorCoordinacion() {
  const discord_id = (document.getElementById('coordDiscord')?.value || '').replace(/[^0-9]/g, '') || 'N/A';
  const supervisor = (document.getElementById('coordSupervisor')?.value || '').trim();
  const rango = document.getElementById('coordRangoSel')?.value || 'Supervisor';
  const horas_semana = formatearTextoHoras(document.getElementById('coordHoras')?.value || '');
  const estado = document.getElementById('coordEstado')?.value || 'Activo';
  const desempeno = document.getElementById('coordDesempeno')?.value || 'Excelente';
  if (!supervisor) return Notif.error("Ingresa el nombre.");
  const resp = await apiPost('/api/coordinacion', { discord_id, supervisor, rango, rango_postular: rango, horas_semana, estado, desempeno, actualizado_por: obtenerNombreServidorDiscord(usuarioActual) });
  if (resp.ok) {
    document.getElementById('coordDiscord').value = '';
    document.getElementById('coordSupervisor').value = '';
    document.getElementById('coordHoras').value = '';
    Notif.exito("Registrado en Coordinación.");
  }
}

async function editarCoordinacionEnTabla(id, campo, valor) {
  await apiPut(`/api/coordinacion/${id}`, { [campo]: campo === 'horas_semana' ? formatearTextoHoras(valor) : valor });
}

async function eliminarCoordinacion(id) { if (await Notif.confirmar("¿Eliminar registro?")) await apiDelete(`/api/coordinacion/${id}`); }

async function cargarCoordinacion() {
  const data = await apiFetch('/api/coordinacion');
  const cuerpo = document.getElementById('cuerpoTablaCoordinacion');
  if (!cuerpo) return;
  if (!Array.isArray(data) || !data.length) {
    cuerpo.innerHTML = `<tr><td colspan="10" class="p-6 text-center text-zinc-500 italic">Sin registros en coordinación.</td></tr>`;
    return;
  }
  cuerpo.innerHTML = data.map((c, i) => {
    const tienePng = Number(c.tiene_png) === 1;
    const postularActual = c.rango_postular || c.rango;
    return `
      <tr class="fluid-row ${c.rango === 'Coordinador' ? 'fila-coordinador-top' : ''}">
        <td class="fluid-td text-center font-mono-code text-zinc-500">${c.rango === 'Coordinador' ? '👑' : i + 1}</td>
        <td class="fluid-td font-mono-code text-xs">${escHtml(c.discord_id || 'N/A')}</td>
        <td class="fluid-td font-bold text-white"><input type="text" value="${escHtml(c.supervisor)}" onblur="editarCoordinacionEnTabla(${c.id}, 'supervisor', this.value)" class="cell-input font-bold text-white"></td>
        <td class="fluid-td"><select onchange="editarCoordinacionEnTabla(${c.id}, 'rango', this.value)" class="cell-input font-bold text-pink-300">${RANGOS_POSTULAR_COORDINACION.map(r => `<option value="${escHtml(r.id)}" ${c.rango === r.id ? 'selected' : ''}>${escHtml(r.id)}</option>`).join('')}</select></td>
        <td class="fluid-td"><select onchange="editarCoordinacionEnTabla(${c.id}, 'rango_postular', this.value)" class="cell-input font-bold text-amber-300">${RANGOS_POSTULAR_COORDINACION.map(r => `<option value="${escHtml(r.id)}" ${postularActual === r.id ? 'selected' : ''}>${escHtml(r.label)}</option>`).join('')}</select></td>
        <td class="fluid-td text-center"><input type="text" value="${escHtml(c.horas_semana || '')}" onblur="editarCoordinacionEnTabla(${c.id}, 'horas_semana', this.value)" class="cell-input text-center font-mono-code font-black rounded-lg ${obtenerClaseSemaforoCasilla(c.horas_semana)}"></td>
        <td class="fluid-td text-center"><select onchange="editarCoordinacionEnTabla(${c.id}, 'estado', this.value)" class="cell-input text-xs font-bold"><option value="Activo" ${c.estado === 'Activo' ? 'selected' : ''}>🟢 Activo</option><option value="Ausencia" ${c.estado === 'Ausencia' ? 'selected' : ''}>🟡 Ausencia</option><option value="Excedencia" ${c.estado === 'Excedencia' ? 'selected' : ''}>🟠 Excedencia</option><option value="Baja" ${c.estado === 'Baja' ? 'selected' : ''}>🔴 Baja</option></select></td>
        <td class="fluid-td text-center"><select onchange="editarCoordinacionEnTabla(${c.id}, 'desempeno', this.value)" class="cell-input text-xs font-black rounded-lg ${obtenerClaseSemaforoDesempeno(c.desempeno)}"><option value="Excelente" ${c.desempeno === 'Excelente' ? 'selected' : ''}>🟢 Trabaja Bien</option><option value="Regular" ${c.desempeno === 'Regular' ? 'selected' : ''}>🟡 Regular</option><option value="Deficiente" ${c.desempeno === 'Deficiente' ? 'selected' : ''}>🔴 Bajo Rendimiento</option></select></td>
        <td class="fluid-td text-center">
          <input type="file" id="filePngCoord_${c.id}" accept="image/png,.png" class="hidden" onchange="procesarSubidaPngCoordinacion(${c.id}, this)">
          <button onclick="abrirSelectorPngCoordinacion(${c.id})" class="text-[11px] bg-pink-500/20 text-pink-200 px-2 py-1 rounded-lg font-bold">🖼️ ${tienePng ? 'Cambiar' : 'Subir'}</button>
          ${tienePng ? `<button onclick="verPngCoordinacionInApp(${c.id})" class="text-[11px] bg-emerald-500/20 text-emerald-300 px-2 py-1 rounded-lg font-black ml-1">👁️ Ver</button><button onclick="borrarPngCoordinacion(${c.id})" class="text-xs text-rose-400 ml-1">✕</button>` : ''}
        </td>
        <td class="fluid-td text-right"><button onclick="eliminarCoordinacion(${c.id})" class="text-rose-400 font-bold bg-rose-500/10 px-2.5 py-1 rounded text-xs">Eliminar</button></td>
      </tr>
    `;
  }).join('');
}

function poblarSelectorPersonalCenso() {
  const select = document.getElementById('pagoSelectCenso');
  if (!select) return;
  const prev = select.value;
  select.innerHTML = '<option value="">-- Seleccionar Personal --</option>' + cacheCensoGlobal.map(p => `<option value="${escHtml(p.nombre)}">${escHtml(p.nombre)} (${escHtml(p.rango_actual)})</option>`).join('');
  if (prev) select.value = prev;
}

function seleccionarPersonalDesdeCenso(nombreSel) {
  const p = cacheCensoGlobal.find(x => (x.nombre || '').toLowerCase().trim() === (nombreSel || '').toLowerCase().trim());
  const pr = document.getElementById('pagoRango');
  if (pr) pr.value = p ? p.rango_actual : '';
}

async function guardarRegistroPago() {
  const personal = (document.getElementById('pagoSelectCenso')?.value || '').trim();
  const rango = (document.getElementById('pagoRango')?.value || 'Personal EMS').trim();
  const concepto = (document.getElementById('pagoConcepto')?.value || '').trim();
  const monto = Math.max(0, parsearMonedaLimpia(document.getElementById('pagoCantidad')?.value || 0));
  const estado = document.getElementById('pagoEstado')?.value || 'Pendiente';
  if (!personal || !concepto) return Notif.error("Selecciona personal y concepto.");
  const autor = obtenerNombreServidorDiscord(usuarioActual);
  const resp = await apiPost('/api/pagos', {
    personal, rango, concepto, cantidad: monto, estado,
    pagado_por: estado === 'Pagado' ? autor : 'Pendiente',
    fecha_pago: new Date().toISOString().split('T')[0], registrado_por: autor
  });
  if (resp.ok) {
    document.getElementById('pagoConcepto').value = '';
    document.getElementById('pagoCantidad').value = '';
    Notif.exito("Pago asentado.");
  }
}

async function editarPagoEnTabla(id, campo, valor) { await apiPut(`/api/pagos/${id}`, { [campo]: valor }); }
async function eliminarPago(id) { if (await Notif.confirmar("¿Eliminar pago?")) await apiDelete(`/api/pagos/${id}`); }
async function ejecutarCorteSemanalPagos() {
  if (!(await Notif.confirmar("💼 ¿Liquidar todos los pagos pendientes?"))) return;
  await apiPost('/api/pagos/corte-semanal', {});
  Notif.exito("Pagos liquidados.");
}

function filtrarTablaPagos() {
  const q = (document.getElementById('filtroBuscadorPagos')?.value || '').toLowerCase().trim();
  const filtrados = cachePagosGlobal.filter(p => (p.personal || '').toLowerCase().includes(q) || (p.concepto || '').toLowerCase().includes(q));
  const cuerpo = document.getElementById('cuerpoTablaPagos');
  if (!cuerpo) return;
  if (!filtrados.length) { cuerpo.innerHTML = `<tr><td colspan="9" class="p-6 text-center text-zinc-500 italic">Sin pagos.</td></tr>`; return; }
  cuerpo.innerHTML = filtrados.map((p, i) => `
    <tr class="fluid-row">
      <td class="fluid-td text-center font-mono-code text-zinc-500">${i + 1}</td>
      <td class="fluid-td font-bold text-white">${escHtml(p.personal)}</td>
      <td class="fluid-td text-pink-300 text-xs font-semibold">${escHtml(p.rango)}</td>
      <td class="fluid-td text-zinc-200">${escHtml(p.concepto)}</td>
      <td class="fluid-td text-center font-mono-code font-black text-emerald-400">$${Number(p.cantidad || 0).toLocaleString('en-US')}</td>
      <td class="fluid-td text-center"><select onchange="editarPagoEnTabla(${p.id}, 'estado', this.value)" class="cell-input text-xs font-bold"><option value="Pendiente" ${p.estado !== 'Pagado' ? 'selected' : ''}>⏳ Pendiente</option><option value="Pagado" ${p.estado === 'Pagado' ? 'selected' : ''}>✅ Pagado</option></select></td>
      <td class="fluid-td text-xs text-zinc-300">${escHtml(p.pagado_por || 'Pendiente')}</td>
      <td class="fluid-td text-center font-mono-code text-xs text-zinc-400">${escHtml(p.fecha_pago || '—')}</td>
      <td class="fluid-td text-right"><button onclick="eliminarPago(${p.id})" class="text-rose-400 font-bold bg-rose-500/10 px-2.5 py-1 rounded text-xs">Eliminar</button></td>
    </tr>
  `).join('');
}

async function cargarPagos() {
  const data = await apiFetch('/api/pagos');
  cachePagosGlobal = Array.isArray(data) ? data : [];
  let total = 0, liq = 0, pen = 0;
  cachePagosGlobal.forEach(p => {
    const c = parseFloat(p.cantidad) || 0;
    total += c;
    if (p.estado === 'Pagado') liq += c; else pen += c;
  });
  document.getElementById('totalPagosRegistrados').innerText = `$${total.toLocaleString('en-US')}`;
  document.getElementById('totalPagosLiquidados').innerText = `$${liq.toLocaleString('en-US')}`;
  document.getElementById('totalPagosPendientes').innerText = `$${pen.toLocaleString('en-US')}`;
  filtrarTablaPagos();
}

async function guardarDespidoManual() {
  const discord_id = (document.getElementById('despDiscord')?.value || '').trim() || 'N/A';
  const nombre = (document.getElementById('despNombre')?.value || '').trim();
  const rango_anterior = document.getElementById('despRango')?.value || 'Personal EMS';
  const jefatura = document.getElementById('despJefatura')?.value || 'General';
  const motivo = (document.getElementById('despMotivo')?.value || '').trim() || 'Baja administrativa';
  if (!nombre) return Notif.error("Ingresa el nombre.");
  await apiPost('/api/despidos', { discord_id, nombre, rango_anterior, jefatura, motivo, registrado_por: obtenerNombreServidorDiscord(usuarioActual) });
  document.getElementById('despDiscord').value = '';
  document.getElementById('despNombre').value = '';
  document.getElementById('despMotivo').value = '';
  Notif.exito("Baja archivada.");
}

async function eliminarDespido(id) { if (await Notif.confirmar("¿Eliminar antecedente?")) await apiDelete(`/api/despidos/${id}`); }

async function cargarDespidos() {
  const data = await apiFetch('/api/despidos');
  cacheDespidosGlobal = Array.isArray(data) ? data : [];
  const q = (document.getElementById('filtroBuscadorDespidos')?.value || '').toLowerCase().trim();
  const lista = cacheDespidosGlobal.filter(d => !q || `${d.nombre} ${d.discord_id} ${d.rango_anterior} ${d.motivo}`.toLowerCase().includes(q));
  document.getElementById('txtTotalDespidos').innerText = `${lista.length} Bajas Archivadas`;
  const cuerpo = document.getElementById('cuerpoTablaDespidos');
  if (!cuerpo) return;
  if (!lista.length) { cuerpo.innerHTML = `<tr><td colspan="9" class="p-6 text-center text-zinc-500 italic">Sin bajas archivadas.</td></tr>`; return; }
  cuerpo.innerHTML = lista.map((d, i) => `
    <tr class="fluid-row">
      <td class="fluid-td text-center font-mono-code text-zinc-500">${i + 1}</td>
      <td class="fluid-td font-mono-code text-xs">${escHtml(d.discord_id || 'N/A')}</td>
      <td class="fluid-td font-bold text-white">${escHtml(d.nombre)}</td>
      <td class="fluid-td text-rose-300 text-xs font-semibold">${escHtml(d.rango_anterior)}</td>
      <td class="fluid-td text-xs uppercase text-zinc-300">${escHtml(d.jefatura)}</td>
      <td class="fluid-td text-center font-mono-code text-xs">${escHtml(d.fecha_despido)}</td>
      <td class="fluid-td text-xs text-zinc-200">${escHtml(d.motivo)}</td>
      <td class="fluid-td text-xs text-zinc-400">${escHtml(d.registrado_por)}</td>
      <td class="fluid-td text-right"><button onclick="eliminarDespido(${d.id})" class="text-rose-400 font-bold bg-rose-500/10 px-2.5 py-1 rounded text-xs">Eliminar</button></td>
    </tr>
  `).join('');
}

function filtrarTablaCenso() {
  const q = (document.getElementById('filtroBuscadorCenso')?.value || '').toLowerCase().trim();
  const lista = q ? cacheCensoGlobal.filter(p => (p.nombre || '').toLowerCase().includes(q) || (p.discord_id || '').toLowerCase().includes(q)) : cacheCensoGlobal;
  document.getElementById('txtTotalCenso').innerText = `${lista.length} Efectivos`;
  const cuerpo = document.getElementById('cuerpoTablaCenso');
  if (!cuerpo) return;
  if (!lista.length) { cuerpo.innerHTML = `<tr><td colspan="12" class="p-6 text-center text-zinc-500 italic">Sin resultados.</td></tr>`; return; }
  cuerpo.innerHTML = lista.map((r, i) => `
    <tr class="fluid-row ${r.tienePagoPendiente ? 'fila-pago-pendiente' : ''}">
      <td class="fluid-td text-center font-mono-code text-zinc-500">${i + 1}</td>
      <td class="fluid-td font-mono-code text-xs">${escHtml(r.discord_id)}</td>
      <td class="fluid-td font-bold text-white">${escHtml(r.nombre)} ${r.tienePagoPendiente ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-300 ml-1">💵 Pendiente</span>` : ''}</td>
      <td class="fluid-td text-xs font-bold text-pink-300 uppercase">${escHtml(r.departamento)}</td>
      <td class="fluid-td text-xs font-bold text-sky-300">${escHtml(r.rango_actual)}</td>
      <td class="fluid-td text-xs text-zinc-300">${escHtml(r.rango_postular || r.rango_actual)}</td>
      <td class="fluid-td text-center text-xs font-bold">${escHtml(r.estado || 'Activo')}</td>
      <td class="fluid-td text-center font-mono-code text-xs"><span class="px-2 py-1 rounded ${obtenerClaseSemaforoCasilla(r.horas_semana)}">${escHtml(r.horas_semana || '—')}</span></td>
      <td class="fluid-td text-center text-xs font-black">${escHtml(r.faltas || '—')}</td>
      <td class="fluid-td text-center font-mono-code text-xs">${escHtml(r.fecha_ingreso || '—')}</td>
      <td class="fluid-td text-xs text-zinc-400">${escHtml(r.descripcion || '—')}</td>
      <td class="fluid-td text-right"><button onclick="eliminarDesdeCenso('${r.tipo_origen}', ${r.id_original})" class="text-rose-400 font-bold bg-rose-500/10 px-2.5 py-1 rounded text-xs">Eliminar</button></td>
    </tr>
  `).join('');
}

function limpiarFiltroCenso() {
  const el = document.getElementById('filtroBuscadorCenso');
  if (el) el.value = '';
  filtrarTablaCenso();
}

async function eliminarDesdeCenso(tipo, id) {
  if (!(await Notif.confirmar("¿Eliminar del censo?"))) return;
  if (tipo === 'ascenso') await apiDelete(`/api/ascensos/${id}`);
  else if (tipo === 'coordinacion') await apiDelete(`/api/coordinacion/${id}`);
  else if (tipo === 'usuario') await apiDelete(`/api/usuarios/${id}`);
  else if (tipo === 'limbo_formacion') await apiDelete(`/api/formaciones/limbo/${id}`);
}

async function cargarCensoGeneral() {
  const [dataAsc, dataCoord, dataUsers, dataPagos, dataLimbo] = await Promise.all([
    apiFetch('/api/ascensos'), apiFetch('/api/coordinacion'),
    apiFetch('/api/usuarios'), apiFetch('/api/pagos'), apiFetch('/api/formaciones/limbo')
  ]);
  const pendientesPago = new Set((Array.isArray(dataPagos) ? dataPagos : []).filter(p => p.estado === 'Pendiente').map(p => (p.personal || '').toLowerCase().trim()));
  const unificada = [];

  (Array.isArray(dataAsc) ? dataAsc : []).forEach(a => unificada.push({
    id_original: a.id, tipo_origen: 'ascenso', discord_id: a.discord_id || 'N/A', nombre: a.nombre,
    departamento: a.jefatura, rango_actual: a.rango_actual, rango_postular: a.rango_postular,
    estado: a.estado, horas_semana: a.horas_semana, faltas: a.faltas, fecha_ingreso: a.fecha_ingreso,
    descripcion: a.descripcion, tienePagoPendiente: pendientesPago.has((a.nombre || '').toLowerCase().trim())
  }));

  (Array.isArray(dataCoord) ? dataCoord : []).forEach(c => {
    if (!unificada.some(x => x.nombre.toLowerCase().trim() === (c.supervisor || '').toLowerCase().trim())) {
      unificada.push({
        id_original: c.id, tipo_origen: 'coordinacion', discord_id: c.discord_id || 'N/A', nombre: c.supervisor,
        departamento: 'coordinacion', rango_actual: c.rango || 'Supervisor', rango_postular: c.rango_postular || c.rango,
        estado: c.estado, horas_semana: c.horas_semana, faltas: 'NINGUNA',
        fecha_ingreso: c.updated_at ? c.updated_at.split(' ')[0] : '—', descripcion: c.nombre_png || '',
        tienePagoPendiente: pendientesPago.has((c.supervisor || '').toLowerCase().trim())
      });
    }
  });

  (Array.isArray(dataUsers) ? dataUsers : []).forEach(u => {
    const r = (u.rango || '').trim();
    const nom = obtenerNombreServidorDiscord(u);
    if (r && r !== 'Sin Rango (Pendiente)' && !unificada.some(x => x.nombre.toLowerCase().trim() === nom.toLowerCase().trim())) {
      unificada.push({
        id_original: u.id, tipo_origen: 'usuario', discord_id: u.discord_id || 'N/A', nombre: nom,
        departamento: 'cuenta', rango_actual: r, rango_postular: r, estado: 'Activo',
        horas_semana: u.horas_semana, faltas: 'NINGUNA', fecha_ingreso: u.fecha_ingreso || '—',
        descripcion: `Discord: @${u.discord_username || u.usuario}`, tienePagoPendiente: pendientesPago.has(nom.toLowerCase().trim())
      });
    }
  });

  (Array.isArray(dataLimbo) ? dataLimbo : []).forEach(l => unificada.push({
    id_original: l.id, tipo_origen: 'limbo_formacion', discord_id: l.discord_id || 'N/A', nombre: l.nombre,
    departamento: 'limbo', rango_actual: 'Aspirante (Pendiente IC)', rango_postular: 'Celador/a',
    estado: 'Activo', horas_semana: '00:00 HRS', faltas: 'NINGUNA', fecha_ingreso: l.fecha_ingreso || '—',
    descripcion: l.notas || 'Pendiente IC', tienePagoPendiente: false
  }));

  unificada.sort((a, b) => (JERARQUIA_MENOR_A_MAYOR[b.rango_actual] || 0) - (JERARQUIA_MENOR_A_MAYOR[a.rango_actual] || 0));
  cacheCensoGlobal = unificada;
  poblarSelectorPersonalCenso();
  filtrarTablaCenso();
}

async function cargarGestionAdmin() {
  const data = await apiFetch('/api/usuarios');
  const cuerpo = document.getElementById('cuerpoTablaAdmin');
  if (!cuerpo || !Array.isArray(data)) return;

  cuerpo.innerHTML = data.map((u, i) => {
    const permAct = (u.permisos_custom || '').split(',').map(s => s.trim()).filter(Boolean);
    const nombreSrv = obtenerNombreServidorDiscord(u);
    const checksHtml = LISTA_PERMISOS_MODULOS.map(m => `
      <label class="inline-flex items-center gap-1 bg-black/50 border border-zinc-800 px-2 py-1 rounded-lg text-[10px] cursor-pointer">
        <input type="checkbox" class="chk-permiso-${u.id} accent-pink-500" value="${m.id}" ${permAct.includes(m.id) ? 'checked' : ''}>
        <span class="text-zinc-300 font-semibold">${m.label}</span>
      </label>
    `).join('');

    return `
      <tr class="fluid-row">
        <td class="fluid-td text-center font-mono-code text-zinc-500">${i + 1}</td>
        <td class="fluid-td font-mono-code text-xs"><input type="text" id="discordAdmin-${u.id}" value="${escHtml(u.discord_id || '')}" oninput="this.value = this.value.replace(/[^0-9]/g, '')" class="cell-input font-mono-code text-xs"></td>
        <td class="fluid-td font-bold text-white text-sm">${escHtml(nombreSrv)}<span class="text-zinc-500 font-mono-code text-xs block">@${escHtml(u.discord_username || u.usuario)}</span></td>
        <td class="fluid-td"><select id="selRangoAdmin-${u.id}" class="input-ems px-3 py-1.5 rounded-xl text-xs font-bold text-pink-300">${RANGOS_EMS.map(r => `<option value="${escHtml(r)}" ${u.rango === r ? 'selected' : ''}>${escHtml(r)}</option>`).join('')}</select></td>
        <td class="fluid-td"><select id="selRolAdmin-${u.id}" class="input-ems px-3 py-1.5 rounded-xl text-xs"><option value="empleado" ${u.rol === 'empleado' ? 'selected' : ''}>Personal</option><option value="admin" ${u.rol === 'admin' ? 'selected' : ''}>Administrador</option></select></td>
        <td class="fluid-td"><div class="flex flex-wrap gap-1">${checksHtml}</div></td>
        <td class="fluid-td text-right">
          <button onclick="guardarAdminUsuario(${u.id})" class="btn-origen px-3 py-1.5 rounded-xl text-xs">Guardar</button>
          <button onclick="eliminarAdminUsuario(${u.id})" class="text-rose-400 font-bold bg-rose-500/10 px-2 py-1.5 rounded-xl text-xs ml-1">✕</button>
        </td>
      </tr>
    `;
  }).join('');
}

async function guardarAdminUsuario(id) {
  const rango = document.getElementById(`selRangoAdmin-${id}`).value;
  const rol = document.getElementById(`selRolAdmin-${id}`).value;
  const discord_id = (document.getElementById(`discordAdmin-${id}`)?.value || '').trim();
  const permisos_custom = Array.from(document.querySelectorAll(`.chk-permiso-${id}:checked`)).map(c => c.value).join(',');

  const resp = await apiPut(`/api/usuarios/${id}`, { rango, rol, discord_id, permisos_custom });
  const data = await resp.json().catch(() => ({}));
  if (resp.ok) {
    if (usuarioActual && Number(usuarioActual.id) === Number(id)) {
      usuarioActual.rango = rango;
      usuarioActual.rol = rol;
      usuarioActual.permisos_custom = permisos_custom;
      actualizarUIUsuario();
    }
    Notif.exito("Permisos y perfil web actualizados.");
  } else Notif.error(data.error || "No se pudo guardar.");
}

async function eliminarAdminUsuario(id) {
  if (!(await Notif.confirmar("¿Eliminar esta cuenta?"))) return;
  await apiDelete(`/api/usuarios/${id}`);
  cargarGestionAdmin();
}

async function crearNuevoRangoPersonalizado() {
  const nombre = (document.getElementById('nuevoRangoNombre')?.value || '').trim();
  const emoji = (document.getElementById('nuevoRangoEmoji')?.value || '').trim();
  const peso = parseInt(document.getElementById('nuevoRangoPeso')?.value, 10);
  if (!nombre || !emoji || isNaN(peso)) return Notif.error("Completa nombre, emoji y jerarquía.");
  TODOS_LOS_RANGOS.push({ id: nombre, label: `『${emoji}』${nombre}`, escala: "personalizada" });
  JERARQUIA_MENOR_A_MAYOR[nombre] = peso;
  if (!RANGOS_EMS.includes(nombre)) RANGOS_EMS.push(nombre);
  await apiPut(`/api/bot/reglas/${encodeURIComponent(nombre)}`, { area: 'clinica', prefijo: `[${nombre.slice(0, 4).toUpperCase()}]`, role_id: '', roles_extra_ids: '', orden: peso });
  document.getElementById('nuevoRangoNombre').value = '';
  document.getElementById('nuevoRangoEmoji').value = '';
  document.getElementById('nuevoRangoPeso').value = '';
  await cargarConfigBot();
  cargarTablas();
  cargarGestionAdmin();
  Notif.exito(`Rango ${nombre} agregado.`);
}

socket.on('db_update', (payload) => {
  if (payload && payload.evento === 'usuario_modificado' && usuarioActual && Number(payload.usuario_id) === Number(usuarioActual.id)) {
    if (payload.rango) usuarioActual.rango = payload.rango;
    if (payload.rol) usuarioActual.rol = payload.rol;
    if (payload.permisos_custom !== undefined) usuarioActual.permisos_custom = payload.permisos_custom;
    if (payload.discord_nick) usuarioActual.discord_nick = payload.discord_nick;
    actualizarUIUsuario();
  }
  if (usuarioActual) {
    if (payload?.evento === 'bot_config_actualizada') cargarConfigBot();
    cargarTablas();
    cargarFormaciones();
    cargarLimboFormaciones();
    cargarCoordinacion();
    cargarEstadosTablasListas();
    cargarCensoGeneral();
    cargarDespidos();
    if (tieneAccesoTesoreria()) cargarPagos();
  }
});

inicializarEstructuraHtml();
restaurarSesionDiscord();