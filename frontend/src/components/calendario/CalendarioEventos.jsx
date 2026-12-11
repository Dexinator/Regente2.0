import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import EventoDetalle from "./EventoDetalle.jsx";
import EventoForm from "./EventoForm.jsx";
import { getEventos } from "../../utils/eventos-api.js";
import { getUserRole } from "../../utils/auth.js";
import { hoyCDMX } from "../../utils/fechas.js";
import {
  TIPOS,
  ORDEN_TIPOS,
  fechaLarga,
  fechaRelativa,
  formatoHorario,
  mesDe,
  nombreMes,
  semanasDelMes,
  sumarMeses,
} from "../../utils/calendario.js";

const DIAS = [
  { corto: "L", largo: "lunes" },
  { corto: "M", largo: "martes" },
  { corto: "M", largo: "miércoles" },
  { corto: "J", largo: "jueves" },
  { corto: "V", largo: "viernes" },
  { corto: "S", largo: "sábado" },
  { corto: "D", largo: "domingo" },
];

const PROXIMOS = 6;

function Flecha({ direccion }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={direccion === "atras" ? "M15 19l-7-7 7-7" : "M9 5l7 7-7 7"} />
    </svg>
  );
}

function TarjetaEvento({ evento, etiquetaFecha, onAbrir }) {
  const tipo = TIPOS[evento.tipo] ?? TIPOS.evento;
  const extras = [
    evento.personas_esperadas !== null && `${evento.personas_esperadas} personas`,
    evento.area_reservada,
    evento.taller && `${evento.taller.inscritos}/${evento.taller.cupo_max} inscritos`,
  ].filter(Boolean);

  return (
    <button
      type="button"
      onClick={() => onAbrir(evento)}
      className={`block w-full rounded-lg border border-l-4 border-white/10 bg-white/5 p-3 text-left hover:bg-white/10 ${tipo.barra}`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-gray-300">
          {etiquetaFecha && <span className="font-bold text-white">{etiquetaFecha} · </span>}
          {formatoHorario(evento.hora_inicio, evento.duracion_min)}
        </p>
        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-bold ${tipo.chip}`}>{tipo.label}</span>
      </div>
      <p className="mt-1 break-words text-lg font-bold leading-snug text-white">{evento.nombre}</p>
      {extras.length > 0 && <p className="mt-1 text-sm text-gray-400">{extras.join(" · ")}</p>}
    </button>
  );
}

export default function CalendarioEventos() {
  const [hoy] = useState(() => hoyCDMX());
  const [mes, setMes] = useState(() => mesDe(hoy));
  const [seleccion, setSeleccion] = useState(hoy);
  const [eventos, setEventos] = useState([]);
  const [proximos, setProximos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [hoja, setHoja] = useState(null); // {tipo:'detalle', evento} | {tipo:'form', evento, fecha}
  const [aviso, setAviso] = useState(null);
  const [esGerencia, setEsGerencia] = useState(false);
  const pedido = useRef(0);
  const timerAviso = useRef(null);

  const semanas = useMemo(() => semanasDelMes(mes), [mes]);
  const desde = semanas[0][0];
  const hasta = semanas[semanas.length - 1][6];

  useEffect(() => {
    setEsGerencia(["gerente", "admin", "administrador"].includes(getUserRole()));
    return () => clearTimeout(timerAviso.current);
  }, []);

  const avisar = useCallback((tipo, texto) => {
    clearTimeout(timerAviso.current);
    setAviso({ tipo, texto });
    timerAviso.current = setTimeout(() => setAviso(null), 3500);
  }, []);

  const cargar = useCallback(async () => {
    const id = ++pedido.current;
    setCargando(true);
    try {
      const [delMes, siguientes] = await Promise.all([
        getEventos({ desde, hasta }),
        getEventos({ desde: hoy, limite: PROXIMOS }),
      ]);
      if (id !== pedido.current) return; // ya se pidió otro mes
      setEventos(delMes);
      setProximos(siguientes);
      setError("");
    } catch (err) {
      if (id !== pedido.current) return;
      setError(err.message);
    } finally {
      if (id === pedido.current) setCargando(false);
    }
  }, [desde, hasta, hoy]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Al volver a la pestaña (p. ej. tablet de la barra) se refresca solo.
  useEffect(() => {
    const alVolver = () => document.visibilityState === "visible" && cargar();
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, [cargar]);

  const porDia = useMemo(() => {
    const mapa = new Map();
    for (const e of eventos) {
      if (!mapa.has(e.fecha)) mapa.set(e.fecha, []);
      mapa.get(e.fecha).push(e);
    }
    return mapa;
  }, [eventos]);

  const delDia = porDia.get(seleccion) ?? [];
  const seleccionVisible = seleccion >= desde && seleccion <= hasta;

  const cambiarMes = (n) => {
    const nuevo = sumarMeses(mes, n);
    setMes(nuevo);
    // La selección sigue al mes: hoy si es el mes actual, si no el día 1.
    setSeleccion(nuevo === mesDe(hoy) ? hoy : `${nuevo}-01`);
  };

  const irAHoy = () => {
    setMes(mesDe(hoy));
    setSeleccion(hoy);
  };

  const elegirDia = (fecha) => {
    setSeleccion(fecha);
    if (mesDe(fecha) !== mes) setMes(mesDe(fecha));
  };

  const alGuardar = (evento, mensaje) => {
    setHoja({ tipo: "detalle", evento });
    setSeleccion(evento.fecha);
    setMes(mesDe(evento.fecha));
    avisar("exito", mensaje);
    cargar();
  };

  const alActualizar = (evento) => {
    setHoja({ tipo: "detalle", evento });
    cargar();
  };

  const alEliminar = () => {
    setHoja(null);
    avisar("exito", "Evento eliminado");
    cargar();
  };

  const enMesActual = mes === mesDe(hoy);
  const primeraCarga = cargando && eventos.length === 0 && !error;

  return (
    <div className="space-y-6 pb-10">
      {aviso && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed left-1/2 top-4 z-[70] -translate-x-1/2 rounded-lg px-4 py-2 font-bold shadow-lg ${
            aviso.tipo === "error" ? "bg-red-600 text-white" : "bg-amarillo text-negro"
          }`}
        >
          {aviso.texto}
        </div>
      )}

      {/* Mes */}
      <section aria-label="Calendario del mes">
        <div className="mb-3 flex items-center gap-1">
          <button
            type="button"
            onClick={() => cambiarMes(-1)}
            aria-label="Mes anterior"
            className="flex h-11 w-11 items-center justify-center rounded-full text-white hover:bg-white/10"
          >
            <Flecha direccion="atras" />
          </button>
          <h2 className="flex-1 text-center text-xl font-bold text-white" aria-live="polite">
            {nombreMes(mes)}
          </h2>
          <button
            type="button"
            onClick={() => cambiarMes(1)}
            aria-label="Mes siguiente"
            className="flex h-11 w-11 items-center justify-center rounded-full text-white hover:bg-white/10"
          >
            <Flecha direccion="adelante" />
          </button>
          <button
            type="button"
            onClick={irAHoy}
            disabled={enMesActual && seleccion === hoy}
            className="ml-1 h-11 rounded-full border border-amarillo px-4 text-sm font-bold text-amarillo hover:bg-amarillo/10 disabled:border-white/15 disabled:text-gray-500"
          >
            Hoy
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center" aria-hidden="true">
          {DIAS.map((d) => (
            <div key={d.largo} className="pb-1 text-xs font-bold text-gray-400">
              {d.corto}
            </div>
          ))}
        </div>

        <div className={`grid grid-cols-7 gap-1 ${cargando && !primeraCarga ? "opacity-70" : ""}`}>
          {semanas.flat().map((fecha) => {
            const lista = porDia.get(fecha) ?? [];
            const fuera = mesDe(fecha) !== mes;
            const esHoy = fecha === hoy;
            const elegido = fecha === seleccion;
            const pasado = fecha < hoy;
            const tipos = ORDEN_TIPOS.filter((t) => lista.some((e) => e.tipo === t));
            return (
              <button
                key={fecha}
                type="button"
                onClick={() => elegirDia(fecha)}
                aria-pressed={elegido}
                aria-label={`${fechaLarga(fecha)}, ${
                  lista.length === 0 ? "libre" : lista.length === 1 ? "1 evento" : `${lista.length} eventos`
                }`}
                className={`relative flex h-14 flex-col items-center justify-start rounded-lg border pt-1.5 transition-colors ${
                  elegido
                    ? "border-amarillo bg-amarillo/15"
                    : lista.length
                      ? "border-vino bg-vino/45 hover:bg-vino/60"
                      : "border-transparent bg-white/5 hover:bg-white/10"
                } ${fuera ? "opacity-35" : ""}`}
              >
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${
                    esHoy ? "bg-amarillo text-negro" : pasado && !lista.length ? "text-gray-500" : "text-white"
                  }`}
                >
                  {Number(fecha.slice(8))}
                </span>
                <span className="mt-1 flex h-2 items-center gap-0.5">
                  {tipos.map((t) => (
                    <span key={t} className={`h-1.5 w-1.5 rounded-full ${TIPOS[t].punto}`} />
                  ))}
                  {lista.length > 1 && <span className="ml-0.5 text-[10px] font-bold leading-none text-gray-200">{lista.length}</span>}
                </span>
              </button>
            );
          })}
        </div>

        <ul className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-gray-300">
          {ORDEN_TIPOS.map((t) => (
            <li key={t} className="flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${TIPOS[t].punto}`} aria-hidden="true" />
              {TIPOS[t].label}
            </li>
          ))}
          <li className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-white/10" aria-hidden="true" />
            Día libre
          </li>
        </ul>
      </section>

      {error && (
        <div role="alert" className="rounded-lg border border-red-500/50 bg-red-950/60 p-3 text-sm text-red-100">
          <p>{error}</p>
          <button type="button" onClick={cargar} className="mt-2 h-10 rounded-lg bg-red-600 px-4 font-bold text-white">
            Reintentar
          </button>
        </div>
      )}

      {/* Día elegido */}
      {seleccionVisible && (
        <section aria-label="Día seleccionado">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-white">{fechaLarga(seleccion)}</h2>
              <p className="text-sm text-gray-400">
                {primeraCarga
                  ? "Cargando…"
                  : delDia.length === 0
                    ? seleccion < hoy
                      ? "No hubo eventos"
                      : "Día libre"
                    : delDia.length === 1
                      ? "1 evento"
                      : `${delDia.length} eventos`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setHoja({ tipo: "form", evento: null, fecha: seleccion })}
              className="h-12 shrink-0 rounded-lg bg-amarillo px-4 font-bold text-negro hover:bg-yellow-500"
            >
              + Agregar
            </button>
          </div>
          {delDia.length > 0 && (
            <div className="space-y-2">
              {delDia.map((e) => (
                <TarjetaEvento key={e.id} evento={e} onAbrir={(ev) => setHoja({ tipo: "detalle", evento: ev })} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Lo que viene */}
      <section aria-label="Próximos eventos">
        <h2 className="mb-3 text-lg font-bold text-white">Lo que viene</h2>
        {primeraCarga ? (
          <div className="space-y-2" aria-hidden="true">
            <div className="h-20 animate-pulse rounded-lg bg-white/5" />
            <div className="h-20 animate-pulse rounded-lg bg-white/5" />
          </div>
        ) : proximos.length === 0 ? (
          <p className="rounded-lg bg-white/5 p-4 text-center text-sm text-gray-400">
            No hay eventos próximos. Toca un día y luego <span className="font-bold text-gray-200">+ Agregar</span>.
          </p>
        ) : (
          <div className="space-y-2">
            {proximos.map((e) => (
              <TarjetaEvento
                key={e.id}
                evento={e}
                etiquetaFecha={fechaRelativa(e.fecha, hoy)}
                onAbrir={(ev) => setHoja({ tipo: "detalle", evento: ev })}
              />
            ))}
          </div>
        )}
      </section>

      {hoja?.tipo === "detalle" && (
        <EventoDetalle
          key={`detalle-${hoja.evento.id}`}
          evento={hoja.evento}
          hoy={hoy}
          esGerencia={esGerencia}
          avisar={avisar}
          onEditar={(evento) => setHoja({ tipo: "form", evento })}
          onActualizado={alActualizar}
          onEliminado={alEliminar}
          onCerrar={() => setHoja(null)}
        />
      )}
      {hoja?.tipo === "form" && (
        <EventoForm
          key={`form-${hoja.evento?.id ?? "nuevo"}`}
          evento={hoja.evento}
          fechaInicial={hoja.fecha}
          onGuardado={alGuardar}
          onCerrar={() => setHoja(hoja.evento ? { tipo: "detalle", evento: hoja.evento } : null)}
        />
      )}
    </div>
  );
}
