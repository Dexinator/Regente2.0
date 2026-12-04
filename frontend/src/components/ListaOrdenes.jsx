import { useEffect, useState } from "react";
import { API_URL } from "../utils/api.js";

export default function ListaOrdenes() {
    const [ordenes, setOrdenes] = useState([]);
    const [mostrarOcultas, setMostrarOcultas] = useState(false);

    const agregarProducto = (orden_id) => {
        window.location.href = `/ordenes/${orden_id}/agregar`;
    };

    const cerrarOrden = async (orden_id) => {
        const confirmar = confirm("¿Deseas cerrar esta orden?");
        if (!confirmar) return;

        try {
            const res = await fetch(`${API_URL}/orders/${orden_id}/close`, {
                method: "PUT",
            });

            if (res.ok) {
                alert("Orden cerrada con éxito");
                location.reload();
            } else {
                const data = await res.json();
                alert(data.error || "No se pudo cerrar la orden");
            }
        } catch (err) {
            alert("Error de conexión");
        }
    };

    const toggleOculta = async (orden) => {
        const nuevo = !orden.oculta;
        // optimista
        setOrdenes((lista) =>
            lista.map((o) => (o.orden_id === orden.orden_id ? { ...o, oculta: nuevo } : o))
        );
        try {
            const res = await fetch(`${API_URL}/orders/${orden.orden_id}/oculta`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ oculta: nuevo }),
            });
            if (!res.ok) throw new Error("No se pudo actualizar");
        } catch (err) {
            // revertir
            setOrdenes((lista) =>
                lista.map((o) => (o.orden_id === orden.orden_id ? { ...o, oculta: !nuevo } : o))
            );
            alert("No se pudo cambiar el estado de la orden.");
        }
    };

    useEffect(() => {
        fetch(`${API_URL}/orders/open`)
            .then((res) => res.json())
            .then((data) => setOrdenes(Array.isArray(data) ? data : []))
            .catch((err) => console.error("Error cargando órdenes:", err));
    }, []);

    const ordenesVisibles = mostrarOcultas
        ? ordenes
        : ordenes.filter((o) => !o.oculta);
    const cantidadOcultas = ordenes.filter((o) => o.oculta).length;

    const fmtHora = (iso) => {
        if (!iso) return "";
        const d = new Date(iso);
        return d.toLocaleString("es-MX", {
            weekday: "short",
            hour: "2-digit",
            minute: "2-digit",
        });
    };

    return (
        <section className="space-y-4">
            {cantidadOcultas > 0 && (
                <div className="flex justify-end">
                    <button
                        onClick={() => setMostrarOcultas((v) => !v)}
                        className="text-sm text-amarillo underline"
                    >
                        {mostrarOcultas
                            ? `Esconder las ocultas (${cantidadOcultas})`
                            : `Mostrar ${cantidadOcultas} oculta${cantidadOcultas === 1 ? "" : "s"}`}
                    </button>
                </div>
            )}

            {ordenesVisibles.length === 0 && (
                <p className="text-center text-gray-400">No hay órdenes abiertas</p>
            )}

            {ordenesVisibles.map((orden) => {
                const programadaFutura = orden.programada_para
                    && new Date(orden.programada_para).getTime() > Date.now();

                return (
                    <div
                        key={orden.orden_id}
                        className={`${orden.oculta ? "bg-vino/50 border border-vino" : "bg-vino"} rounded-xl p-3 shadow-md text-white space-y-2`}
                    >
                        <div className="flex justify-between items-center">
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm text-amarillo font-bold">#{orden.orden_id}</span>
                                <span className="text-lg font-subtitulo">{orden.cliente}</span>
                                {orden.oculta && (
                                    <span className="text-xs bg-black/40 px-2 py-0.5 rounded">oculta</span>
                                )}
                                {programadaFutura && (
                                    <span className="text-xs bg-amarillo text-negro px-2 py-0.5 rounded font-bold">
                                        ⏰ {fmtHora(orden.programada_para)}
                                    </span>
                                )}
                            </div>
                            <span
                                className={`text-sm font-bold px-2 py-1 rounded ${
                                    orden.estado_pago === "pendiente"
                                        ? "bg-red-600"
                                        : orden.estado_pago === "pagado"
                                            ? "bg-green-600"
                                            : "bg-yellow-600"
                                }`}
                            >
                                {orden.estado_pago}
                            </span>
                        </div>

                        {orden.nota && (
                            <p className="text-xs italic text-amarillo bg-black/30 rounded px-2 py-1">
                                📝 {orden.nota}
                            </p>
                        )}

                        <div className="text-sm">
                            <p>Total: ${orden.total.toFixed(2)}</p>
                            <p>Pagado: ${orden.total_pagado.toFixed(2)}</p>
                            {orden.total_propina > 0 && (
                                <p className="text-green-400">Propina: ${orden.total_propina.toFixed(2)}</p>
                            )}
                            {orden.diferencia < 0 && (
                                <p className="text-red-400">Faltan: ${Math.abs(orden.diferencia).toFixed(2)}</p>
                            )}
                        </div>

                        <div className="flex gap-2 text-sm font-bold">
                            <button
                                onClick={() => agregarProducto(orden.orden_id)}
                                className="flex-1 bg-amarillo text-negro py-1 rounded"
                            >
                                ➕ Producto
                            </button>
                            <button
                                onClick={() => (window.location.href = `/ordenes/${orden.orden_id}`)}
                                className="flex-1 bg-black/40 py-1 rounded"
                            >
                                ⚙️ Gestionar
                            </button>
                            <button
                                onClick={() => cerrarOrden(orden.orden_id)}
                                className="flex-1 bg-green-600 py-1 rounded"
                            >
                                ✅ Cerrar
                            </button>
                        </div>

                        <div className="flex justify-end">
                            <button
                                onClick={() => toggleOculta(orden)}
                                className="text-xs text-white/70 hover:text-white"
                            >
                                {orden.oculta ? "👁️ Mostrar en lista" : "🙈 Ocultar de lista"}
                            </button>
                        </div>
                    </div>
                );
            })}
        </section>
    );
}
