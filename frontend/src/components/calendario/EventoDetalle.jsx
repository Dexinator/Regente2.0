import { useEffect, useState } from "react";
import QRCode from "qrcode";
import Hoja from "./Hoja.jsx";
import { actualizarEvento, eliminarEvento, getDerramaSugerida } from "../../utils/eventos-api.js";
import {
  TIPOS,
  fechaLarga,
  formatoDuracion,
  formatoHora,
  formatoHorario,
  linkContacto,
  pesos,
} from "../../utils/calendario.js";

// Sitio público donde la gente se registra (proyecto talleres-palacio en Vercel)
const TALLERES_URL = (import.meta.env.PUBLIC_TALLERES_URL || "https://talleres-palacio.vercel.app").replace(/\/$/, "");
const urlPublica = (slug) => `${TALLERES_URL}/taller/${slug}`;

const BOTON_SEC =
  "flex h-11 flex-1 items-center justify-center rounded-lg border border-white/20 px-3 text-sm font-bold text-white hover:bg-white/10 disabled:opacity-50";

function Dato({ etiqueta, children }) {
  return (
    <div>
      <dt className="text-xs font-bold uppercase tracking-wide text-gray-400">{etiqueta}</dt>
      <dd className="mt-0.5 whitespace-pre-wrap break-words text-base text-white">{children}</dd>
    </div>
  );
}

function RegistroTaller({ taller, esGerencia, avisar }) {
  const lleno = taller.inscritos >= taller.cupo_max;
  const porcentaje = Math.min(100, Math.round((taller.inscritos / taller.cupo_max) * 100));

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(urlPublica(taller.slug));
      avisar("exito", "Link copiado");
    } catch {
      window.prompt("Copia el link:", urlPublica(taller.slug));
    }
  };

  const descargarQR = async () => {
    try {
      const dataUrl = await QRCode.toDataURL(urlPublica(taller.slug), { width: 1024, margin: 2, errorCorrectionLevel: "M" });
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `qr-${taller.slug}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      avisar("error", "No se pudo generar el QR");
    }
  };

  return (
    <section className="rounded-lg border border-emerald-400/30 bg-emerald-400/5 p-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-bold text-emerald-300">Registro en línea</h3>
        <span className={`text-xs font-bold ${taller.activo ? "text-emerald-300" : "text-gray-400"}`}>
          {taller.activo ? (lleno ? "Cupo lleno" : "Abierto") : "Pausado"}
        </span>
      </div>
      <p className="mt-1 text-2xl font-bold text-white">
        {taller.inscritos}
        <span className="text-base font-normal text-gray-400"> / {taller.cupo_max} inscritos</span>
      </p>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-white/10"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={taller.cupo_max}
        aria-valuenow={taller.inscritos}
        aria-label="Lugares ocupados"
      >
        <div className={`h-full rounded-full ${lleno ? "bg-red-400" : "bg-emerald-400"}`} style={{ width: `${porcentaje}%` }} />
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={copiar} className={BOTON_SEC}>
          Copiar link
        </button>
        <button type="button" onClick={descargarQR} className={BOTON_SEC}>
          Descargar QR
        </button>
      </div>
      {esGerencia && (
        <a href="/gerente/talleres" className="mt-3 block text-sm font-bold text-amarillo underline underline-offset-2">
          Ver quién se registró
        </a>
      )}
    </section>
  );
}

function Derrama({ evento, onActualizado, avisar }) {
  const [sugerida, setSugerida] = useState(null);
  const [errorSugerida, setErrorSugerida] = useState("");
  const [editando, setEditando] = useState(false);
  const [monto, setMonto] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    let vigente = true;
    setSugerida(null);
    setErrorSugerida("");
    getDerramaSugerida(evento.id)
      .then((d) => vigente && setSugerida(d))
      .catch((err) => vigente && setErrorSugerida(err.message));
    return () => {
      vigente = false;
    };
  }, [evento.id, evento.fecha, evento.hora_inicio, evento.duracion_min]);

  const guardar = async (valor) => {
    setGuardando(true);
    try {
      const actualizado = await actualizarEvento(evento.id, { derrama_estimada: valor });
      onActualizado(actualizado);
      setEditando(false);
      avisar("exito", valor === null ? "Derrama borrada" : "Derrama guardada");
    } catch (err) {
      avisar("error", err.message);
    } finally {
      setGuardando(false);
    }
  };

  const registrada = evento.derrama_estimada !== null;
  const haySugerencia = sugerida && !sugerida.aun_no_empieza && sugerida.ordenes > 0;
  const yaUsada = haySugerencia && registrada && Number(evento.derrama_estimada) === Number(sugerida.total);

  return (
    <section className="rounded-lg border border-white/10 bg-white/5 p-3">
      <h3 className="text-sm font-bold text-gray-200">Derrama económica</h3>

      {registrada ? (
        <p className="mt-1 text-2xl font-bold text-amarillo">
          {pesos(evento.derrama_estimada)} <span className="text-sm font-normal text-gray-400">estimado</span>
        </p>
      ) : (
        <p className="mt-1 text-sm text-gray-400">Todavía no se registra.</p>
      )}

      {/* Lo que dice el sistema */}
      <div className="mt-2 text-sm text-gray-300">
        {errorSugerida ? (
          <p className="text-red-300">{errorSugerida}</p>
        ) : !sugerida ? (
          <p className="text-gray-500">Consultando ventas…</p>
        ) : sugerida.aun_no_empieza ? (
          <p>Cuando empiece el evento aquí verás las ventas del sistema.</p>
        ) : sugerida.ordenes === 0 ? (
          <p>
            El sistema no tiene órdenes abiertas entre {formatoHora(sugerida.desde)} y {formatoHora(sugerida.hasta)}.
          </p>
        ) : (
          <p>
            Ventas en sistema de {formatoHora(sugerida.desde)} a {formatoHora(sugerida.hasta)}:{" "}
            <span className="font-bold text-white">{pesos(sugerida.total)}</span> en {sugerida.ordenes}{" "}
            {sugerida.ordenes === 1 ? "orden" : "órdenes"}.
            {sugerida.duracion_supuesta && " (Sin duración capturada: se tomaron 3 horas.)"}
          </p>
        )}
      </div>

      {editando ? (
        <form
          className="mt-3 flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (monto === "") return;
            guardar(Number(monto));
          }}
        >
          <div className="flex-1">
            <label htmlFor="derrama-monto" className="mb-1 block text-xs font-bold text-gray-300">
              Monto estimado ($)
            </label>
            <input
              id="derrama-monto"
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              autoFocus
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              className="h-11 w-full rounded-lg border border-white/15 bg-negro px-3 text-base text-white focus:border-amarillo focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={guardando || monto === ""}
            className="h-11 rounded-lg bg-amarillo px-4 text-sm font-bold text-negro disabled:opacity-50"
          >
            {guardando ? "…" : "Guardar"}
          </button>
          <button type="button" onClick={() => setEditando(false)} disabled={guardando} className="h-11 px-2 text-sm text-gray-300">
            Cancelar
          </button>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {haySugerencia && !yaUsada && (
            <button
              type="button"
              disabled={guardando}
              onClick={() => guardar(sugerida.total)}
              className="h-11 flex-1 rounded-lg bg-amarillo px-3 text-sm font-bold text-negro hover:bg-yellow-500 disabled:opacity-50"
            >
              {guardando ? "Guardando…" : `Usar ${pesos(sugerida.total)}`}
            </button>
          )}
          <button
            type="button"
            disabled={guardando}
            onClick={() => {
              setMonto(registrada ? String(evento.derrama_estimada) : "");
              setEditando(true);
            }}
            className={BOTON_SEC}
          >
            {registrada ? "Cambiar monto" : "Escribir monto"}
          </button>
        </div>
      )}
    </section>
  );
}

export default function EventoDetalle({ evento, hoy, esGerencia, onEditar, onActualizado, onEliminado, onCerrar, avisar }) {
  const [confirmando, setConfirmando] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [error, setError] = useState("");

  const tipo = TIPOS[evento.tipo] ?? TIPOS.evento;
  const contacto = linkContacto(evento.contacto);
  const yaEmpezo = evento.fecha <= hoy;
  const yaPaso = evento.fecha < hoy;

  const eliminar = async () => {
    setEliminando(true);
    setError("");
    try {
      await eliminarEvento(evento.id);
      onEliminado(evento);
    } catch (err) {
      setError(err.message);
      setEliminando(false);
    }
  };

  const autoria = [
    evento.creado_por_nombre && `Lo agregó ${evento.creado_por_nombre}`,
    evento.actualizado_por_nombre && `última edición de ${evento.actualizado_por_nombre}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Hoja
      titulo={evento.nombre}
      onCerrar={() => !eliminando && onCerrar()}
      pie={
        confirmando ? (
          <div className="space-y-2">
            <p className="text-sm text-gray-200">
              ¿Eliminar <span className="font-bold">{evento.nombre}</span> del calendario?
              {evento.taller && " La página de registro y sus inscritos no se borran."}
            </p>
            {error && (
              <p role="alert" className="text-sm text-red-300">
                {error}
              </p>
            )}
            <div className="flex gap-3">
              <button type="button" onClick={() => setConfirmando(false)} disabled={eliminando} className={`${BOTON_SEC} h-12`}>
                No, conservar
              </button>
              <button
                type="button"
                onClick={eliminar}
                disabled={eliminando}
                className="h-12 flex-1 rounded-lg bg-red-600 font-bold text-white hover:bg-red-500 disabled:opacity-60"
              >
                {eliminando ? "Eliminando…" : "Sí, eliminar"}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex gap-3">
            {evento.puede_borrar && (
              <button
                type="button"
                onClick={() => setConfirmando(true)}
                className="h-12 rounded-lg border border-red-500/50 px-4 font-bold text-red-300 hover:bg-red-500/10"
              >
                Eliminar
              </button>
            )}
            <button
              type="button"
              onClick={() => onEditar(evento)}
              className="h-12 flex-1 rounded-lg bg-amarillo font-bold text-negro hover:bg-yellow-500"
            >
              Editar
            </button>
          </div>
        )
      }
    >
      <div className="space-y-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${tipo.chip}`}>{tipo.label}</span>
            {yaPaso && <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-bold text-gray-300">Ya pasó</span>}
            {evento.fecha === hoy && (
              <span className="rounded-full bg-amarillo px-2.5 py-0.5 text-xs font-bold text-negro">Hoy</span>
            )}
          </div>
          <p className="mt-2 text-xl font-bold text-white">{fechaLarga(evento.fecha)}</p>
          <p className="text-base text-gray-200">
            {formatoHorario(evento.hora_inicio, evento.duracion_min)}
            {evento.duracion_min ? <span className="text-gray-400"> · {formatoDuracion(evento.duracion_min)} aprox.</span> : null}
          </p>
        </div>

        {(evento.personas_esperadas !== null || evento.area_reservada) && (
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-white/5 p-3">
              <p className="text-xs font-bold uppercase tracking-wide text-gray-400">Se esperan</p>
              <p className="mt-0.5 text-lg font-bold text-white">
                {evento.personas_esperadas !== null ? `${evento.personas_esperadas} personas` : "—"}
              </p>
            </div>
            <div className="rounded-lg bg-white/5 p-3">
              <p className="text-xs font-bold uppercase tracking-wide text-gray-400">Área reservada</p>
              <p className="mt-0.5 break-words text-lg font-bold text-white">{evento.area_reservada || "Ninguna"}</p>
            </div>
          </div>
        )}

        <dl className="space-y-4">
          {evento.organizadores && <Dato etiqueta="Organiza">{evento.organizadores}</Dato>}
          {evento.contacto && (
            <Dato etiqueta="Contacto">
              {evento.contacto}
              {contacto && (
                <a
                  href={contacto.href}
                  {...(contacto.externo ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  className="ml-3 inline-flex h-9 items-center rounded-full bg-vino px-3 text-sm font-bold text-white"
                >
                  {contacto.etiqueta}
                </a>
              )}
            </Dato>
          )}
          {evento.descripcion && <Dato etiqueta="Descriptivo">{evento.descripcion}</Dato>}
          {evento.requerimientos && <Dato etiqueta="Requerimientos">{evento.requerimientos}</Dato>}
        </dl>

        {!evento.organizadores && !evento.contacto && !evento.descripcion && !evento.requerimientos && (
          <p className="text-sm text-gray-400">
            Faltan los detalles (organiza, contacto, requerimientos). Toca <span className="font-bold text-gray-200">Editar</span> para
            completarlos.
          </p>
        )}

        {evento.taller && <RegistroTaller taller={evento.taller} esGerencia={esGerencia} avisar={avisar} />}

        {yaEmpezo && <Derrama evento={evento} onActualizado={onActualizado} avisar={avisar} />}

        {autoria && <p className="text-xs text-gray-500">{autoria}</p>}
      </div>
    </Hoja>
  );
}
