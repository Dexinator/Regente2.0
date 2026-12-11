import {
  getEventos,
  getEventoById,
  getAreasUsadas,
  getTalleresSinEvento,
  createEvento,
  updateEvento,
  deleteEvento,
  getDerramaSugerida,
} from "../models/eventos.model.js";

const TIPOS = ["evento", "taller", "cumpleanos"];
const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;
const HORA_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const ROLES_GERENCIA = ["gerente", "admin", "administrador"];

const parseId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const fechaValida = (s) => {
  if (typeof s !== "string" || !FECHA_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

// Texto opcional: "" o sólo espacios se guarda como NULL.
const texto = (valor, max) => {
  if (valor === null || valor === undefined) return null;
  const s = String(valor).trim();
  return s ? s.slice(0, max) : null;
};

const enteroOpcional = (valor) => {
  if (valor === null || valor === undefined || valor === "") return null;
  const n = Number(valor);
  return Number.isInteger(n) ? n : NaN;
};

/**
 * Valida y normaliza el cuerpo. Con `parcial` (PATCH) sólo revisa los campos enviados.
 * @returns {{data} | {error}}
 */
const validar = (body, parcial) => {
  const data = {};
  const tiene = (campo) => campo in body;
  const requerido = (campo) => !parcial || tiene(campo);

  if (requerido("tipo")) {
    if (!TIPOS.includes(body.tipo)) return { error: "Elige el tipo: evento, taller o cumpleaños" };
    data.tipo = body.tipo;
  }
  if (requerido("nombre")) {
    const nombre = texto(body.nombre, 120);
    if (!nombre || nombre.length < 2) return { error: "Ponle nombre al evento" };
    data.nombre = nombre;
  }
  if (requerido("fecha")) {
    if (!fechaValida(body.fecha)) return { error: "Falta la fecha" };
    data.fecha = body.fecha;
  }
  if (requerido("hora_inicio")) {
    if (typeof body.hora_inicio !== "string" || !HORA_RE.test(body.hora_inicio)) {
      return { error: "Falta la hora de inicio" };
    }
    data.hora_inicio = body.hora_inicio;
  }
  if (tiene("duracion_min")) {
    const n = enteroOpcional(body.duracion_min);
    if (Number.isNaN(n) || (n !== null && (n < 15 || n > 1440))) {
      return { error: "La duración debe estar entre 15 minutos y 24 horas" };
    }
    data.duracion_min = n;
  }
  if (tiene("personas_esperadas")) {
    const n = enteroOpcional(body.personas_esperadas);
    if (Number.isNaN(n) || (n !== null && (n < 0 || n > 5000))) {
      return { error: "Revisa cuántas personas se esperan" };
    }
    data.personas_esperadas = n;
  }
  if (tiene("derrama_estimada")) {
    const v = body.derrama_estimada;
    if (v === null || v === "") {
      data.derrama_estimada = null;
    } else {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0 || n > 99999999) return { error: "Monto de derrama inválido" };
      data.derrama_estimada = Math.round(n * 100) / 100;
    }
  }
  if (tiene("organizadores")) data.organizadores = texto(body.organizadores, 200);
  if (tiene("contacto")) data.contacto = texto(body.contacto, 200);
  if (tiene("area_reservada")) data.area_reservada = texto(body.area_reservada, 120);
  if (tiene("descripcion")) data.descripcion = texto(body.descripcion, 1000);
  if (tiene("requerimientos")) data.requerimientos = texto(body.requerimientos, 2000);

  return { data };
};

// `registro` describe la liga con el registro público de talleres.
const validarRegistro = (registro) => {
  if (registro === undefined || registro === null) return { registro: undefined };
  if (typeof registro !== "object") return { error: "Registro público inválido" };
  if (registro.modo === "ninguno") return { registro: { modo: "ninguno" } };
  if (registro.modo === "nuevo") {
    const cupo = Number(registro.cupo_max);
    if (!Number.isInteger(cupo) || cupo <= 0 || cupo > 5000) {
      return { error: "Indica el cupo del registro público" };
    }
    return { registro: { modo: "nuevo", cupo_max: cupo } };
  }
  if (registro.modo === "existente") {
    const tallerId = parseId(registro.taller_id);
    if (!tallerId) return { error: "Elige el taller que quieres ligar" };
    return { registro: { modo: "existente", taller_id: tallerId } };
  }
  return { error: "Registro público inválido" };
};

const puedeBorrar = (user, evento) =>
  ROLES_GERENCIA.includes(user.rol) || (evento.creado_por !== null && evento.creado_por === user.id);

const conPermisos = (user) => (evento) => ({ ...evento, puede_borrar: puedeBorrar(user, evento) });

// ---------- Lectura (todos los roles) ----------

export const fetchEventos = async (req, res) => {
  const { desde, hasta } = req.query;
  if (desde && !fechaValida(desde)) return res.status(400).json({ error: "Parámetro 'desde' inválido" });
  if (hasta && !fechaValida(hasta)) return res.status(400).json({ error: "Parámetro 'hasta' inválido" });
  let limite = null;
  if (req.query.limite) {
    limite = parseId(req.query.limite);
    if (!limite || limite > 200) return res.status(400).json({ error: "Parámetro 'limite' inválido" });
  }
  try {
    const eventos = await getEventos({ desde, hasta, limite });
    res.json(eventos.map(conPermisos(req.user)));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "No se pudo cargar el calendario" });
  }
};

export const fetchEvento = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  try {
    const evento = await getEventoById(id);
    if (!evento) return res.status(404).json({ error: "Evento no encontrado" });
    res.json(conPermisos(req.user)(evento));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "No se pudo cargar el evento" });
  }
};

// Datos de apoyo para el formulario: áreas ya usadas y talleres sin evento.
export const fetchOpciones = async (req, res) => {
  try {
    const [areas, talleres] = await Promise.all([getAreasUsadas(), getTalleresSinEvento()]);
    res.json({ areas, talleres });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "No se pudieron cargar las opciones" });
  }
};

export const fetchDerrama = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  try {
    const derrama = await getDerramaSugerida(id);
    if (!derrama) return res.status(404).json({ error: "Evento no encontrado" });
    res.json(derrama);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "No se pudieron consultar las ventas" });
  }
};

// ---------- Escritura (todos los roles; borrar: gerencia o quien lo creó) ----------

export const addEvento = async (req, res) => {
  const body = req.body || {};
  const { data, error } = validar(body, false);
  if (error) return res.status(400).json({ error });
  const { registro, error: errorRegistro } = validarRegistro(body.registro);
  if (errorRegistro) return res.status(400).json({ error: errorRegistro });

  try {
    const resultado = await createEvento(data, registro, req.user.id);
    if (!resultado.ok) return res.status(resultado.status).json({ error: resultado.error });
    res.status(201).json(conPermisos(req.user)(resultado.evento));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "No se pudo guardar el evento" });
  }
};

export const updateEventoById = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  const body = req.body || {};
  const { data, error } = validar(body, true);
  if (error) return res.status(400).json({ error });
  const { registro, error: errorRegistro } = validarRegistro(body.registro);
  if (errorRegistro) return res.status(400).json({ error: errorRegistro });

  try {
    const resultado = await updateEvento(id, data, registro, req.user.id);
    if (!resultado.ok) return res.status(resultado.status).json({ error: resultado.error });
    res.json(conPermisos(req.user)(resultado.evento));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "No se pudo guardar el evento" });
  }
};

export const deleteEventoById = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  try {
    const evento = await getEventoById(id);
    if (!evento) return res.status(404).json({ error: "Evento no encontrado" });
    if (!puedeBorrar(req.user, evento)) {
      return res.status(403).json({ error: "Sólo gerencia o quien creó el evento puede eliminarlo" });
    }
    await deleteEvento(id);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "No se pudo eliminar el evento" });
  }
};
