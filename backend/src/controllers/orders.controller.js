import {
  getAllOrders,
  getOrderWithDetails,
  createOrder,
  closeOrder,
  getOpenOrdersWithPayments,
  getClosedOrdersByDate,
  getProductosPorPreparar,
  getHistorialProductosPreparados,
  marcarProductoComoPreparado,
  desprepararProducto,
  cancelarProductoOrden,
  cancelarSentenciaCompleta,
  getProductosPorEntregar,
  marcarProductoComoEntregado,
  revertirEntregaProducto,
  addProductsToOrder,
  actualizarNombreOrden,
  actualizarOcultaOrden,
  actualizarNotaOrden,
  actualizarProgramacionOrden,
  reabrirOrden,
} from "../models/orders.model.js";

export const fetchOrders = async (req, res) => {
  const orders = await getAllOrders();
  res.json(orders);
};

export const fetchOpenOrders = async (req, res) => {
  try {
    const ordenes = await getOpenOrdersWithPayments();
    res.json(ordenes);
  } catch (err) {
    res.status(500).json({ error: "Error obteniendo órdenes abiertas", detail: err.message });
  }
};

// Órdenes cerradas de un día (default hoy). ?fecha=YYYY-MM-DD para otro día.
export const fetchClosedOrders = async (req, res) => {
  try {
    const { fecha } = req.query;
    if (fecha && !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
      return res.status(400).json({ error: "Fecha inválida, usa YYYY-MM-DD" });
    }
    const ordenes = await getClosedOrdersByDate(fecha);
    res.json(ordenes);
  } catch (err) {
    res.status(500).json({ error: "Error obteniendo órdenes cerradas", detail: err.message });
  }
};


export const fetchOrderById = async (req, res) => {
  const order = await getOrderWithDetails(req.params.id);
  if (!order) return res.status(404).json({ error: "Orden no encontrada" });
  res.json(order);
};

export const addOrder = async (req, res) => {
  const { preso_id, nombre_cliente, empleado_id, productos, num_personas, codigo_promocional } = req.body;

  if (!empleado_id || !Array.isArray(productos) || productos.length === 0) {
    return res.status(400).json({ error: "Faltan datos obligatorios: productos o empleado_id" });
  }

  if (!preso_id && !nombre_cliente) {
    return res.status(400).json({ error: "Debe enviarse 'preso_id' o 'nombre_cliente'" });
  }

  // Validar que cada producto tenga la información correcta
  for (const producto of productos) {
    // Si no es una sentencia principal, debe tener producto_id. Las sentencias principales no tienen producto_id.
    if (!producto.es_sentencia_principal && !producto.producto_id) {
      return res.status(400).json({ error: `Cada producto componente o normal debe tener producto_id. Producto problemático: ${JSON.stringify(producto)}` });
    }
    if (!producto.cantidad) {
        return res.status(400).json({ error: `Cada producto debe tener cantidad. Producto problemático: ${JSON.stringify(producto)}` });
    }
    // sabor_id, precio_unitario, etc., son validados por la lógica del modelo o se asume que vienen bien del frontend.
  }

  try {
    const newOrder = await createOrder({ 
      preso_id, 
      nombre_cliente, 
      empleado_id, 
      productos, 
      num_personas, 
      codigo_promocional 
    });
    res.status(201).json(newOrder);
  } catch (err) {
    res.status(500).json({ error: "Error creando la orden", detail: err.message });
  }
};


export const closeOrderById = async (req, res) => {
  try {
    const updated = await closeOrder(req.params.id);
    if (!updated) return res.status(404).json({ error: "Orden no encontrada" });
    res.json(updated);
  } catch (err) {
    if (err.message?.startsWith("Pago insuficiente")) {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: "Error cerrando la orden", detail: err.message });
  }
};

// Oculta/muestra una orden de la lista principal (no la cierra, sigue editable).
export const updateOcultaOrden = async (req, res) => {
  const { oculta } = req.body;
  if (typeof oculta !== "boolean") {
    return res.status(400).json({ error: "Campo 'oculta' debe ser boolean" });
  }
  try {
    const r = await actualizarOcultaOrden(req.params.id, oculta);
    if (!r.ok) return res.status(404).json({ error: "Orden no encontrada" });
    res.json(r.orden);
  } catch (err) {
    res.status(500).json({ error: "Error actualizando oculta", detail: err.message });
  }
};

// Actualiza la nota libre de la orden (null o string vacío para borrar).
export const updateNotaOrden = async (req, res) => {
  const { nota } = req.body;
  if (nota !== null && typeof nota !== "string") {
    return res.status(400).json({ error: "Campo 'nota' debe ser string o null" });
  }
  const notaLimpia = nota && nota.trim() ? nota.trim().slice(0, 1000) : null;
  try {
    const r = await actualizarNotaOrden(req.params.id, notaLimpia);
    if (!r.ok) return res.status(404).json({ error: "Orden no encontrada" });
    res.json(r.orden);
  } catch (err) {
    res.status(500).json({ error: "Error actualizando nota", detail: err.message });
  }
};

// Programa/reprograma una orden para arrancar en cocina a cierta hora.
// Enviar `programada_para: null` cancela la programación (vuelve inmediata).
export const updateProgramacionOrden = async (req, res) => {
  const { programada_para } = req.body;
  if (programada_para !== null && typeof programada_para !== "string") {
    return res.status(400).json({ error: "Campo 'programada_para' debe ser ISO string o null" });
  }
  let valor = null;
  if (programada_para) {
    const t = new Date(programada_para);
    if (isNaN(t.getTime())) {
      return res.status(400).json({ error: "Fecha/hora inválida" });
    }
    valor = programada_para;
  }
  try {
    const r = await actualizarProgramacionOrden(req.params.id, valor);
    if (!r.ok) return res.status(404).json({ error: "Orden no encontrada" });
    res.json(r.orden);
  } catch (err) {
    res.status(500).json({ error: "Error actualizando programación", detail: err.message });
  }
};

// Reabre una orden cerrada para corregir o reimprimir.
export const reopenOrden = async (req, res) => {
  try {
    const r = await reabrirOrden(req.params.id);
    if (!r.ok && r.reason === "not_found") {
      return res.status(404).json({ error: "Orden no encontrada" });
    }
    if (!r.ok && r.reason === "no_cerrada") {
      return res.status(409).json({ error: "La orden no está cerrada" });
    }
    res.json(r.orden);
  } catch (err) {
    res.status(500).json({ error: "Error reabriendo orden", detail: err.message });
  }
};

// Renombra una orden (cuando el cliente es "libre", no preso).
export const updateNombreOrden = async (req, res) => {
  const { nombre_cliente } = req.body;
  const nombre = (nombre_cliente || "").trim();
  if (!nombre) {
    return res.status(400).json({ error: "El nombre no puede estar vacío" });
  }
  if (nombre.length > 255) {
    return res.status(400).json({ error: "El nombre es demasiado largo" });
  }
  try {
    const r = await actualizarNombreOrden(req.params.id, nombre);
    if (!r.ok && r.reason === "not_found") {
      return res.status(404).json({ error: "Orden no encontrada" });
    }
    if (!r.ok && r.reason === "tiene_preso") {
      return res.status(409).json({
        error: "Esta orden está vinculada a un preso; cambia el nombre desde el perfil del preso.",
      });
    }
    res.json(r.orden);
  } catch (err) {
    res.status(500).json({ error: "Error actualizando nombre", detail: err.message });
  }
};

// Agregar productos a una orden abierta
export const addProducts = async (req, res) => {
  const orden_id = req.params.id;
  const { productos, empleado_id } = req.body;

  if (!productos || !empleado_id) {
    return res.status(400).json({ error: "Faltan datos: productos o empleado_id" });
  }

  // Validar que cada producto tenga la información correcta
  for (const producto of productos) {
    // Si no es una sentencia principal, debe tener producto_id. Las sentencias principales no tienen producto_id.
    if (!producto.es_sentencia_principal && !producto.producto_id) {
      return res.status(400).json({ error: `Cada producto componente o normal debe tener producto_id. Producto problemático: ${JSON.stringify(producto)}` });
    }
    if (!producto.cantidad) {
      return res.status(400).json({ error: `Cada producto debe tener cantidad. Producto problemático: ${JSON.stringify(producto)}` });
    }
    // sabor_id, precio_unitario, etc., son validados por la lógica del modelo.
  }

  try {
    const result = await addProductsToOrder(orden_id, productos, empleado_id);
    res.status(200).json(result);
  } catch (err) {
    res.status(500).json({ error: "Error al agregar productos", detail: err.message });
  }
};

//Resumen de orden
import { getOrderResumen } from "../models/orders.model.js";

export const getOrderSummary = async (req, res) => {
  try {
    const resumen = await getOrderResumen(req.params.id);
    res.json(resumen);
  } catch (err) {
    res.status(500).json({ error: "Error generando resumen", detail: err.message });
  }
};

// Obtener productos pendientes por preparar para cocina
export const fetchProductosPorPreparar = async (req, res) => {
  try {
    const productos = await getProductosPorPreparar();
    res.json(productos);
  } catch (err) {
    res.status(500).json({ error: "Error obteniendo productos por preparar", detail: err.message });
  }
};

// Obtener historial de productos preparados por fecha
export const fetchHistorialProductosPreparados = async (req, res) => {
  try {
    const { fecha } = req.query;
    const historial = await getHistorialProductosPreparados(fecha);
    res.json(historial);
  } catch (err) {
    res.status(500).json({ error: "Error obteniendo historial de productos", detail: err.message });
  }
};

// Cache en memoria para deduplicar PUTs /detalle/:id/preparar
// Protege contra doble clic en cocina cuando la red es intermitente:
// un mismo idempotency_key dentro de 60s devuelve el resultado original.
const preparadoCache = new Map(); // key -> { result, expiraEn }
const PREPARADO_TTL_MS = 60_000;

const limpiarCachePreparado = () => {
  const ahora = Date.now();
  for (const [k, v] of preparadoCache) {
    if (v.expiraEn < ahora) preparadoCache.delete(k);
  }
};

// Marcar un producto como preparado
export const updateEstadoProducto = async (req, res) => {
  try {
    const detalle_id = req.params.id;
    const { cantidad, idempotency_key } = req.body;

    if (idempotency_key) {
      limpiarCachePreparado();
      const hit = preparadoCache.get(idempotency_key);
      if (hit) {
        return res.json({ ...hit.result, deduplicado: true });
      }
    }

    const producto = await marcarProductoComoPreparado(detalle_id, cantidad);

    if (!producto) {
      return res.status(404).json({ error: "Detalle de producto no encontrado" });
    }

    if (idempotency_key) {
      preparadoCache.set(idempotency_key, {
        result: producto,
        expiraEn: Date.now() + PREPARADO_TTL_MS,
      });
    }

    res.json(producto);
  } catch (err) {
    res.status(500).json({ error: "Error al marcar producto como preparado", detail: err.message });
  }
};

// Marcar un producto como NO preparado (despreparar)
export const revertirEstadoProducto = async (req, res) => {
  try {
    const detalle_id = req.params.id;
    const producto = await desprepararProducto(detalle_id);
    
    if (!producto) {
      return res.status(404).json({ error: "Detalle de producto no encontrado" });
    }
    
    res.json(producto);
  } catch (err) {
    res.status(500).json({ error: "Error al marcar producto como no preparado", detail: err.message });
  }
};

// Cancelar productos de una orden
export const cancelarProducto = async (req, res) => {
  try {
    const orden_id = req.params.id;
    const { 
      producto_id, 
      cantidad, 
      empleado_id, 
      razon_cancelacion, 
      sabor_id, 
      tamano_id, 
      ingrediente_id,
      es_cancelacion_sentencia_completa,
      sentencia_detalle_orden_padre_id
    } = req.body;

    // Si es cancelación de sentencia completa
    if (es_cancelacion_sentencia_completa && sentencia_detalle_orden_padre_id) {
      if (!empleado_id) {
        return res.status(400).json({ 
          error: "Datos incompletos", 
          detail: "Se requiere empleado_id" 
        });
      }

      console.log("Procesando cancelación de sentencia completa:", {
        orden_id,
        sentencia_detalle_orden_padre_id,
        empleado_id,
        razon_cancelacion
      });

      const resultado = await cancelarSentenciaCompleta(
        orden_id,
        sentencia_detalle_orden_padre_id,
        empleado_id,
        razon_cancelacion || "Cancelación de sentencia completa"
      );

      return res.status(200).json(resultado);
    }

    // Cancelación normal de producto individual
    if (!producto_id || !cantidad || !empleado_id) {
      return res.status(400).json({ 
        error: "Datos incompletos", 
        detail: "Se requiere producto_id, cantidad y empleado_id" 
      });
    }

    // Si la cantidad es positiva, convertirla a negativa para indicar cancelación
    const cantidadFinal = cantidad < 0 ? cantidad : -Math.abs(cantidad);
    
    console.log("Recibiendo cancelación de producto:", {
      orden_id,
      producto_id,
      cantidad: cantidadFinal, 
      empleado_id,
      razon_cancelacion,
      sabor_id,
      tamano_id,
      ingrediente_id
    });

    const resultado = await cancelarProductoOrden(
      orden_id, 
      producto_id, 
      cantidadFinal, 
      empleado_id, 
      razon_cancelacion,
      sabor_id || null,
      tamano_id || null,
      ingrediente_id || null
    );

    res.status(200).json(resultado);
  } catch (err) {
    res.status(500).json({ 
      error: "Error al cancelar", 
      detail: err.message 
    });
  }
};

// Obtener productos preparados pero no entregados (por entregar)
export const fetchProductosPorEntregar = async (req, res) => {
  try {
    const productos = await getProductosPorEntregar();
    res.json(productos);
  } catch (err) {
    res.status(500).json({ error: "Error obteniendo productos por entregar", detail: err.message });
  }
};

// Marcar un producto como entregado
export const marcarComoEntregado = async (req, res) => {
  try {
    const detalle_id = req.params.id;
    const producto = await marcarProductoComoEntregado(detalle_id);
    
    if (!producto) {
      return res.status(404).json({ error: "Detalle de producto no encontrado" });
    }
    
    res.json(producto);
  } catch (err) {
    res.status(500).json({ error: "Error al marcar producto como entregado", detail: err.message });
  }
};

// Marcar un producto como no entregado (revertir entrega)
export const revertirEntrega = async (req, res) => {
  try {
    const detalle_id = req.params.id;
    const producto = await revertirEntregaProducto(detalle_id);
    
    if (!producto) {
      return res.status(404).json({ error: "Detalle de producto no encontrado" });
    }
    
    res.json(producto);
  } catch (err) {
    res.status(500).json({ error: "Error al revertir entrega del producto", detail: err.message });
  }
};
