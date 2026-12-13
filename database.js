require('dotenv').config();
const { createClient } = require('@libsql/client');

let url = (process.env.TURSO_DATABASE_URL || '').trim();
const authToken = (process.env.TURSO_AUTH_TOKEN || '').trim();

if (url.startsWith('libsql://')) {
  url = url.replace('libsql://', 'https://');
}

const db = createClient({
  url,
  authToken
});

(async function initDB() {
  try {
    await db.execute(`
      CREATE TABLE IF NOT EXISTS usuarios (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        discord_id TEXT UNIQUE NOT NULL,
        discord_username TEXT DEFAULT '',
        discord_nick TEXT DEFAULT '',
        avatar_url TEXT DEFAULT '',
        nombre TEXT NOT NULL,
        usuario TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL DEFAULT '',
        rango TEXT DEFAULT 'Sin Rango (Pendiente)',
        rol TEXT DEFAULT 'empleado',
        permisos_custom TEXT DEFAULT '',
        horas_semana TEXT DEFAULT '',
        fecha_ingreso TEXT DEFAULT '',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    const alterUsuarios = [
      "ALTER TABLE usuarios ADD COLUMN discord_id TEXT DEFAULT 'N/A'",
      "ALTER TABLE usuarios ADD COLUMN discord_username TEXT DEFAULT ''",
      "ALTER TABLE usuarios ADD COLUMN discord_nick TEXT DEFAULT ''",
      "ALTER TABLE usuarios ADD COLUMN avatar_url TEXT DEFAULT ''",
      "ALTER TABLE usuarios ADD COLUMN horas_semana TEXT DEFAULT ''",
      "ALTER TABLE usuarios ADD COLUMN fecha_ingreso TEXT DEFAULT ''",
      "ALTER TABLE usuarios ADD COLUMN permisos_custom TEXT DEFAULT ''"
    ];
    for (const sql of alterUsuarios) {
      try { await db.execute(sql); } catch (e) {}
    }

    await db.execute(`
      CREATE TABLE IF NOT EXISTS registro_ascensos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        jefatura TEXT NOT NULL,
        discord_id TEXT DEFAULT 'N/A',
        nombre_ems TEXT DEFAULT '',
        nombre TEXT NOT NULL,
        rango_actual TEXT NOT NULL,
        rango_postular TEXT DEFAULT '',
        rango_propuesto TEXT DEFAULT '',
        faltas TEXT DEFAULT 'NINGUNA',
        fecha_warn TEXT DEFAULT '',
        horas_semana TEXT DEFAULT '',
        examen TEXT DEFAULT 'NO APLICA',
        estado TEXT DEFAULT 'Activo',
        descripcion TEXT DEFAULT '',
        fecha_ingreso TEXT DEFAULT '',
        actualizado_por TEXT,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    const alterAscensos = [
      "ALTER TABLE registro_ascensos ADD COLUMN estado TEXT DEFAULT 'Activo'",
      "ALTER TABLE registro_ascensos ADD COLUMN fecha_ingreso TEXT DEFAULT ''",
      "ALTER TABLE registro_ascensos ADD COLUMN descripcion TEXT DEFAULT ''",
      "ALTER TABLE registro_ascensos ADD COLUMN rango_postular TEXT DEFAULT ''",
      "ALTER TABLE registro_ascensos ADD COLUMN rango_propuesto TEXT DEFAULT ''",
      "ALTER TABLE registro_ascensos ADD COLUMN fecha_warn TEXT DEFAULT ''"
    ];
    for (const sql of alterAscensos) {
      try { await db.execute(sql); } catch (e) {}
    }

    await db.execute(`
      CREATE TABLE IF NOT EXISTS registro_formaciones (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        instructor TEXT NOT NULL,
        rango TEXT NOT NULL,
        instrucciones_hechas INTEGER DEFAULT 0,
        instrucciones_totales INTEGER DEFAULT 0,
        total_pago REAL DEFAULT 0,
        notas TEXT DEFAULT '',
        actualizado_por TEXT,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    try { await db.execute("ALTER TABLE registro_formaciones ADD COLUMN instrucciones_totales INTEGER DEFAULT 0"); } catch (e) {}

    await db.execute(`
      CREATE TABLE IF NOT EXISTS aspirantes_limbo (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        discord_id TEXT DEFAULT 'N/A',
        nombre TEXT NOT NULL,
        fecha_ingreso TEXT DEFAULT '',
        notas TEXT DEFAULT 'Pendiente de Instrucción IC',
        registrado_por TEXT DEFAULT '',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS registro_coordinacion (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        discord_id TEXT DEFAULT 'N/A',
        supervisor TEXT NOT NULL,
        rango TEXT DEFAULT 'Supervisor',
        rango_postular TEXT DEFAULT 'Supervisor',
        horas_semana TEXT DEFAULT '',
        estado TEXT DEFAULT 'Activo',
        desempeno TEXT DEFAULT 'Excelente',
        feedback_semanal TEXT DEFAULT '',
        png_feedback TEXT DEFAULT '',
        nombre_png TEXT DEFAULT '',
        pdf_feedback TEXT DEFAULT '',
        nombre_pdf TEXT DEFAULT '',
        actualizado_por TEXT,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    const alterCoord = [
      "ALTER TABLE registro_coordinacion ADD COLUMN horas_semana TEXT DEFAULT ''",
      "ALTER TABLE registro_coordinacion ADD COLUMN desempeno TEXT DEFAULT 'Excelente'",
      "ALTER TABLE registro_coordinacion ADD COLUMN pdf_feedback TEXT DEFAULT ''",
      "ALTER TABLE registro_coordinacion ADD COLUMN nombre_pdf TEXT DEFAULT ''",
      "ALTER TABLE registro_coordinacion ADD COLUMN png_feedback TEXT DEFAULT ''",
      "ALTER TABLE registro_coordinacion ADD COLUMN nombre_png TEXT DEFAULT ''",
      "ALTER TABLE registro_coordinacion ADD COLUMN rango_postular TEXT DEFAULT 'Supervisor'"
    ];
    for (const sql of alterCoord) {
      try { await db.execute(sql); } catch (e) {}
    }

    await db.execute(`
      CREATE TABLE IF NOT EXISTS registro_pagos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        personal TEXT NOT NULL,
        rango TEXT NOT NULL,
        concepto TEXT NOT NULL,
        cantidad REAL DEFAULT 0,
        estado TEXT DEFAULT 'Pendiente',
        pagado_por TEXT DEFAULT 'Pendiente',
        fecha_pago TEXT DEFAULT '',
        registrado_por TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS control_tablas_listas (
        jefatura TEXT PRIMARY KEY,
        esta_lista INTEGER DEFAULT 0,
        fecha_hora_mexico TEXT DEFAULT '',
        marcado_por TEXT DEFAULT '',
        ems_semana_nombre TEXT DEFAULT '',
        ems_semana_discord TEXT DEFAULT '',
        ems_semana_horas TEXT DEFAULT ''
      )
    `);

    const alterControl = [
      "ALTER TABLE control_tablas_listas ADD COLUMN ems_semana_nombre TEXT DEFAULT ''",
      "ALTER TABLE control_tablas_listas ADD COLUMN ems_semana_discord TEXT DEFAULT ''",
      "ALTER TABLE control_tablas_listas ADD COLUMN ems_semana_horas TEXT DEFAULT ''"
    ];
    for (const sql of alterControl) {
      try { await db.execute(sql); } catch (e) {}
    }

    for (const j of ['cirugia', 'medicina', 'enfermeria', 'formaciones']) {
      await db.execute({
        sql: "INSERT OR IGNORE INTO control_tablas_listas (jefatura, esta_lista, fecha_hora_mexico, marcado_por, ems_semana_nombre, ems_semana_discord, ems_semana_horas) VALUES (?, 0, '', '', '', '', '')",
        args: [j]
      });
    }

    await db.execute(`
      CREATE TABLE IF NOT EXISTS historial_despidos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        discord_id TEXT DEFAULT 'N/A',
        nombre TEXT NOT NULL,
        rango_anterior TEXT NOT NULL,
        jefatura TEXT DEFAULT '',
        fecha_despido TEXT NOT NULL,
        motivo TEXT DEFAULT 'Baja por evaluación / Faltas',
        registrado_por TEXT DEFAULT 'Sistema',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS historial_reportes (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        reporte_json TEXT NOT NULL,
        fecha TEXT NOT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // CONFIGURACIÓN DEL BOT (CANALES POR ID + SEPARADORES + ROLES BASE — SIN WEBHOOKS)
    await db.execute(`
      CREATE TABLE IF NOT EXISTS configuracion_sistema (
        clave TEXT PRIMARY KEY,
        valor TEXT DEFAULT ''
      )
    `);

    const defaultsConfig = [
      ['bot_canal_pruebas', ''],
      ['bot_canal_oficial', ''],
      ['bot_sep_basica', ''],
      ['bot_sep_enfermeria', ''],
      ['bot_sep_clinica', ''],
      ['bot_sep_coordinacion', ''],
      ['bot_sep_jefatura', ''],
      ['bot_rol_admin_interna', ''],
      ['bot_rol_escala_cirugia', '1489804255672926272'],
      ['bot_rol_escala_medicina', '1485395813965238362'],
      ['bot_rol_miembro_ems', '1485606548364464309'],
      ['bot_canal_direccion', '1495794084009349394']
    ];
    for (const [clave, valor] of defaultsConfig) {
      await db.execute({
        sql: "INSERT OR IGNORE INTO configuracion_sistema (clave, valor) VALUES (?, ?)",
        args: [clave, valor]
      });
    }

    // CATÁLOGO DE IDS DE ROLES DE DISCORD
    await db.execute(`
      CREATE TABLE IF NOT EXISTS discord_roles_catalogo (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT NOT NULL,
        role_id TEXT UNIQUE NOT NULL,
        color TEXT DEFAULT '#f472b6',
        categoria TEXT DEFAULT 'rango',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    const rolesSeed = [
      ['『🧴』・ Auxiliar de Enfermería', '1485396855419441333', '#f472b6', 'rango'],
      ['『💉』・ Enfermero', '1485396487021134107', '#22c55e', 'rango'],
      ['『💉』・ Enfermero/a General', '1485396822363996381', '#4ade80', 'rango'],
      ['『🧵』・ Enfermero/a Especialista', '1485396789086392494', '#84cc16', 'rango'],
      ['『📘』・ Estudiante', '1485396051861962812', '#60a5fa', 'rango'],
      ['『📝』・ Interno/a', '1485396205126156428', '#f9a8d4', 'rango'],
      ['『📚』・ Residente', '1485396134674301039', '#c084fc', 'rango'],
      ['『🔬』・ Subespecialista', '1485395892700971068', '#2dd4bf', 'rango'],
      ['『🩺』・ Especialista', '1485395842599882904', '#38bdf8', 'rango'],
      ['『🥼』・ Escala Cirugía', '1489804255672926272', '#a78bfa', 'escala'],
      ['『🩺』・ Escala Medicina', '1485395813965238362', '#60a5fa', 'escala'],
      ['『🚦』・ Supervisor/a', '1485396737890713710', '#e879f9', 'mando'],
      ['『🦴』・ Coordinador/a', '1497740296463847555', '#ec4899', 'mando'],
      ['『🩺』・ Jefatura General', '1485395756264329286', '#f43f5e', 'mando'],
      ['『🚑』・ Miembro de EMS', '1485606548364464309', '#ef4444', 'extra']
    ];

    for (const [nombre, role_id, color, categoria] of rolesSeed) {
      await db.execute({
        sql: "INSERT OR IGNORE INTO discord_roles_catalogo (nombre, role_id, color, categoria) VALUES (?, ?, ?, ?)",
        args: [nombre, role_id, color, categoria]
      });
    }

    // REGLAS DE PREFIJOS DE APODO Y ROLES POR ASCENSO
    await db.execute(`
      CREATE TABLE IF NOT EXISTS config_ascensos_bot (
        rango TEXT PRIMARY KEY,
        prefijo TEXT DEFAULT '',
        role_id TEXT DEFAULT '',
        roles_extra_ids TEXT DEFAULT '',
        orden INTEGER DEFAULT 10,
        area TEXT DEFAULT 'basica'
      )
    `);

    const reglasSeed = [
      ['Celador/a', '[Celador]', '', '', 1, 'basica'],
      ['Auxiliar de Enfermería', '[AUX]', '1485396855419441333', '', 2, 'basica'],
      ['Enfermero', '[ENF]', '1485396487021134107', '', 3, 'enfermeria'],
      ['Enfermero/a General', '[ENF.G]', '1485396822363996381', '', 4, 'enfermeria'],
      ['Enfermero/a Especialista', '[ENF.E]', '1485396789086392494', '', 5, 'enfermeria'],
      ['Estudiante', '[EST]', '1485396051861962812', '', 6, 'clinica'],
      ['Interno/a', '[INT]', '1485396205126156428', '', 7, 'clinica'],
      ['Residente', '[RES]', '1485396134674301039', '', 8, 'clinica'],
      ['Subespecialista', '[S.ESP]', '1485395892700971068', '', 9, 'clinica'],
      ['Especialista', '[ESP]', '1485395842599882904', '', 10, 'clinica'],
      ['Supervisor', '[SUP]', '1485396737890713710', '', 11, 'supervisor'],
      ['Coordinador', '[COORD]', '1497740296463847555', '', 12, 'coordinador'],
      ['Jefe de Formaciones', '[JFA]', '1485395756264329286', '', 13, 'jefatura'],
      ['Director de Enfermería', '[JFA]', '1485395756264329286', '', 14, 'jefatura'],
      ['Jefe de Medicina', '[JFA]', '1485395756264329286', '', 15, 'jefatura'],
      ['Jefe de Cirugía', '[JFA]', '1485395756264329286', '', 16, 'jefatura'],
      ['Jefa de Cirugía', '[JFA]', '1485395756264329286', '', 17, 'jefatura'],
      ['Subdirectora', '[JFA]', '1485395756264329286', '', 18, 'jefatura']
    ];

    for (const [rango, prefijo, role_id, roles_extra_ids, orden, area] of reglasSeed) {
      await db.execute({
        sql: "INSERT OR IGNORE INTO config_ascensos_bot (rango, prefijo, role_id, roles_extra_ids, orden, area) VALUES (?, ?, ?, ?, ?, ?)",
        args: [rango, prefijo, role_id, roles_extra_ids, orden, area]
      });
      await db.execute({
        sql: "UPDATE config_ascensos_bot SET area = ? WHERE rango = ? AND area IN ('operativa', 'medica', 'mando')",
        args: [area, rango]
      });
    }

    console.log("[DB] Base de datos EMS lista (Bot por ID de canal + Separadores + Jerarquía).");
  } catch (err) {
    console.error("[DB ERROR]:", err.message);
  }
})();

module.exports = db;