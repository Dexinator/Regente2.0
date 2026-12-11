import { API_URL } from "./api.js";
import { getToken } from "./auth.js";

// Cliente del calendario (/eventos). El backend responde errores como { error: "..." }.

const pedir = async (path, options = {}) => {
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${getToken()}`,
        ...options.headers,
      },
    });
  } catch {
    throw new Error("Sin conexión. Revisa el internet e intenta de nuevo.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 || (res.status === 403 && data.error === "Token inválido")) {
      throw new Error("Tu sesión expiró. Vuelve a iniciar sesión.");
    }
    throw new Error(data.error || `Algo salió mal (error ${res.status})`);
  }
  return data;
};

const query = (params) => {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") qs.set(k, v);
  }
  const s = qs.toString();
  return s ? `?${s}` : "";
};

export const getEventos = ({ desde, hasta, limite } = {}) => pedir(`/eventos${query({ desde, hasta, limite })}`);

export const getOpcionesEvento = () => pedir("/eventos/opciones");

export const getDerramaSugerida = (id) => pedir(`/eventos/${id}/derrama`);

export const crearEvento = (data) => pedir("/eventos", { method: "POST", body: JSON.stringify(data) });

export const actualizarEvento = (id, data) =>
  pedir(`/eventos/${id}`, { method: "PATCH", body: JSON.stringify(data) });

export const eliminarEvento = (id) => pedir(`/eventos/${id}`, { method: "DELETE" });
