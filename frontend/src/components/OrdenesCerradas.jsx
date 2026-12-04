import { useEffect, useState } from "react";
import { API_URL } from "../utils/api.js";

const hoyLocal = () => {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export default function OrdenesCerradas() {
    const [fecha, setFecha] = useState(hoyLocal());
    const [ordenes, setOrdenes] = useState([]);
    const [cargando, setCargando] = useState(false);
    const [err, setErr] = useState("");
    const [accionEnCurso, setAccionEnCurso] = useState(null); // orden_id en proceso

    const cargar = async () => {
        setCargando(true);
        setErr("");
        try {
            const res = await fetch(`${API_URL}/orders/cerradas?fecha=${fecha}`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Error al cargar");
            setOrdenes(Array.isArray(data) ? data : []);
        } catch (e) {
            setErr(e.message);
            setOrdenes([]);
        } finally {
            setCargando(false);
        }
    };

    useEffect(() => {
        cargar();
    }, [fecha]);

    const reimprimir = async (orden) => {
        setAccionEnCurso(orden.orden_id);
        try {
            const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
            const res = await fetch(`${API_URL}/impresion/cuenta/${orden.orden_id}`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({ tipo: "cuenta" }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Error al imprimir");
            alert(
                data.impresora_en_linea
                    ? "🖨️ Ticket enviado a la impresora"
                    : "⏳ Encolado: saldrá al reconectar la impresora"
            );
        } catch (e) {
            alert(`No se pudo reimprimir: ${e.message}`);
        } finally {
            setAccionEnCurso(null);
        }
    };

    const reabrir = async (orden) => {
        if (!confirm(`¿Reabrir la orden #${orden.orden_id} (${orden.cliente})?`)) return;
        setAccionEnCurso(orden.orden_id);
        try {
            const res = await fetch(`${API_URL}/orders/${orden.orden_id}/reabrir`, {
                method: "PUT",
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Error al reabrir");
            alert("Orden reabierta. Te mando a la gestión.");
            window.location.href = `/ordenes/${orden.orden_id}`;
        } catch (e) {
            alert(`No se pudo reabrir: ${e.message}`);
        } finally {
            setAccionEnCurso(null);
        }
    };

    const totales = ordenes.reduce(
        (acc, o) => {
            acc.n += 1;
            acc.total += o.total;
            acc.pagado += o.total_pagado;
            acc.propina += o.total_propina;
            return acc;
        },
        { n: 0, total: 0, pagado: 0, propina: 0 }
    );

    return (
        <section className="space-y-4">
            <div className="flex items-center gap-2 flex-wrap">
                <label className="text-white text-sm">Fecha:</label>
                <input
                    type="date"
                    value={fecha}
                    onChange={(e) => setFecha(e.target.value)}
                    max={hoyLocal()}
                    className="bg-black/40 text-white rounded px-2 py-1 text-sm"
                />
                <button
                    onClick={cargar}
                    className="bg-amarillo text-negro font-bold px-3 py-1 rounded text-sm"
                >
                    Recargar
                </button>
                <span className="text-xs text-white/70 ml-auto">
                    {totales.n} órdenes · ${totales.total.toFixed(2)} total · ${totales.propina.toFixed(2)} propina
                </span>
            </div>

            {err && <p className="text-red-400 text-sm">{err}</p>}
            {cargando && <p className="text-gray-400 text-sm">Cargando…</p>}
            {!cargando && ordenes.length === 0 && (
                <p className="text-center text-gray-400">No hay órdenes cerradas ese día.</p>
            )}

            {ordenes.map((o) => (
                <div
                    key={o.orden_id}
                    className="bg-vino rounded-xl p-3 shadow-md text-white space-y-2"
                >
                    <div className="flex justify-between items-center">
                        <div className="flex items-center gap-2">
                            <span className="text-sm text-amarillo font-bold">#{o.orden_id}</span>
                            <span className="text-lg font-subtitulo">{o.cliente}</span>
                        </div>
                        <span className="text-xs text-white/70">
                            {new Date(o.fecha).toLocaleTimeString("es-MX", {
                                hour: "2-digit",
                                minute: "2-digit",
                            })}
                        </span>
                    </div>

                    {o.nota && (
                        <p className="text-xs italic text-amarillo bg-black/30 rounded px-2 py-1">
                            📝 {o.nota}
                        </p>
                    )}

                    <div className="text-sm">
                        <p>Total: ${o.total.toFixed(2)}</p>
                        <p>Pagado: ${o.total_pagado.toFixed(2)}</p>
                        {o.total_propina > 0 && (
                            <p className="text-green-400">Propina: ${o.total_propina.toFixed(2)}</p>
                        )}
                    </div>

                    <div className="flex gap-2 text-sm font-bold">
                        <button
                            onClick={() => (window.location.href = `/ordenes/${o.orden_id}`)}
                            className="flex-1 bg-black/40 py-1 rounded"
                        >
                            👁 Ver detalle
                        </button>
                        <button
                            onClick={() => reimprimir(o)}
                            disabled={accionEnCurso === o.orden_id}
                            className="flex-1 bg-amarillo text-negro py-1 rounded"
                        >
                            {accionEnCurso === o.orden_id ? "…" : "🖨 Reimprimir"}
                        </button>
                        <button
                            onClick={() => reabrir(o)}
                            disabled={accionEnCurso === o.orden_id}
                            className="flex-1 bg-yellow-700 py-1 rounded"
                        >
                            🔓 Reabrir
                        </button>
                    </div>
                </div>
            ))}
        </section>
    );
}
