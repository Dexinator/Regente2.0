import { useEffect, useMemo, useRef, useState } from "react";
import Hoja from "./Hoja.jsx";
import { crearEvento, actualizarEvento, getEventos, getOpcionesEvento } from "../../utils/eventos-api.js";
import {
  TIPOS,
  ORDEN_TIPOS,
  fechaLarga,
  formatoHora,
  formatoHorario,
  horaFin,
  seEmpalman,
} from "../../utils/calendario.js";

const DURACIONES = [
  { min: 60, label: "1 h" },
  { min: 120, label: "2 h" },
  { min: 180, label: "3 h" },
  { min: 240, label: "4 h" },
];

const INPUT =
  "w-full rounded-lg border border-white/15 bg-negro px-3 py-3 text-base text-white placeholder:text-gray-500 focus:border-amarillo focus:outline-none";
const LABEL = "mb-1.5 block text-sm font-bold text-gray-200";

const formInicial = (evento, fecha) => ({
  tipo: evento?.tipo ?? "evento",
  nombre: evento?.nombre ?? "",
  fecha: evento?.fecha ?? fecha ?? "",
  hora_inicio: evento?.hora_inicio ?? "18:00",
  duracion_min: evento?.duracion_min ?? null,
  organizadores: evento?.organizadores ?? "",
  contacto: evento?.contacto ?? "",
  personas_esperadas: evento?.personas_esperadas ?? "",
  area_reservada: evento?.area_reservada ?? "",
  descripcion: evento?.descripcion ?? "",
  requerimientos: evento?.requerimientos ?? "",
  // Liga con el registro público de talleres
  registroModo: "ninguno", // ninguno | nuevo | existente
  cupo: "",
  tallerExistente: "",
  desligar: false,
});

export default function EventoForm({ evento, fechaInicial, onGuardado, onCerrar }) {
  const editando = Boolean(evento);
  const inicial = useMemo(() => formInicial(evento, fechaInicial), [evento, fechaInicial]);
  const [form, setForm] = useState(inicial);
  const [errores, setErrores] = useState({});
  const [errorGeneral, setErrorGeneral] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [opciones, setOpciones] = useState({ areas: [], talleres: [] });
  const [mismoDia, setMismoDia] = useState([]);
  const [otraDuracion, setOtraDuracion] = useState(
    () => inicial.duracion_min !== null && !DURACIONES.some((d) => d.min === inicial.duracion_min)
  );
  const refs = { nombre: useRef(null), fecha: useRef(null), hora_inicio: useRef(null), cupo: useRef(null), tallerExistente: useRef(null) };

  const set = (campo, valor) => {
    setForm((f) => ({ ...f, [campo]: valor }));
    if (errores[campo]) setErrores((e) => ({ ...e, [campo]: undefined }));
  };

  useEffect(() => {
    let vigente = true;
    getOpcionesEvento()
      .then((o) => vigente && setOpciones(o))
      .catch(() => {}); // son sugerencias: el formulario funciona sin ellas
    return () => {
      vigente = false;
    };
  }, []);

  // Qué más hay ese día, para avisar de empalmes antes de guardar.
  useEffect(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.fecha)) {
      setMismoDia([]);
      return;
    }
    let vigente = true;
    getEventos({ desde: form.fecha, hasta: form.fecha })
      .then((lista) => vigente && setMismoDia(lista.filter((e) => e.id !== evento?.id)))
      .catch(() => vigente && setMismoDia([]));
    return () => {
      vigente = false;
    };
  }, [form.fecha, evento?.id]);

  const empalmes = useMemo(
    () => (form.hora_inicio ? mismoDia.filter((e) => seEmpalman(form, e)) : []),
    [mismoDia, form.hora_inicio, form.duracion_min]
  );

  const hayCambios = JSON.stringify(form) !== JSON.stringify(inicial);

  const cerrar = () => {
    if (guardando) return;
    if (hayCambios && !window.confirm("Hay cambios sin guardar. ¿Salir de todos modos?")) return;
    onCerrar();
  };

  const elegirTaller = (id) => {
    const taller = opciones.talleres.find((t) => String(t.id) === String(id));
    setForm((f) => ({
      ...f,
      tallerExistente: id,
      // Si todavía no capturan nada, se toma lo que ya tiene el taller.
      nombre: f.nombre.trim() || !taller ? f.nombre : taller.nombre,
      fecha: taller?.fecha && !editando && f.fecha === inicial.fecha ? taller.fecha : f.fecha,
      hora_inicio: taller?.hora_inicio && !editando && f.hora_inicio === inicial.hora_inicio ? taller.hora_inicio : f.hora_inicio,
    }));
    if (errores.tallerExistente) setErrores((e) => ({ ...e, tallerExistente: undefined }));
  };

  const validar = () => {
    const e = {};
    if (form.nombre.trim().length < 2) e.nombre = "Ponle nombre al evento";
    if (!form.fecha) e.fecha = "Elige la fecha";
    if (!form.hora_inicio) e.hora_inicio = "Elige la hora";
    if (form.tipo === "taller" && !evento?.taller) {
      if (form.registroModo === "nuevo" && !(Number(form.cupo) > 0)) e.cupo = "Indica el cupo";
      if (form.registroModo === "existente" && !form.tallerExistente) e.tallerExistente = "Elige el taller";
    }
    return e;
  };

  const guardar = async (ev) => {
    ev.preventDefault();
    if (guardando) return;
    const e = validar();
    setErrores(e);
    const primero = Object.keys(e)[0];
    if (primero) {
      refs[primero]?.current?.focus();
      refs[primero]?.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }

    const cuerpo = {
      tipo: form.tipo,
      nombre: form.nombre.trim(),
      fecha: form.fecha,
      hora_inicio: form.hora_inicio,
      duracion_min: form.duracion_min,
      organizadores: form.organizadores,
      contacto: form.contacto,
      personas_esperadas: form.personas_esperadas === "" ? null : Number(form.personas_esperadas),
      area_reservada: form.area_reservada,
      descripcion: form.descripcion,
      requerimientos: form.requerimientos,
    };
    if (evento?.taller) {
      if (form.desligar) cuerpo.registro = { modo: "ninguno" };
    } else if (form.tipo === "taller") {
      if (form.registroModo === "nuevo") cuerpo.registro = { modo: "nuevo", cupo_max: Number(form.cupo) };
      if (form.registroModo === "existente") {
        cuerpo.registro = { modo: "existente", taller_id: Number(form.tallerExistente) };
      }
    }

    setGuardando(true);
    setErrorGeneral("");
    try {
      const guardado = editando ? await actualizarEvento(evento.id, cuerpo) : await crearEvento(cuerpo);
      onGuardado(guardado, editando ? "Cambios guardados" : "Evento agregado al calendario");
    } catch (err) {
      setErrorGeneral(err.message);
      setGuardando(false);
    }
  };

  const fin = horaFin(form.hora_inicio, form.duracion_min);
  const mostrarRegistro = form.tipo === "taller" || Boolean(evento?.taller);

  return (
    <Hoja
      titulo={editando ? "Editar evento" : "Nuevo evento"}
      onCerrar={cerrar}
      pie={
        <div className="space-y-2">
          {errorGeneral && (
            <p role="alert" className="rounded-lg bg-red-950 px-3 py-2 text-sm text-red-200">
              {errorGeneral}
            </p>
          )}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={cerrar}
              disabled={guardando}
              className="h-12 flex-1 rounded-lg border border-white/20 font-bold text-white hover:bg-white/10 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="form-evento"
              disabled={guardando}
              className="h-12 flex-[2] rounded-lg bg-amarillo font-bold text-negro hover:bg-yellow-500 disabled:opacity-60"
            >
              {guardando ? "Guardando…" : editando ? "Guardar cambios" : "Agregar al calendario"}
            </button>
          </div>
        </div>
      }
    >
      <form id="form-evento" onSubmit={guardar} noValidate className="space-y-5">
        {/* Tipo */}
        <div role="radiogroup" aria-label="Tipo" className="grid grid-cols-3 gap-2">
          {ORDEN_TIPOS.map((tipo) => {
            const activo = form.tipo === tipo;
            return (
              <button
                key={tipo}
                type="button"
                role="radio"
                aria-checked={activo}
                onClick={() => set("tipo", tipo)}
                className={`h-12 rounded-lg border text-sm font-bold transition-colors ${
                  activo ? TIPOS[tipo].activo : "border-white/15 bg-negro text-gray-300 hover:border-white/40"
                }`}
              >
                {TIPOS[tipo].label}
              </button>
            );
          })}
        </div>

        <div>
          <label htmlFor="ev-nombre" className={LABEL}>
            Nombre
          </label>
          <input
            id="ev-nombre"
            ref={refs.nombre}
            value={form.nombre}
            onChange={(e) => set("nombre", e.target.value)}
            maxLength={120}
            autoComplete="off"
            placeholder={
              form.tipo === "cumpleanos" ? "Cumpleaños de…" : form.tipo === "taller" ? "Taller de…" : "Nombre del evento"
            }
            aria-invalid={Boolean(errores.nombre)}
            className={`${INPUT} ${errores.nombre ? "border-red-500" : ""}`}
          />
          {errores.nombre && <p className="mt-1 text-sm text-red-400">{errores.nombre}</p>}
        </div>

        {/* Cuándo */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="ev-fecha" className={LABEL}>
              Fecha
            </label>
            <input
              id="ev-fecha"
              ref={refs.fecha}
              type="date"
              value={form.fecha}
              onChange={(e) => set("fecha", e.target.value)}
              aria-invalid={Boolean(errores.fecha)}
              className={`${INPUT} [color-scheme:dark] ${errores.fecha ? "border-red-500" : ""}`}
            />
            {errores.fecha && <p className="mt-1 text-sm text-red-400">{errores.fecha}</p>}
          </div>
          <div>
            <label htmlFor="ev-hora" className={LABEL}>
              Hora de inicio
            </label>
            <input
              id="ev-hora"
              ref={refs.hora_inicio}
              type="time"
              step={900}
              value={form.hora_inicio}
              onChange={(e) => set("hora_inicio", e.target.value)}
              aria-invalid={Boolean(errores.hora_inicio)}
              className={`${INPUT} [color-scheme:dark] ${errores.hora_inicio ? "border-red-500" : ""}`}
            />
            {errores.hora_inicio && <p className="mt-1 text-sm text-red-400">{errores.hora_inicio}</p>}
          </div>
        </div>

        <div>
          <p id="ev-duracion" className={LABEL}>
            Duración aproximada <span className="font-normal text-gray-400">(opcional)</span>
          </p>
          <div role="group" aria-labelledby="ev-duracion" className="flex flex-wrap gap-2">
            {DURACIONES.map((d) => {
              const activo = !otraDuracion && form.duracion_min === d.min;
              return (
                <button
                  key={d.min}
                  type="button"
                  aria-pressed={activo}
                  onClick={() => {
                    setOtraDuracion(false);
                    set("duracion_min", activo ? null : d.min);
                  }}
                  className={`h-11 min-w-14 rounded-full border px-4 text-sm font-bold ${
                    activo ? "border-amarillo bg-amarillo text-negro" : "border-white/15 bg-negro text-gray-200 hover:border-white/40"
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={otraDuracion}
              onClick={() => {
                setOtraDuracion((v) => !v);
                if (otraDuracion) set("duracion_min", null);
              }}
              className={`h-11 rounded-full border px-4 text-sm font-bold ${
                otraDuracion ? "border-amarillo bg-amarillo text-negro" : "border-white/15 bg-negro text-gray-200 hover:border-white/40"
              }`}
            >
              Otra
            </button>
          </div>
          {otraDuracion && (
            <div className="mt-2 flex items-center gap-2">
              <input
                type="number"
                inputMode="decimal"
                min={0.25}
                max={24}
                step={0.25}
                aria-label="Duración en horas"
                value={form.duracion_min ? form.duracion_min / 60 : ""}
                onChange={(e) => {
                  const horas = Number(e.target.value);
                  set("duracion_min", horas > 0 ? Math.min(1440, Math.max(15, Math.round(horas * 60))) : null);
                }}
                className={`${INPUT} w-28`}
              />
              <span className="text-sm text-gray-300">horas</span>
            </div>
          )}
          {fin && <p className="mt-2 text-sm text-gray-400">Termina aprox. a las {formatoHora(fin)}</p>}
        </div>

        {/* Qué más hay ese día */}
        {mismoDia.length > 0 && (
          <div
            role="status"
            className={`rounded-lg border px-3 py-2.5 text-sm ${
              empalmes.length ? "border-amarillo/60 bg-amarillo/10 text-yellow-100" : "border-white/10 bg-white/5 text-gray-300"
            }`}
          >
            <p className="font-bold">
              {empalmes.length
                ? "Ojo: se empalma con otro evento"
                : `Ese día ya hay ${mismoDia.length === 1 ? "otro evento" : `${mismoDia.length} eventos`}`}
            </p>
            <ul className="mt-1 space-y-0.5">
              {mismoDia.map((e) => (
                <li key={e.id}>
                  {formatoHorario(e.hora_inicio, e.duracion_min)} · {e.nombre}
                  {e.area_reservada ? ` (${e.area_reservada})` : ""}
                </li>
              ))}
            </ul>
            {empalmes.length > 0 && <p className="mt-1 text-xs opacity-80">Puedes guardarlo de todos modos.</p>}
          </div>
        )}
        {form.fecha && mismoDia.length === 0 && !editando && (
          <p className="text-sm text-emerald-300">✓ {fechaLarga(form.fecha)} está libre</p>
        )}

        {/* Quién */}
        <div>
          <label htmlFor="ev-org" className={LABEL}>
            Organizadorx/s
          </label>
          <input
            id="ev-org"
            value={form.organizadores}
            onChange={(e) => set("organizadores", e.target.value)}
            maxLength={200}
            autoComplete="off"
            className={INPUT}
          />
        </div>
        <div>
          <label htmlFor="ev-contacto" className={LABEL}>
            Contacto
          </label>
          <input
            id="ev-contacto"
            value={form.contacto}
            onChange={(e) => set("contacto", e.target.value)}
            maxLength={200}
            autoComplete="off"
            placeholder="Teléfono, @instagram o correo"
            className={INPUT}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="ev-personas" className={LABEL}>
              Personas esperadas
            </label>
            <input
              id="ev-personas"
              type="number"
              inputMode="numeric"
              min={0}
              max={5000}
              value={form.personas_esperadas}
              onChange={(e) => set("personas_esperadas", e.target.value.replace(/\D/g, ""))}
              className={INPUT}
            />
          </div>
          <div>
            <label htmlFor="ev-area" className={LABEL}>
              Área reservada
            </label>
            <input
              id="ev-area"
              list="ev-areas"
              value={form.area_reservada}
              onChange={(e) => set("area_reservada", e.target.value)}
              maxLength={120}
              autoComplete="off"
              placeholder="Ninguna"
              className={INPUT}
            />
            <datalist id="ev-areas">
              {opciones.areas.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
          </div>
        </div>

        <div>
          <label htmlFor="ev-desc" className={LABEL}>
            Descriptivo breve
          </label>
          <textarea
            id="ev-desc"
            rows={2}
            value={form.descripcion}
            onChange={(e) => set("descripcion", e.target.value)}
            maxLength={1000}
            className={INPUT}
          />
        </div>
        <div>
          <label htmlFor="ev-req" className={LABEL}>
            Requerimientos <span className="font-normal text-gray-400">(opcional)</span>
          </label>
          <textarea
            id="ev-req"
            rows={3}
            value={form.requerimientos}
            onChange={(e) => set("requerimientos", e.target.value)}
            maxLength={2000}
            placeholder="Sonido, mesas, proyector, montaje…"
            className={INPUT}
          />
        </div>

        {/* Registro público del taller */}
        {mostrarRegistro && (
          <fieldset className="rounded-lg border border-emerald-400/30 bg-emerald-400/5 p-3">
            <legend className="px-1 text-sm font-bold text-emerald-300">Registro en línea</legend>

            {evento?.taller ? (
              <div className="space-y-2 text-sm">
                <p className="text-gray-200">
                  Ligado a <span className="font-bold text-white">/taller/{evento.taller.slug}</span> ·{" "}
                  {evento.taller.inscritos}/{evento.taller.cupo_max} inscritos
                </p>
                <p className="text-gray-400">Si cambias el nombre o la fecha, la página de registro se actualiza sola.</p>
                <label className="flex min-h-11 items-center gap-3 text-gray-200">
                  <input
                    type="checkbox"
                    checked={form.desligar}
                    onChange={(e) => set("desligar", e.target.checked)}
                    className="h-5 w-5 accent-amarillo"
                  />
                  Quitar la liga (los inscritos no se borran)
                </label>
              </div>
            ) : (
              <div className="space-y-1">
                {[
                  { modo: "ninguno", label: "Sin registro en línea" },
                  { modo: "nuevo", label: "Abrir registro en línea" },
                  ...(opciones.talleres.length ? [{ modo: "existente", label: "Ligar un registro que ya existe" }] : []),
                ].map((o) => (
                  <label key={o.modo} className="flex min-h-11 items-center gap-3 text-sm text-gray-100">
                    <input
                      type="radio"
                      name="ev-registro"
                      checked={form.registroModo === o.modo}
                      onChange={() => {
                        setForm((f) => ({
                          ...f,
                          registroModo: o.modo,
                          cupo: o.modo === "nuevo" && !f.cupo ? String(f.personas_esperadas || 20) : f.cupo,
                        }));
                      }}
                      className="h-5 w-5 accent-amarillo"
                    />
                    {o.label}
                  </label>
                ))}

                {form.registroModo === "nuevo" && (
                  <div className="pt-1">
                    <label htmlFor="ev-cupo" className={LABEL}>
                      Cupo
                    </label>
                    <input
                      id="ev-cupo"
                      ref={refs.cupo}
                      type="number"
                      inputMode="numeric"
                      min={1}
                      value={form.cupo}
                      onChange={(e) => set("cupo", e.target.value.replace(/\D/g, ""))}
                      aria-invalid={Boolean(errores.cupo)}
                      className={`${INPUT} w-28 ${errores.cupo ? "border-red-500" : ""}`}
                    />
                    {errores.cupo && <p className="mt-1 text-sm text-red-400">{errores.cupo}</p>}
                    <p className="mt-2 text-sm text-gray-400">
                      Al guardar se crea la página pública de registro con este nombre y fecha. El link y el QR quedan en la
                      ficha del evento.
                    </p>
                  </div>
                )}

                {form.registroModo === "existente" && (
                  <div className="pt-1">
                    <label htmlFor="ev-taller" className={LABEL}>
                      Registro
                    </label>
                    <select
                      id="ev-taller"
                      ref={refs.tallerExistente}
                      value={form.tallerExistente}
                      onChange={(e) => elegirTaller(e.target.value)}
                      aria-invalid={Boolean(errores.tallerExistente)}
                      className={`${INPUT} ${errores.tallerExistente ? "border-red-500" : ""}`}
                    >
                      <option value="">Elige uno…</option>
                      {opciones.talleres.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nombre} ({t.inscritos}/{t.cupo_max})
                        </option>
                      ))}
                    </select>
                    {errores.tallerExistente && <p className="mt-1 text-sm text-red-400">{errores.tallerExistente}</p>}
                    <p className="mt-2 text-sm text-gray-400">
                      La página de registro tomará el nombre y la fecha de este evento.
                    </p>
                  </div>
                )}
              </div>
            )}
          </fieldset>
        )}
      </form>
    </Hoja>
  );
}
