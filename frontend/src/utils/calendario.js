// Helpers del calendario de eventos.
//
// Las fechas viajan como texto "YYYY-MM-DD" y las horas como "HH:MM" (hora local CDMX,
// igual que en la base). Toda la aritmética se hace en UTC sobre esos textos para que la
// zona horaria del dispositivo nunca mueva un evento de día.

export const TIPOS = {
  evento: {
    label: "Evento",
    punto: "bg-amarillo",
    barra: "border-l-amarillo",
    chip: "bg-amarillo/15 text-amarillo border-amarillo/40",
    activo: "bg-amarillo text-negro border-amarillo",
  },
  taller: {
    label: "Taller",
    punto: "bg-emerald-400",
    barra: "border-l-emerald-400",
    chip: "bg-emerald-400/15 text-emerald-300 border-emerald-400/40",
    activo: "bg-emerald-400 text-negro border-emerald-400",
  },
  cumpleanos: {
    label: "Cumpleaños",
    punto: "bg-pink-400",
    barra: "border-l-pink-400",
    chip: "bg-pink-400/15 text-pink-300 border-pink-400/40",
    activo: "bg-pink-400 text-negro border-pink-400",
  },
};

export const ORDEN_TIPOS = ["evento", "taller", "cumpleanos"];

// Duración que se asume para detectar empalmes cuando un evento no la tiene capturada.
export const DURACION_SUPUESTA_MIN = 180;

const aUTC = (fecha) => {
  const [y, m, d] = fecha.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

const aTexto = (date) => date.toISOString().slice(0, 10);

export const sumarDias = (fecha, dias) => {
  const d = aUTC(fecha);
  d.setUTCDate(d.getUTCDate() + dias);
  return aTexto(d);
};

/** "2026-12-10" -> "2026-12" */
export const mesDe = (fecha) => fecha.slice(0, 7);

export const sumarMeses = (mes, n) => {
  const [y, m] = mes.split("-").map(Number);
  return aTexto(new Date(Date.UTC(y, m - 1 + n, 1))).slice(0, 7);
};

/**
 * Semanas (lunes a domingo) que cubren el mes, con los días de relleno de los meses vecinos.
 * @returns {string[][]} filas de 7 fechas "YYYY-MM-DD"
 */
export const semanasDelMes = (mes) => {
  const primero = `${mes}-01`;
  const diaSemana = (aUTC(primero).getUTCDay() + 6) % 7; // lunes = 0
  let cursor = sumarDias(primero, -diaSemana);
  const semanas = [];
  do {
    const semana = [];
    for (let i = 0; i < 7; i++) {
      semana.push(cursor);
      cursor = sumarDias(cursor, 1);
    }
    semanas.push(semana);
  } while (mesDe(cursor) === mes);
  return semanas;
};

const fmt = (opciones) => new Intl.DateTimeFormat("es-MX", { timeZone: "UTC", ...opciones });
const FMT_MES = fmt({ month: "long", year: "numeric" });
const FMT_LARGA = fmt({ weekday: "long", day: "numeric", month: "long" });
const FMT_CORTA = fmt({ weekday: "short", day: "numeric", month: "short" });

const capitalizar = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** "2026-12" -> "Diciembre 2026" */
export const nombreMes = (mes) => capitalizar(FMT_MES.format(aUTC(`${mes}-01`)).replace(" de ", " "));

/** "2026-12-12" -> "Sábado 12 de diciembre" */
export const fechaLarga = (fecha) => capitalizar(FMT_LARGA.format(aUTC(fecha)).replace(",", ""));

/** "2026-12-12" -> "sáb 12 dic" */
export const fechaCorta = (fecha) => FMT_CORTA.format(aUTC(fecha)).replace(/[.,]/g, "").replace(" de ", " ");

/** "Hoy" / "Mañana" / "sáb 12 dic" */
export const fechaRelativa = (fecha, hoy) => {
  if (fecha === hoy) return "Hoy";
  if (fecha === sumarDias(hoy, 1)) return "Mañana";
  return fechaCorta(fecha);
};

const aMinutos = (hora) => {
  const [h, m] = hora.split(":").map(Number);
  return h * 60 + m;
};

/** "19:30" -> "7:30 pm" */
export const formatoHora = (hora) => {
  if (!hora) return "";
  const [h, m] = hora.split(":").map(Number);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};

export const horaFin = (hora, duracionMin) => {
  if (!hora || !duracionMin) return null;
  const total = (aMinutos(hora) + duracionMin) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

/** "7:00 – 10:00 pm" o "7:00 pm" si no hay duración */
export const formatoHorario = (hora, duracionMin) => {
  const fin = horaFin(hora, duracionMin);
  if (!fin) return formatoHora(hora);
  const inicio = formatoHora(hora);
  const final = formatoHora(fin);
  // Mismo am/pm: se dice una sola vez.
  return inicio.slice(-2) === final.slice(-2) ? `${inicio.slice(0, -3)} – ${final}` : `${inicio} – ${final}`;
};

/** 90 -> "1 h 30 min" */
export const formatoDuracion = (min) => {
  if (!min) return "";
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
};

/** ¿Se enciman en horario dos eventos del mismo día? */
export const seEmpalman = (a, b) => {
  const inicioA = aMinutos(a.hora_inicio);
  const inicioB = aMinutos(b.hora_inicio);
  const finA = inicioA + (a.duracion_min || DURACION_SUPUESTA_MIN);
  const finB = inicioB + (b.duracion_min || DURACION_SUPUESTA_MIN);
  return inicioA < finB && inicioB < finA;
};

const FMT_PESOS = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 0,
});

export const pesos = (n) => FMT_PESOS.format(Number(n) || 0);

/** Convierte un contacto libre en link útil (llamar, Instagram, correo) cuando se puede. */
export const linkContacto = (contacto) => {
  if (!contacto) return null;
  const c = contacto.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) return { href: `mailto:${c}`, etiqueta: "Escribir" };
  if (/^@[\w.]{2,30}$/.test(c)) {
    return { href: `https://instagram.com/${c.slice(1)}`, etiqueta: "Abrir Instagram", externo: true };
  }
  const digitos = c.replace(/\D/g, "");
  if (/^[\d\s()+-]+$/.test(c) && digitos.length >= 8 && digitos.length <= 13) {
    return { href: `tel:${digitos}`, etiqueta: "Llamar" };
  }
  return null;
};
