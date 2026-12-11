import pool from "../config/db.js";

// Calendario interno de eventos / talleres / cumpleaños.
//
// `eventos.fecha` (DATE) y `eventos.hora_inicio` (TIME) están en hora local CDMX,
// igual que `ordenes.fecha`. Se devuelven como texto ("YYYY-MM-DD", "HH:MM") para
// que ni el driver ni el navegador les apliquen conversiones de zona horaria.
//
// Un evento puede ligarse a un registro público de `talleres.talleres` (taller_id).

const TZ = "America/Mexico_City";

// Duración que se asume cuando el evento no tiene una capturada (cálculo de derrama).
export const DURACION_DEFAULT_MIN = 180;

const SELECT_EVENTO = `
  SELECT e.id,
         e.tipo,
         e.nombre,
         e.organizadores,
         e.contacto,
         to_char(e.fecha, 'YYYY-MM-DD')     AS fecha,
         to_char(e.hora_inicio, 'HH24:MI')  AS hora_inicio,
         e.duracion_min,
         e.descripcion,
         e.requerimientos,
         e.personas_esperadas,
         e.area_reservada,
         e.derrama_estimada::float8         AS derrama_estimada,
         e.taller_id,
         e.creado_por,
         e.creado_en,
         e.actualizado_en,
         cp.nombre AS creado_por_nombre,
         ap.nombre AS actualizado_por_nombre,
         CASE WHEN t.id IS NULL THEN NULL ELSE json_build_object(
           'id', t.id,
           'slug', t.slug,
           'nombre', t.nombre,
           'cupo_max', t.cupo_max,
           'activo', t.activo,
           'inscritos', (SELECT COUNT(*)::int FROM talleres.registros r WHERE r.taller_id = t.id)
         ) END AS taller
  FROM eventos e
  LEFT JOIN talleres.talleres t ON t.id = e.taller_id
  LEFT JOIN empleados cp ON cp.id = e.creado_por
  LEFT JOIN empleados ap ON ap.id = e.actualizado_por
`;

export const getEventos = async ({ desde, hasta, limite } = {}) => {
  const where = [];
  const values = [];
  if (desde) {
    values.push(desde);
    where.push(`e.fecha >= $${values.length}::date`);
  }
  if (hasta) {
    values.push(hasta);
    where.push(`e.fecha <= $${values.length}::date`);
  }
  let limit = "";
  if (limite) {
    values.push(limite);
    limit = `LIMIT $${values.length}`;
  }
  const { rows } = await pool.query(
    `${SELECT_EVENTO}
     ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
     ORDER BY e.fecha, e.hora_inicio, e.id
     ${limit}`,
    values
  );
  return rows;
};

const getEventoCon = async (db, id) => {
  const { rows } = await db.query(`${SELECT_EVENTO} WHERE e.id = $1`, [id]);
  return rows[0] ?? null;
};

export const getEventoById = (id) => getEventoCon(pool, id);

// Áreas ya usadas, para sugerirlas al capturar (la más usada primero).
export const getAreasUsadas = async () => {
  const { rows } = await pool.query(`
    SELECT TRIM(area_reservada) AS area
    FROM eventos
    WHERE area_reservada IS NOT NULL AND TRIM(area_reservada) <> ''
    GROUP BY 1
    ORDER BY COUNT(*) DESC, 1
    LIMIT 20
  `);
  return rows.map((r) => r.area);
};

// Talleres con registro público que todavía no están en el calendario.
// Sin datos personales: lo puede consultar cualquier rol.
export const getTalleresSinEvento = async () => {
  const { rows } = await pool.query(`
    SELECT t.id, t.slug, t.nombre, t.cupo_max, t.activo,
           to_char(t.fecha_evento AT TIME ZONE '${TZ}', 'YYYY-MM-DD') AS fecha,
           to_char(t.fecha_evento AT TIME ZONE '${TZ}', 'HH24:MI')    AS hora_inicio,
           (SELECT COUNT(*)::int FROM talleres.registros r WHERE r.taller_id = t.id) AS inscritos
    FROM talleres.talleres t
    WHERE NOT EXISTS (SELECT 1 FROM eventos e WHERE e.taller_id = t.id)
    ORDER BY COALESCE(t.fecha_evento, t.creado_en) DESC
  `);
  return rows;
};

// ---------- Liga con el registro público de talleres ----------

const slugBase = (nombre) =>
  String(nombre)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50) || "taller";

const slugLibre = async (db, nombre) => {
  let base = slugBase(nombre);
  if (base.length < 3) base = `taller-${base}`;
  const { rows } = await db.query(
    "SELECT slug FROM talleres.talleres WHERE slug = $1 OR slug LIKE $2",
    [base, `${base}-%`]
  );
  const usados = new Set(rows.map((r) => r.slug));
  if (!usados.has(base)) return base;
  for (let n = 2; ; n++) {
    if (!usados.has(`${base}-${n}`)) return `${base}-${n}`;
  }
};

class ErrorDeNegocio extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * Resuelve el taller_id que debe quedar en el evento.
 * @param registro undefined (no tocar) | {modo:'ninguno'} | {modo:'nuevo', cupo_max} | {modo:'existente', taller_id}
 */
const resolverTaller = async (db, registro, evento, eventoId = null) => {
  if (!registro) return undefined;
  if (registro.modo === "ninguno") return null;

  if (registro.modo === "nuevo") {
    const slug = await slugLibre(db, evento.nombre);
    const { rows } = await db.query(
      `INSERT INTO talleres.talleres (slug, nombre, descripcion, cupo_max, fecha_evento)
       VALUES ($1, $2, $3, $4, ($5::date + $6::time) AT TIME ZONE '${TZ}')
       RETURNING id`,
      [slug, evento.nombre, evento.descripcion ?? null, registro.cupo_max, evento.fecha, evento.hora_inicio]
    );
    return rows[0].id;
  }

  if (registro.modo === "existente") {
    const { rows } = await db.query(
      `SELECT t.id, e.id AS evento_id
       FROM talleres.talleres t
       LEFT JOIN eventos e ON e.taller_id = t.id
       WHERE t.id = $1
       FOR UPDATE OF t`,
      [registro.taller_id]
    );
    if (!rows[0]) throw new ErrorDeNegocio(404, "Ese taller ya no existe");
    if (rows[0].evento_id && rows[0].evento_id !== eventoId) {
      throw new ErrorDeNegocio(409, "Ese taller ya está ligado a otro evento del calendario");
    }
    return rows[0].id;
  }

  return undefined;
};

// El evento manda: el registro público hereda su nombre y su fecha/hora.
const sincronizarTaller = (db, tallerId, { nombre, fecha, hora_inicio }) =>
  db.query(
    `UPDATE talleres.talleres
     SET nombre = $2,
         fecha_evento = ($3::date + $4::time) AT TIME ZONE '${TZ}'
     WHERE id = $1`,
    [tallerId, nombre, fecha, hora_inicio]
  );

const CAMPOS = [
  "tipo",
  "nombre",
  "organizadores",
  "contacto",
  "fecha",
  "hora_inicio",
  "duracion_min",
  "descripcion",
  "requerimientos",
  "personas_esperadas",
  "area_reservada",
  "derrama_estimada",
];

const enTransaccion = async (fn) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const resultado = await fn(client);
    await client.query("COMMIT");
    return resultado;
  } catch (err) {
    await client.query("ROLLBACK");
    if (err instanceof ErrorDeNegocio) return { ok: false, status: err.status, error: err.message };
    if (err.code === "23505") {
      return { ok: false, status: 409, error: "Ese taller ya está ligado a otro evento del calendario" };
    }
    throw err;
  } finally {
    client.release();
  }
};

/** @returns {{ok: true, evento} | {ok: false, status, error}} */
export const createEvento = (data, registro, empleadoId) =>
  enTransaccion(async (db) => {
    const tallerId = (await resolverTaller(db, registro, data)) ?? null;
    const columnas = [...CAMPOS, "taller_id", "creado_por"];
    const values = [...CAMPOS.map((c) => data[c] ?? null), tallerId, empleadoId ?? null];
    const { rows } = await db.query(
      `INSERT INTO eventos (${columnas.join(", ")})
       VALUES (${columnas.map((_, i) => `$${i + 1}`).join(", ")})
       RETURNING id`,
      values
    );
    if (tallerId && registro.modo === "existente") await sincronizarTaller(db, tallerId, data);
    return { ok: true, evento: await getEventoCon(db, rows[0].id) };
  });

/** @returns {{ok: true, evento} | {ok: false, status, error}} */
export const updateEvento = (id, data, registro, empleadoId) =>
  enTransaccion(async (db) => {
    const { rows: [actual] } = await db.query(
      `SELECT id, nombre, descripcion, taller_id,
              to_char(fecha, 'YYYY-MM-DD') AS fecha,
              to_char(hora_inicio, 'HH24:MI') AS hora_inicio
       FROM eventos WHERE id = $1 FOR UPDATE`,
      [id]
    );
    if (!actual) throw new ErrorDeNegocio(404, "Evento no encontrado");

    const final = { ...actual, ...data };
    const tallerResuelto = await resolverTaller(db, registro, final, id);
    const tallerId = tallerResuelto === undefined ? actual.taller_id : tallerResuelto;

    const sets = [];
    const values = [];
    for (const campo of CAMPOS) {
      if (campo in data) {
        values.push(data[campo]);
        sets.push(`${campo} = $${values.length}`);
      }
    }
    values.push(tallerId);
    sets.push(`taller_id = $${values.length}`);
    values.push(empleadoId ?? null);
    sets.push(`actualizado_por = $${values.length}`);
    sets.push("actualizado_en = NOW()");
    values.push(id);
    await db.query(`UPDATE eventos SET ${sets.join(", ")} WHERE id = $${values.length}`, values);

    const cambioNombreOFecha =
      final.nombre !== actual.nombre || final.fecha !== actual.fecha || final.hora_inicio !== actual.hora_inicio;
    if (tallerId && (cambioNombreOFecha || tallerId !== actual.taller_id)) {
      await sincronizarTaller(db, tallerId, final);
    }
    return { ok: true, evento: await getEventoCon(db, id) };
  });

export const deleteEvento = async (id) => {
  const { rowCount } = await pool.query("DELETE FROM eventos WHERE id = $1", [id]);
  return rowCount > 0;
};

// ---------- Derrama económica ----------

/**
 * Ventas del sistema durante el evento: órdenes abiertas entre la hora de inicio
 * y el final (inicio + duración). `ordenes.fecha` es hora local CDMX, igual que el evento.
 */
export const getDerramaSugerida = async (id) => {
  const { rows } = await pool.query(
    `WITH ev AS (
       SELECT (fecha + hora_inicio) AS inicio,
              (fecha + hora_inicio) + make_interval(mins => COALESCE(duracion_min, $2)) AS fin,
              duracion_min IS NULL AS duracion_supuesta
       FROM eventos WHERE id = $1
     )
     SELECT to_char(ev.inicio, 'HH24:MI') AS desde,
            to_char(ev.fin, 'HH24:MI')    AS hasta,
            ev.duracion_supuesta,
            ev.inicio > (NOW() AT TIME ZONE '${TZ}') AS aun_no_empieza,
            COUNT(o.orden_id)::int                 AS ordenes,
            COALESCE(SUM(o.total), 0)::float8      AS total
     FROM ev
     LEFT JOIN ordenes o ON o.fecha >= ev.inicio AND o.fecha < ev.fin
     GROUP BY ev.inicio, ev.fin, ev.duracion_supuesta`,
    [id, DURACION_DEFAULT_MIN]
  );
  return rows[0] ?? null;
};

// ---------- Puente desde el panel de talleres (gerente) ----------

/** Un taller creado desde /gerente/talleres con fecha aparece solo en el calendario. */
export const crearEventoDesdeTaller = async (taller, empleadoId) => {
  if (!taller?.fecha_evento) return null;
  const { rows } = await pool.query(
    `INSERT INTO eventos (tipo, nombre, fecha, hora_inicio, descripcion, taller_id, creado_por)
     SELECT 'taller', t.nombre,
            (t.fecha_evento AT TIME ZONE '${TZ}')::date,
            (t.fecha_evento AT TIME ZONE '${TZ}')::time(0),
            t.descripcion, t.id, $2
     FROM talleres.talleres t
     WHERE t.id = $1 AND t.fecha_evento IS NOT NULL
     ON CONFLICT (taller_id) DO NOTHING
     RETURNING id`,
    [taller.id, empleadoId ?? null]
  );
  return rows[0]?.id ?? null;
};

/** Si desde el panel de talleres cambian nombre o fecha, el evento ligado los sigue. */
export const sincronizarEventoDesdeTaller = (tallerId) =>
  pool.query(
    `UPDATE eventos e
     SET nombre = t.nombre,
         fecha = (t.fecha_evento AT TIME ZONE '${TZ}')::date,
         hora_inicio = (t.fecha_evento AT TIME ZONE '${TZ}')::time(0),
         actualizado_en = NOW()
     FROM talleres.talleres t
     WHERE e.taller_id = t.id AND t.id = $1 AND t.fecha_evento IS NOT NULL`,
    [tallerId]
  );
