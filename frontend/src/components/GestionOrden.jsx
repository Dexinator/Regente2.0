import { useEffect, useRef, useState } from "react";
import { API_URL } from "../utils/api.js";

const nuevoIdempotencyKey = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `pago-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

export default function GestionOrden({ id }) {
  const [orden, setOrden] = useState(null);
  const [pagos, setPagos] = useState([]);
  const [nuevoPago, setNuevoPago] = useState("");
  const [nuevaPropina, setNuevaPropina] = useState("");
  const [metodoPago, setMetodoPago] = useState("efectivo");
  const [tipoPropina, setTipoPropina] = useState("fija"); // "fija" o "porcentaje"
  const [porcentajePropina, setPorcentajePropina] = useState(null);
  // Evita registrar el mismo pago dos veces por doble toque
  const [registrandoPago, setRegistrandoPago] = useState(false);
  const registrandoPagoRef = useRef(false);

  // Estado para manejo de cancelaciones
  const [mostrarCancelacion, setMostrarCancelacion] = useState(false);
  const [productoACancelar, setProductoACancelar] = useState(null);
  const [cantidadACancelar, setCantidadACancelar] = useState(1);
  const [razonCancelacion, setRazonCancelacion] = useState("");
  
  // Estado para códigos promocionales
  const [codigoPromocional, setCodigoPromocional] = useState("");
  const [aplicandoCodigo, setAplicandoCodigo] = useState(false);

  // Estado para impresión de cuenta
  const [imprimiendo, setImprimiendo] = useState(false);
  const [msgImpresion, setMsgImpresion] = useState(null);

  const imprimirCuenta = async () => {
    if (imprimiendo) return;
    setImprimiendo(true);
    setMsgImpresion(null);
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const res = await fetch(`${API_URL}/impresion/cuenta/${id}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ tipo: "cuenta" })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al imprimir");
      if (data.impresora_en_linea) {
        setMsgImpresion({ tipo: "ok", texto: "🖨️ Cuenta enviada a la impresora" });
      } else {
        setMsgImpresion({ tipo: "aviso", texto: "⏳ Cuenta en cola: impresora sin conexión. Saldrá al reconectarse." });
      }
      setTimeout(() => setMsgImpresion(null), 6000);
    } catch (error) {
      console.error("Error al imprimir cuenta:", error);
      setMsgImpresion({ tipo: "error", texto: `No se pudo imprimir: ${error.message}` });
    } finally {
      setImprimiendo(false);
    }
  };

  // Edición en vivo del nombre de la orden
  const [editandoNombre, setEditandoNombre] = useState(false);
  const [nombreBorrador, setNombreBorrador] = useState("");
  const [guardandoNombre, setGuardandoNombre] = useState(false);

  // Nota libre de la orden (crédito pendiente, aclaraciones)
  const [editandoNota, setEditandoNota] = useState(false);
  const [notaBorrador, setNotaBorrador] = useState("");
  const [guardandoNota, setGuardandoNota] = useState(false);

  // Programación de la orden (hora de inicio en cocina)
  const [editandoProgramacion, setEditandoProgramacion] = useState(false);
  const [programacionBorrador, setProgramacionBorrador] = useState("");
  const [guardandoProgramacion, setGuardandoProgramacion] = useState(false);

  const guardarNota = async () => {
    const nota = notaBorrador.trim();
    setGuardandoNota(true);
    try {
      const res = await fetch(`${API_URL}/orders/${id}/nota`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nota: nota || null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.error || "No se pudo guardar la nota");
        return;
      }
      setOrden((prev) => (prev ? { ...prev, nota: data.nota } : prev));
      setEditandoNota(false);
    } catch (err) {
      alert("Error de red al guardar la nota");
    } finally {
      setGuardandoNota(false);
    }
  };

  const toggleOcultaOrden = async () => {
    if (!orden) return;
    const nuevo = !orden.oculta;
    setOrden((prev) => (prev ? { ...prev, oculta: nuevo } : prev));
    try {
      const res = await fetch(`${API_URL}/orders/${id}/oculta`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oculta: nuevo }),
      });
      if (!res.ok) throw new Error("No se pudo actualizar");
    } catch (err) {
      setOrden((prev) => (prev ? { ...prev, oculta: !nuevo } : prev));
      alert("No se pudo cambiar el estado de ocultar.");
    }
  };

  const guardarProgramacion = async () => {
    setGuardandoProgramacion(true);
    try {
      // programacionBorrador viene del input type="datetime-local" (YYYY-MM-DDTHH:mm)
      const valor = programacionBorrador ? programacionBorrador : null;
      const res = await fetch(`${API_URL}/orders/${id}/programacion`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ programada_para: valor }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.error || "No se pudo programar la orden");
        return;
      }
      setOrden((prev) => (prev ? { ...prev, programada_para: data.programada_para } : prev));
      setEditandoProgramacion(false);
    } catch (err) {
      alert("Error de red al programar la orden");
    } finally {
      setGuardandoProgramacion(false);
    }
  };

  const reabrirOrdenCerrada = async () => {
    if (!confirm("¿Reabrir esta orden? Volverá al listado de abiertas para que puedas corregirla o reimprimir.")) return;
    try {
      const res = await fetch(`${API_URL}/orders/${id}/reabrir`, { method: "PUT" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.error || "No se pudo reabrir la orden");
        return;
      }
      await cargarDatos();
    } catch (err) {
      alert("Error de red al reabrir la orden");
    }
  };

  const cambiarMetodoPago = async (pago, nuevoMetodo) => {
    if (nuevoMetodo === pago.metodo) return;
    const prev = pago.metodo;
    // optimista: actualizar UI primero
    setPagos((lista) =>
      Array.isArray(lista)
        ? lista.map((p) => (p.id === pago.id ? { ...p, metodo: nuevoMetodo } : p))
        : lista
    );
    try {
      const res = await fetch(`${API_URL}/pagos/${pago.id}/metodo`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ metodo: nuevoMetodo }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.error || "No se pudo cambiar el método de pago");
        // revertir
        setPagos((lista) =>
          Array.isArray(lista)
            ? lista.map((p) => (p.id === pago.id ? { ...p, metodo: prev } : p))
            : lista
        );
      }
    } catch (err) {
      alert("Error de red al cambiar el método de pago");
      setPagos((lista) =>
        Array.isArray(lista)
          ? lista.map((p) => (p.id === pago.id ? { ...p, metodo: prev } : p))
          : lista
      );
    }
  };

  const guardarNombre = async () => {
    const nombre = nombreBorrador.trim();
    if (!nombre) {
      alert("El nombre no puede estar vacío");
      return;
    }
    setGuardandoNombre(true);
    try {
      const res = await fetch(`${API_URL}/orders/${id}/nombre`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre_cliente: nombre }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.error || "No se pudo cambiar el nombre");
        return;
      }
      setOrden(prev => prev ? { ...prev, cliente: data.nombre_cliente } : prev);
      setEditandoNombre(false);
    } catch (err) {
      alert("Error de red al cambiar el nombre");
    } finally {
      setGuardandoNombre(false);
    }
  };


  const cargarDatos = async () => {
    try {
      const resOrden = await fetch(`${API_URL}/orders/${id}/resumen`);
      const resPagos = await fetch(`${API_URL}/pagos/orden/${id}`);
      const datosOrden = await resOrden.json();
      console.log("ORDEN:", datosOrden);
      console.log("PRODUCTOS DETALLADO:");
      datosOrden.productos?.forEach((p, idx) => {
        console.log(`Producto ${idx}:`, {
          nombre: p.nombre,
          es_sentencia_principal: p.es_sentencia_principal,
          cantidad_neta: p.cantidad_neta,
          precio_unitario: p.precio_unitario,
          id_detalle_original: p.id_detalle_original,
          sentencia_detalle_orden_padre_id: p.sentencia_detalle_orden_padre_id,
          preparado: p.preparado,
          es_cancelacion_item: p.es_cancelacion_item
        });
      });
      const datosPagos = await resPagos.json();
      console.log("PAGOS:", datosPagos);
      // Asegurarse que datosPagos sea un array
      const pagosList = Array.isArray(datosPagos) ? datosPagos : 
                        (datosPagos.pagos && Array.isArray(datosPagos.pagos)) ? datosPagos.pagos : [];
      console.log("PAGOS PROCESADOS:", pagosList);
      setOrden(datosOrden);
      setPagos(pagosList);
    } catch (err) {
      console.error("Error al cargar datos:", err);
      alert("Error cargando la orden");
    }
  };
  
  useEffect(() => {
    cargarDatos();
  }, [id]);
  
  const registrarPago = async () => {
    if (registrandoPagoRef.current) return;
    if (!nuevoPago || isNaN(nuevoPago)) {
      alert("Ingresa un monto válido");
      return;
    }

    const token = localStorage.getItem("token");
    if (!token) {
      alert("Sesión no válida. Por favor, inicia sesión nuevamente.");
      window.location.href = "/login";
      return;
    }

    registrandoPagoRef.current = true;
    setRegistrandoPago(true);
    try {
      const payload = JSON.parse(atob(token.split(".")[1]));
      const empleadoId = payload.id;

      const montoFinal = parseFloat(nuevoPago);
      const propinaFinal = parseFloat(nuevaPropina || 0);

      // Idempotency key único por clic. Si la red falla y reintentamos,
      // el backend deduplica y no se cobra dos veces (orden 6094, 3 dic 2026).
      const idempotencyKey = nuevoIdempotencyKey();
      const body = JSON.stringify({
        orden_id: parseInt(id),
        monto: montoFinal,
        propina: propinaFinal,
        porcentaje_propina: tipoPropina === "porcentaje" ? porcentajePropina : null,
        empleado_id: empleadoId,
        metodo: metodoPago,
        idempotency_key: idempotencyKey,
      });

      const intentarPagar = async () => {
        const response = await fetch(`${API_URL}/pagos`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
        });
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          const err = new Error(data.error || `HTTP ${response.status}`);
          err.status = response.status;
          err.data = data;
          throw err;
        }
        return response.json();
      };

      let res;
      try {
        res = await intentarPagar();
      } catch (primerError) {
        // Reintento único con el MISMO idempotency_key. Cubre el caso
        // típico de conexión intermitente sin arriesgar doble cobro.
        if (primerError.status && primerError.status < 500) {
          throw primerError;
        }
        console.warn("Reintentando pago tras fallo:", primerError);
        await new Promise((r) => setTimeout(r, 1500));
        res = await intentarPagar();
      }

      if (res && res.deduplicado) {
        console.info("Pago deduplicado por idempotency_key:", idempotencyKey);
      }

      setNuevoPago("");
      setNuevaPropina("");
      setPorcentajePropina(null);
      await cargarDatos();
    } catch (error) {
      console.error("Error al procesar el pago:", error);
      alert(error.message || "Error al procesar el pago.");
    } finally {
      registrandoPagoRef.current = false;
      setRegistrandoPago(false);
    }
  };
  
  const cerrarOrden = async () => {
    const confirmar = confirm("¿Deseas cerrar esta orden?");
    if (!confirmar) return;
    
    const res = await fetch(`${API_URL}/orders/${id}/close`, {
      method: "PUT",
    });
    
    if (res.ok) {
      alert("Orden cerrada");
      window.location.href = "/ordenes";
    } else {
      const data = await res.json();
      alert(data.error || "No se pudo cerrar la orden");
    }
  };
  
  const calcularPropinaPorcentaje = (porcentaje) => {
    if (!nuevoPago || isNaN(nuevoPago) || parseFloat(nuevoPago) <= 0) {
      alert("Primero ingresa un monto de pago válido");
      return;
    }
    
    const montoPago = parseFloat(nuevoPago);
    const propina = (montoPago * porcentaje / 100).toFixed(2);
    setNuevaPropina(propina);
    setPorcentajePropina(porcentaje);
    setTipoPropina("porcentaje");
  };
  
  const establecerPropinaFija = (monto) => {
    setNuevaPropina(monto.toString());
    setPorcentajePropina(null);
    setTipoPropina("fija");
  };

  // Productos de estas categorías se auto-marcan preparado=true al crearse
  // (van directo a barra, no pasan por cocina). Permitimos cancelarlos
  // mientras la orden esté abierta.
  const CATEGORIAS_BARRA = ['Cerveza', 'Cerveza Artesanal', 'Mezcal', 'Otras Bebidas', 'Botana'];
  const esProductoBarra = (producto) =>
    CATEGORIAS_BARRA.includes(producto.categoria_producto || producto.categoria);

  // Función para iniciar el proceso de cancelación de un producto
  const iniciarCancelacion = (producto) => {
    // Permitir cancelar productos que no estén completamente preparados
    const cantidadPreparada = producto.cantidad_preparada || 0;
    const cantidadTotal = producto.cantidad_neta || producto.cantidad || 0;

    // Si el producto está completamente preparado, no se puede cancelar —
    // SALVO que sea de barra (auto-marcado), que siempre es cancelable.
    if (producto.preparado && cantidadPreparada >= cantidadTotal && !esProductoBarra(producto)) {
      alert("No se puede cancelar un producto que ya está completamente preparado.");
      return;
    }
    
    // Buscar todas las cancelaciones para este producto específico (mismo sabor, tamaño, ingrediente)
    let cantidadCancelada = 0;
    
    if (Array.isArray(orden.productos)) {
      // Filtrar cancelaciones para el mismo producto con las mismas características
      orden.productos.forEach(p => {
        if (p.es_cancelacion && 
            p.producto_id === producto.producto_id && 
            p.sabor_id === producto.sabor_id && 
            p.tamano_id === producto.tamano_id && 
            p.ingrediente_id === producto.ingrediente_id) {
          // Las cantidades canceladas son negativas, convertirlas a positivas para el cálculo
          cantidadCancelada += Math.abs(p.cantidad);
        }
      });
    }
    
    // Calcular cantidad real disponible para cancelar.
    // Para barra, los productos se auto-marcan preparado=true al crearse pero
    // no pasaron por cocina; conceptualmente están "por entregar", así que
    // ignoramos cantidad_preparada en ese cálculo.
    const descuentoPreparada = esProductoBarra(producto) ? 0 : cantidadPreparada;
    const cantidadDisponible = Math.max(0, cantidadTotal - cantidadCancelada - descuentoPreparada);
    
    // Guardar la cantidad disponible en el producto
    const productoConDisponible = {
      ...producto,
      cantidad_disponible: cantidadDisponible,
      cantidad_preparada: cantidadPreparada
    };
    
    setProductoACancelar(productoConDisponible);
    setCantidadACancelar(cantidadDisponible > 0 ? 1 : 0);
    setMostrarCancelacion(true);
  };

  // Función para iniciar el proceso de cancelación de una sentencia completa
  const iniciarCancelacionSentencia = async (sentenciaPrincipal) => {
    // Obtener componentes de la sentencia
    const componentes = orden.productos.filter(
      p => p.sentencia_detalle_orden_padre_id === sentenciaPrincipal.id_detalle_original
    );

    // Verificar si hay componentes preparados (para mostrar advertencia)
    const componentesPreparados = componentes.filter(c => c.preparado);
    const hayComponentesPreparados = componentesPreparados.length > 0;

    // Solicitar confirmación con advertencia si hay productos preparados
    let mensajeConfirmacion = `¿Estás seguro de cancelar la sentencia completa "${sentenciaPrincipal.nombre_promocion || sentenciaPrincipal.nombre}"?\n\n` +
      `Esto cancelará ${componentes.length + 1} productos (la sentencia y todos sus componentes).`;

    if (hayComponentesPreparados) {
      mensajeConfirmacion += `\n\n⚠️ ADVERTENCIA: ${componentesPreparados.length} producto(s) ya están preparados y serán despreparados automáticamente antes de cancelar.`;
    }

    const confirmar = confirm(mensajeConfirmacion);

    if (!confirmar) return;
    
    try {
      // Obtener el ID del empleado desde el token JWT
      const token = localStorage.getItem("token");
      if (!token) {
        alert("Sesión no válida. Inicia sesión nuevamente.");
        window.location.href = "/login";
        return;
      }

      // Decodificar el token para obtener el ID del empleado
      const payload = JSON.parse(atob(token.split(".")[1]));
      const empleadoId = payload.id;

      // Preparar los datos para cancelar la sentencia completa
      const datosCancelacion = {
        es_cancelacion_sentencia_completa: true,
        sentencia_detalle_orden_padre_id: sentenciaPrincipal.id_detalle_original,
        empleado_id: empleadoId,
        razon_cancelacion: "Cancelación de sentencia completa"
      };

      console.log("Enviando cancelación de sentencia:", datosCancelacion);

      const response = await fetch(`${API_URL}/orders/${id}/cancelar-sentencia`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify(datosCancelacion)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || "Error al cancelar la sentencia");
      }

      const resultado = await response.json();

      let mensaje = `Sentencia cancelada exitosamente: ${resultado.productos_cancelados} productos cancelados`;
      if (resultado.componentes_despreparados > 0) {
        mensaje += `\n\n✅ Se desprepararon automáticamente ${resultado.componentes_despreparados} componente(s) preparado(s)`;
      }

      alert(mensaje);

      // Recargar datos
      await cargarDatos();
      
    } catch (error) {
      console.error("Error:", error);
      alert(error.message);
    }
  };

  // Función para cancelar un producto
  const confirmarCancelacion = async () => {
    try {
      // Obtener el ID del empleado desde el token JWT
      const token = localStorage.getItem("token");
      if (!token) {
        alert("Sesión no válida. Inicia sesión nuevamente.");
        window.location.href = "/login";
        return;
      }

      // Decodificar el token para obtener el ID del empleado
      const payload = JSON.parse(atob(token.split(".")[1]));
      const empleadoId = payload.id;

      // Convertir la cantidad a negativa para indicar que es una cancelación
      const cantidadNegativa = Math.abs(cantidadACancelar) * -1;

      // Preparar los datos del producto, incluyendo todas sus variantes
      const datosProducto = {
        producto_id: productoACancelar.producto_id,
        cantidad: cantidadNegativa,
        empleado_id: empleadoId,
        razon_cancelacion: razonCancelacion,
        // Incluimos las variantes solo si existen
        sabor_id: productoACancelar.sabor_id || null,
        tamano_id: productoACancelar.tamano_id || null,
        ingrediente_id: productoACancelar.ingrediente_id || null
      };

      console.log("Enviando cancelación:", datosProducto);

      const response = await fetch(`${API_URL}/orders/${id}/cancelar`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify(datosProducto)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || "Error al cancelar el producto");
      }

      const resultado = await response.json();
      alert(`Cancelación exitosa: ${resultado.cantidad} ${resultado.producto}`);
      
      // Cerrar modal y recargar datos
      setMostrarCancelacion(false);
      setProductoACancelar(null);
      setCantidadACancelar(1);
      setRazonCancelacion("");
      await cargarDatos();
      
    } catch (error) {
      console.error("Error:", error);
      alert(error.message);
    }
  };
  
  // Función para aplicar un código promocional
  const aplicarCodigoPromocional = async () => {
    if (!codigoPromocional.trim()) {
      alert("Ingresa un código promocional válido");
      return;
    }
    
    try {
      setAplicandoCodigo(true);
      
      const response = await fetch(`${API_URL}/promociones/orden/${id}/aplicar`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ codigo: codigoPromocional }),
      });
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "No se pudo aplicar el código");
      }
      
      const result = await response.json();
      alert(`Código aplicado correctamente. Descuento: ${result.porcentaje_descuento}%`);
      setCodigoPromocional("");
      await cargarDatos(); // Recargar los datos para mostrar el descuento
    } catch (error) {
      alert(error.message);
    } finally {
      setAplicandoCodigo(false);
    }
  };
  
  // Función para remover un código promocional
  const removerCodigoPromocional = async () => {
    const confirmar = confirm("¿Estás seguro de que deseas eliminar el código promocional?");
    if (!confirmar) return;
    
    try {
      setAplicandoCodigo(true);
      
      const response = await fetch(`${API_URL}/promociones/orden/${id}/remover`, {
        method: "DELETE",
      });
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "No se pudo remover el código");
      }
      
      alert("Código promocional removido correctamente");
      await cargarDatos(); // Recargar los datos para mostrar que se eliminó el descuento
    } catch (error) {
      alert(error.message);
    } finally {
      setAplicandoCodigo(false);
    }
  };
  
  // Dentro del return del componente GestionOrden, donde se listan los productos:

  // Lógica para preparar los datos para la visualización jerárquica
  const renderizarProductos = () => {
    if (!orden || !Array.isArray(orden.productos) || orden.productos.length === 0) {
        return <p className="text-sm text-gray-400">No hay productos registrados.</p>;
    }

    // Filtrar sentencias principales, incluyendo las canceladas para mostrarlas con indicador visual
    // Excluimos solo registros con precio negativo (que son registros de cancelación duplicados)
    const sentenciasPrincipales = orden.productos.filter(
        p => p.es_sentencia_principal && p.precio_unitario > 0
    );
    // console.log("Sentencias Principales detectadas:", sentenciasPrincipales);

    const componentesPorSentencia = orden.productos.reduce((acc, p) => {
        if (p.sentencia_detalle_orden_padre_id) {
            if (!acc[p.sentencia_detalle_orden_padre_id]) {
                acc[p.sentencia_detalle_orden_padre_id] = [];
            }
            acc[p.sentencia_detalle_orden_padre_id].push(p);
        }
        return acc;
    }, {});
    // console.log("Componentes por Sentencia:", componentesPorSentencia);
    
    // Función para verificar si toda una sentencia está cancelada
    const sentenciaEstaCancelada = (sentenciaPrincipalId) => {
        const sp = orden.productos.find(p => p.id_detalle_original === sentenciaPrincipalId && p.es_sentencia_principal);
        const componentes = componentesPorSentencia[sentenciaPrincipalId] || [];
        
        // Una sentencia está cancelada si tanto la principal como todos los componentes tienen cantidad_neta <= 0
        const principalCancelada = sp && sp.cantidad_neta <= 0;
        const todosComponentesCancelados = componentes.every(c => c.cantidad_neta <= 0);
        
        return principalCancelada && todosComponentesCancelados;
    };

    // Filtrar productos normales excluyendo sentencias y componentes de sentencia
    // Incluimos productos cancelados (cantidad_neta <= 0) para mostrarlos con indicador visual
    // Solo excluimos registros con precio negativo (que son registros de cancelación duplicados)
    const productosNormales = orden.productos.filter(
        p => !p.es_sentencia_principal && !p.sentencia_detalle_orden_padre_id && p.precio_unitario > 0
    );
    // console.log("Productos Normales:", productosNormales);

    // Paleta de colores para diferenciar sentencias
    const coloresSentencias = [
        'border-blue-400',
        'border-green-400',
        'border-purple-400',
        'border-orange-400',
        'border-pink-400',
        'border-teal-400'
    ];

    // Mapear cada sentencia principal a un color e índice
    const sentenciasConIndice = {};
    const contadorPorTipo = {};
    
    sentenciasPrincipales.forEach((sp, index) => {
        const tipo = sp.nombre_promocion || sp.nombre;
        if (!contadorPorTipo[tipo]) {
            contadorPorTipo[tipo] = 0;
        }
        contadorPorTipo[tipo]++;
        sentenciasConIndice[sp.id_detalle_original] = {
            color: coloresSentencias[index % coloresSentencias.length],
            numeroInstancia: contadorPorTipo[tipo],
            tipoSentencia: tipo
        };
    });

    const renderProductoItem = (p, esComponente = false, infoSentencia = null, sentenciaCompletaCancelada = false) => {
        // Determinar si el item está efectivamente cancelado para la UI
        // Un item original (precio_unitario > 0) se considera cancelado si su cantidad_neta <= 0
        const estaCanceladoUI = (p.cantidad_neta <= 0 && p.precio_unitario > 0) || sentenciaCompletaCancelada || p.es_cancelacion_item;

        return (
            <li 
                key={p.id_detalle_original || p.producto_id} 
                className={`p-2 rounded ${
                    estaCanceladoUI ? 'bg-red-950/30 opacity-60' 
                    : p.preparado ? 'bg-green-950/30' 
                    : 'bg-negro/30'
                } ${esComponente && infoSentencia ? `ml-4 mt-1 border-l-4 ${infoSentencia.color} pl-2` : esComponente ? 'ml-4 mt-1 border-l-2 border-amarillo/30 pl-2' : 'mt-2'}`}
            >
                <div className="flex justify-between items-start">
                    <div>
                        <p className={`font-bold ${estaCanceladoUI ? 'line-through text-gray-400' : ''}`}>
                            {p.nombre} x{estaCanceladoUI ? '0' : p.cantidad_neta} — ${parseFloat(p.precio_unitario).toFixed(2)}
                            {p.es_para_llevar && (
                                <span className="ml-2 text-xs bg-amarillo text-negro px-2 py-0.5 rounded font-bold">
                                    🛍️ Para llevar
                                </span>
                            )}
                            {p.es_sentencia_principal && <span className="text-xs text-amarillo font-normal ml-2">(Sentencia)</span>}
                            {esComponente && infoSentencia && (
                                <span className={`text-xs font-normal ml-2 px-2 py-0.5 rounded ${
                                    infoSentencia.color.replace('border-', 'bg-').replace('400', '400/20')
                                } ${infoSentencia.color.replace('border-', 'text-')}`}>
                                    {infoSentencia.tipoSentencia} #{infoSentencia.numeroInstancia}
                                </span>
                            )}
                        </p>
                        {p.es_sentencia_principal && p.descripcion_promocion && (
                            <p className="text-xs text-gray-300 italic">{p.descripcion_promocion}</p>
                        )}

                        {/* Información de variantes (común para productos y componentes) */}
                        {p.sabor_nombre && (
                            <p className="text-xs text-amarillo/80">
                                Sabor: {p.sabor_nombre}
                                {p.sabor_categoria ? ` (${p.sabor_categoria})` : ''}
                                {p.sabor_precio > 0 && ` +$${parseFloat(p.sabor_precio).toFixed(2)}`}
                            </p>
                        )}
                        {p.tamano_nombre && (
                            <p className="text-xs text-amarillo/80">
                                Tamaño: {p.tamano_nombre}
                                {p.tamano_precio > 0 && ` +$${parseFloat(p.tamano_precio).toFixed(2)}`}
                            </p>
                        )}
                        {p.ingrediente_nombre && (
                            <p className="text-xs text-amarillo/80">
                                Ingrediente{p.ingrediente_extra_2_nombre ? "s" : ""} Extra: {p.ingrediente_nombre}
                                {p.ingrediente_extra_2_nombre && ` + ${p.ingrediente_extra_2_nombre}`}
                                {p.ingrediente_precio > 0 && ` +$${parseFloat(p.ingrediente_precio).toFixed(2)}${p.ingrediente_extra_2_nombre ? " (el más caro)" : ""}`}
                            </p>
                        )}
                        {p.notas && (
                            <p className="text-xs text-gray-400 mt-1 italic">
                                Notas: {p.notas}
                            </p>
                        )}

                        {/* Estado del item */}
                        {estaCanceladoUI && p.es_sentencia_principal && (p.es_cancelacion_item || p.cantidad_neta <= 0) && (
                            <span className="text-red-400 text-xs ml-2 font-bold bg-red-900/50 px-2 py-1 rounded">
                                🚫 SENTENCIA CANCELADA
                            </span>
                        )}
                        {estaCanceladoUI && !p.es_sentencia_principal && sentenciaCompletaCancelada && (
                            <span className="text-red-400 text-xs ml-2">Cancelado con sentencia</span>
                        )}
                        {estaCanceladoUI && !p.es_sentencia_principal && !sentenciaCompletaCancelada && (
                            <span className="text-red-400 text-xs ml-2">CANCELADO</span>
                        )}
                        {/* Mostrar información de preparación parcial */}
                        {p.cantidad_preparada > 0 && p.cantidad_preparada < p.cantidad_neta && !estaCanceladoUI && (
                            <span className="text-yellow-400 text-xs ml-2">
                                PREPARADO: {p.cantidad_preparada}/{p.cantidad_neta}
                            </span>
                        )}
                        {p.preparado && !estaCanceladoUI && <span className="text-green-400 text-xs ml-2">PREPARADO</span>}
                        {p.entregado && !estaCanceladoUI && <span className="text-blue-400 text-xs ml-2">ENTREGADO</span>}
                    </div>
                    <div>
                        {/* Botón para cancelar sentencias completas - AHORA permite cancelar incluso si está preparado */}
                        {p.es_sentencia_principal && !estaCanceladoUI && p.cantidad_neta > 0 && (
                            <button
                                onClick={() => iniciarCancelacionSentencia(p)}
                                className="bg-red-800 text-white text-xs px-2 py-1 rounded"
                            >
                                Cancelar Sentencia
                            </button>
                        )}

                        {/* Solo se pueden cancelar productos individuales que NO sean parte de una sentencia.
                            Barra (auto-preparado) es siempre cancelable mientras la orden siga abierta. */}
                        {!p.es_sentencia_principal && !p.sentencia_detalle_orden_padre_id && !estaCanceladoUI &&
                         p.cantidad_neta > 0 && (!p.preparado || (p.cantidad_preparada !== undefined && p.cantidad_preparada < p.cantidad_neta) || esProductoBarra(p)) && (
                             <button
                                onClick={() => {
                                    const productoParaCancelar = {
                                        ...p,
                                        cantidad: p.cantidad_neta
                                    };
                                    iniciarCancelacion(productoParaCancelar);
                                }}
                                className="bg-red-800 text-white text-xs px-2 py-1 rounded"
                            >
                                Cancelar
                            </button>
                        )}

                        {/* Mensaje para componentes de sentencia */}
                        {!p.es_sentencia_principal && p.sentencia_detalle_orden_padre_id && !estaCanceladoUI && (
                            <span className="text-xs text-gray-400 italic">
                                Parte de sentencia
                            </span>
                        )}

                        {/* Mensaje si no es cancelable */}
                        {estaCanceladoUI && p.cantidad_neta > 0 && (
                            <span className="text-xs text-gray-400">
                                Cancelado
                            </span>
                        )}
                    </div>
                </div>
            </li>
        );
    };

    return (
        <ul className="space-y-1 text-sm">
            {/* Renderizar Sentencias Principales y sus Componentes */}
            {sentenciasPrincipales.map(sp => {
                const infoSentencia = sentenciasConIndice[sp.id_detalle_original];
                const sentenciaCancelada = sentenciaEstaCancelada(sp.id_detalle_original);
                return (
                    <div key={`sp-div-${sp.id_detalle_original}`}>
                        {renderProductoItem(sp, false, null, sentenciaCancelada)}
                        {(componentesPorSentencia[sp.id_detalle_original] || []).map(comp => 
                            renderProductoItem(comp, true, infoSentencia, sentenciaCancelada)
                        )}
                    </div>
                );
            })}
            {/* Renderizar Productos Normales */}
            {productosNormales.map(pn => renderProductoItem(pn, false, null, false))}
        </ul>
    );
  };
  
  if (!orden) return <p className="text-center">Cargando orden...</p>;
  
  return (
    <section className="space-y-6">
    <div className="bg-vino p-3 rounded shadow">
    <div className="flex justify-between items-center mb-2">
    <div className="flex items-center gap-2">
    <span className="text-sm text-amarillo font-bold">#{id}</span>
    {editandoNombre ? (
      <>
        <input
          type="text"
          value={nombreBorrador}
          onChange={(e) => setNombreBorrador(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") guardarNombre();
            if (e.key === "Escape") setEditandoNombre(false);
          }}
          autoFocus
          maxLength={255}
          className="bg-negro text-white px-2 py-1 rounded text-lg"
        />
        <button
          onClick={guardarNombre}
          disabled={guardandoNombre}
          className="bg-amarillo text-negro px-2 py-1 rounded text-sm font-bold disabled:opacity-50"
          title="Guardar"
        >
          ✓
        </button>
        <button
          onClick={() => setEditandoNombre(false)}
          className="text-gray-300 hover:text-white text-sm"
          title="Cancelar"
        >
          ✕
        </button>
      </>
    ) : (
      <>
        <h2 className="font-subtitulo text-xl">{orden.cliente}</h2>
        <button
          onClick={() => {
            setNombreBorrador(orden.cliente || "");
            setEditandoNombre(true);
          }}
          className="text-gray-300 hover:text-amarillo text-sm"
          title="Cambiar nombre de la orden"
        >
          ✎
        </button>
      </>
    )}
    </div>
    <p className="text-sm font-bold">Estado de pago: <strong>{orden.estado_pago}</strong></p>
    </div>
    
    <div className="flex justify-between items-start">
    <div>
    {/* Mostrar total bruto y total con descuento */}
    {(orden.codigo_promocional || (orden.descuento_grado && parseFloat(orden.descuento_grado) > 0)) ? (
      <>
        <p className="text-gray-300"><span className="font-bold">Total sin descuento:</span> ${parseFloat(orden.total_bruto || 0).toFixed(2)}</p>
        <p className="text-amarillo font-bold">Total a cobrar: ${parseFloat(orden.total || 0).toFixed(2)}</p>
      </>
    ) : (
      <p className="font-bold">Total: ${parseFloat(orden.total || 0).toFixed(2)}</p>
    )}
    
    <p>Pagado: ${parseFloat(orden.total_pagado || 0).toFixed(2)}</p>
    {orden.num_personas > 1 && (
      <p>Personas: {orden.num_personas}</p>
    )}
    {orden.total_propina > 0 && (
      <p className="text-green-400">Propina: ${parseFloat(orden.total_propina).toFixed(2)}</p>
    )}
    {orden.diferencia < 0 && (
      <p className="text-red-400">Faltan: ${Math.abs(parseFloat(orden.diferencia)).toFixed(2)}</p>
    )}
    </div>
    </div>

    {/* Nota + ocultar + programar + reabrir */}
    <div className="mt-3 border-t border-vino pt-3 space-y-2">
      {/* Nota */}
      {editandoNota ? (
        <div className="flex gap-2 items-start">
          <textarea
            value={notaBorrador}
            onChange={(e) => setNotaBorrador(e.target.value)}
            placeholder="Ej: crédito pendiente $500 — cerrar el viernes"
            rows={2}
            maxLength={1000}
            className="flex-1 bg-black/40 text-white text-sm rounded px-2 py-1"
          />
          <div className="flex flex-col gap-1">
            <button
              onClick={guardarNota}
              disabled={guardandoNota}
              className="text-xs bg-green-700 px-2 py-1 rounded"
            >{guardandoNota ? "..." : "✓"}</button>
            <button
              onClick={() => setEditandoNota(false)}
              className="text-xs bg-black/40 px-2 py-1 rounded"
            >✕</button>
          </div>
        </div>
      ) : (
        <div className="flex justify-between items-center gap-2">
          {orden.nota ? (
            <p className="text-sm italic text-amarillo bg-black/30 rounded px-2 py-1 flex-1">
              📝 {orden.nota}
            </p>
          ) : (
            <span className="text-xs text-gray-400">Sin nota</span>
          )}
          <button
            onClick={() => {
              setNotaBorrador(orden.nota || "");
              setEditandoNota(true);
            }}
            className="text-xs text-amarillo hover:underline whitespace-nowrap"
          >
            {orden.nota ? "✎ Editar nota" : "+ Agregar nota"}
          </button>
        </div>
      )}

      {/* Programación (hora de inicio en cocina) */}
      {editandoProgramacion ? (
        <div className="flex gap-2 items-center">
          <input
            type="datetime-local"
            value={programacionBorrador}
            onChange={(e) => setProgramacionBorrador(e.target.value)}
            className="flex-1 bg-black/40 text-white text-sm rounded px-2 py-1"
          />
          <button
            onClick={guardarProgramacion}
            disabled={guardandoProgramacion}
            className="text-xs bg-green-700 px-2 py-1 rounded"
          >{guardandoProgramacion ? "..." : "✓"}</button>
          <button
            onClick={() => {
              setProgramacionBorrador("");
              guardarProgramacion();
            }}
            className="text-xs bg-red-800 px-2 py-1 rounded"
            title="Quitar programación"
          >🗑</button>
          <button
            onClick={() => setEditandoProgramacion(false)}
            className="text-xs bg-black/40 px-2 py-1 rounded"
          >✕</button>
        </div>
      ) : (
        <div className="flex justify-between items-center">
          {orden.programada_para ? (
            <span className="text-sm text-amarillo bg-black/30 rounded px-2 py-1">
              ⏰ Programada: {new Date(orden.programada_para).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" })}
            </span>
          ) : (
            <span className="text-xs text-gray-400">Entrega inmediata</span>
          )}
          <button
            onClick={() => {
              // Rellenar con la hora actual +30min como sugerencia
              const base = orden.programada_para
                ? new Date(orden.programada_para)
                : new Date(Date.now() + 30 * 60 * 1000);
              const pad = (n) => String(n).padStart(2, "0");
              const local = `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}T${pad(base.getHours())}:${pad(base.getMinutes())}`;
              setProgramacionBorrador(local);
              setEditandoProgramacion(true);
            }}
            className="text-xs text-amarillo hover:underline"
          >⏰ {orden.programada_para ? "Reprogramar" : "Programar"}</button>
        </div>
      )}

      {/* Toggles ocultar / reabrir */}
      <div className="flex justify-between items-center text-xs">
        <button
          onClick={toggleOcultaOrden}
          className="text-white/70 hover:text-white"
        >
          {orden.oculta ? "👁️ Mostrar en lista" : "🙈 Ocultar de lista"}
        </button>
        {orden.estado === "cerrada" && (
          <button
            onClick={reabrirOrdenCerrada}
            className="bg-yellow-700 hover:bg-yellow-600 text-white px-2 py-1 rounded font-bold"
          >
            🔓 Reabrir orden
          </button>
        )}
      </div>
    </div>

    {/* Mostrar información del descuento si existe */}
    {(orden.codigo_promocional || (orden.descuento_grado && parseFloat(orden.descuento_grado) > 0)) && (
      <div className="mt-2 p-2 bg-amarillo/20 rounded">
        <p className="text-amarillo text-sm font-bold">
          Descuentos aplicados:
        </p>
        <div className="space-y-1 mt-1">
          {orden.codigo_promocional && (
            <div className="flex justify-between items-center">
              <p className="text-white text-sm">
                <span className="text-amarillo">Código:</span> {orden.codigo_promocional} ({parseFloat(orden.porcentaje_descuento || 0).toFixed(2)}%)
              </p>
              <button 
                onClick={removerCodigoPromocional} 
                className="text-xs bg-red-800 text-white px-2 py-1 rounded"
                disabled={aplicandoCodigo}
              >
                Quitar
              </button>
            </div>
          )}
          {orden.descuento_grado && parseFloat(orden.descuento_grado) > 0 && (
            <p className="text-white text-sm">
              <span className="text-amarillo">Grado:</span> {orden.nombre_grado} ({parseFloat(orden.descuento_grado).toFixed(2)}%)
            </p>
          )}
          {orden.codigo_promocional && orden.descuento_grado && parseFloat(orden.descuento_grado) > 0 && (
            <p className="text-white text-sm font-bold">
              <span className="text-amarillo">Descuento total:</span> {(parseFloat(orden.porcentaje_descuento || 0) + parseFloat(orden.descuento_grado || 0)).toFixed(2)}%
            </p>
          )}
          <p className="text-white text-sm font-bold">
            <span className="text-amarillo">Ahorro:</span> ${(parseFloat(orden.total_bruto || 0) - parseFloat(orden.total || 0)).toFixed(2)}
          </p>
        </div>
      </div>
    )}
    </div>
    
    {/* Sección para aplicar código promocional */}
    {!orden.codigo_promocional && (
      <div className="bg-negro p-4 rounded shadow">
        <h3 className="text-amarillo font-bold mb-2">Aplicar código promocional</h3>
        <div className="flex gap-2">
          <input
            type="text"
            value={codigoPromocional}
            onChange={(e) => setCodigoPromocional(e.target.value.toUpperCase())}
            placeholder="Código promocional"
            className="flex-1 bg-negro border border-vino rounded p-2 text-white uppercase"
          />
          <button
            onClick={aplicarCodigoPromocional}
            className="bg-amarillo text-negro px-4 py-2 rounded font-bold"
            disabled={aplicandoCodigo}
          >
            Aplicar
          </button>
        </div>
      </div>
    )}
    
    <div>
    <h3 className="text-amarillo font-bold mb-2">Productos</h3>
    {orden && orden.productos ? renderizarProductos() : <p className="text-sm text-gray-400">Cargando productos...</p>}
    </div>
    
    <div>
    <h3 className="text-amarillo font-bold mb-2">Pagos</h3>
    {console.log("Renderizando pagos:", pagos)}
    <p className="text-xs text-gray-400 mb-2">
      Estado: {Array.isArray(pagos) ? `Array con ${pagos.length} items` : typeof pagos}
    </p>
    <ul className="space-y-1 text-sm">
    {Array.isArray(pagos) && pagos.length > 0 ? (
      pagos.map((pago, index) => (
        <li key={pago.id || index} className="p-2 border-b border-gray-700">
          <div className="flex justify-between">
            <div className="flex items-center gap-1">
              <span>
                {pago.metodo === 'efectivo' ? '💵' : pago.metodo === 'tarjeta' ? '💳' : '📲'}
              </span>
              <select
                value={pago.metodo}
                onChange={(e) => cambiarMetodoPago(pago, e.target.value)}
                className="bg-negro text-white text-xs rounded px-1 py-0.5 border border-gray-600"
                title="Cambiar método de pago"
              >
                <option value="efectivo">efectivo</option>
                <option value="tarjeta">tarjeta</option>
                <option value="transferencia">transferencia</option>
                <option value="otro">otro</option>
              </select>
              <span className="font-bold ml-1">${pago.monto ? Number(pago.monto).toFixed(2) : 'N/A'}</span>
              {pago.propina > 0 && (
                <span className="text-green-400 ml-1">
                  + ${Number(pago.propina).toFixed(2)} propina
                  {pago.porcentaje_propina && ` (${pago.porcentaje_propina}%)`}
                </span>
              )}
            </div>
            <div className="text-xs text-gray-400">
              {pago.fecha ? new Date(pago.fecha).toLocaleTimeString() : 'Sin fecha'}
            </div>
          </div>
        </li>
      ))
    ) : (
      <li>No hay pagos registrados.</li>
    )}
    </ul>
    </div>
    
    <div className="space-y-2">
    <div className="grid grid-cols-2 gap-2">
      <input
        type="number"
        value={nuevoPago}
        onChange={(e) => setNuevoPago(e.target.value)}
        placeholder="Monto para la cuenta"
        className="p-2 rounded bg-negro text-white border border-amarillo placeholder:text-white/60"
      />
      <input
        type="number"
        value={nuevaPropina}
        onChange={(e) => {
          setNuevaPropina(e.target.value);
          setPorcentajePropina(null);
          setTipoPropina("fija");
        }}
        placeholder="Propina (cualquier monto)"
        className="p-2 rounded bg-negro text-white border border-amarillo placeholder:text-white/60"
      />
    </div>
    
    {/* Opciones de propina */}
    <div className="mb-4">
      <h4 className="text-amarillo font-bold mb-2 text-sm">Propina rápida por porcentaje:</h4>
      
      <div className="flex mb-2">
        <div className="flex gap-1 flex-1">
          {[5, 10, 15, 20].map(porcentaje => (
            <button
              key={porcentaje}
              onClick={() => calcularPropinaPorcentaje(porcentaje)}
              className="flex-1 bg-negro text-white border border-amarillo rounded-md py-2 text-sm hover:bg-amarillo hover:text-negro transition-colors"
            >
              {porcentaje}%
            </button>
          ))}
        </div>
      </div>
    </div>
    
    <div className="flex gap-2 mb-2">
      <button
        type="button"
        onClick={() => setMetodoPago("efectivo")}
        className={`flex-1 py-3 rounded-md flex flex-col items-center justify-center transition-colors ${
          metodoPago === "efectivo" 
            ? "bg-amarillo text-negro" 
            : "bg-negro text-white border border-amarillo"
        }`}
      >
        <span className="text-xl mb-1">💵</span>
        <span className="text-sm">Efectivo</span>
      </button>
      
      <button
        type="button"
        onClick={() => setMetodoPago("tarjeta")}
        className={`flex-1 py-3 rounded-md flex flex-col items-center justify-center transition-colors ${
          metodoPago === "tarjeta" 
            ? "bg-amarillo text-negro" 
            : "bg-negro text-white border border-amarillo"
        }`}
      >
        <span className="text-xl mb-1">💳</span>
        <span className="text-sm">Tarjeta</span>
      </button>
      
      <button
        type="button"
        onClick={() => setMetodoPago("transferencia")}
        className={`flex-1 py-3 rounded-md flex flex-col items-center justify-center transition-colors ${
          metodoPago === "transferencia" 
            ? "bg-amarillo text-negro" 
            : "bg-negro text-white border border-amarillo"
        }`}
      >
        <span className="text-xl mb-1">📲</span>
        <span className="text-sm">Transfer.</span>
      </button>
    </div>
    
    <button
    onClick={registrarPago}
    disabled={registrandoPago}
    className="w-full bg-amarillo text-negro py-2 rounded font-bold disabled:opacity-50"
    >
    {registrandoPago ? "Registrando..." : "Registrar pago"}
    </button>
    </div>
    
    {msgImpresion && (
      <div className={`mb-2 p-2 rounded text-sm text-center font-bold ${
        msgImpresion.tipo === "ok" ? "bg-green-700 text-white" :
        msgImpresion.tipo === "aviso" ? "bg-amarillo text-negro" :
        "bg-red-700 text-white"
      }`}>
        {msgImpresion.texto}
      </div>
    )}

    <button
      onClick={imprimirCuenta}
      disabled={imprimiendo}
      className="w-full bg-negro border-2 border-amarillo text-amarillo py-2 rounded font-bold mb-2 disabled:opacity-50"
    >
      {imprimiendo ? "Enviando..." : "🖨️ Imprimir cuenta"}
    </button>

    <div className="flex gap-2">
    <button
    onClick={() => window.location.href = `/ordenes/${id}/agregar`}
    className="flex-1 bg-vino py-2 rounded font-bold"
    >
    ➕ Agregar productos
    </button>
    <button
    onClick={cerrarOrden}
    className="flex-1 bg-green-600 py-2 rounded font-bold"
    >
    ✅ Cerrar orden
    </button>
    </div>

    {/* Modal de cancelación */}
    {mostrarCancelacion && productoACancelar && (
      <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
        <div className="bg-vino p-6 rounded-lg w-full max-w-md">
          <h3 className="text-xl font-bold mb-4 text-amarillo">Cancelar Producto</h3>
          
          <div className="mb-4">
            <p className="mb-2"><span className="font-bold">Producto:</span> {productoACancelar.nombre}</p>
            
            {/* Mostrar información de sabor en modal */}
            {productoACancelar.sabor_nombre && (
              <p className="text-sm mb-1">
                <span className="font-bold">Sabor:</span> {productoACancelar.sabor_nombre}
                {productoACancelar.sabor_categoria ? ` (${productoACancelar.sabor_categoria})` : ''}
              </p>
            )}
            
            {/* Mostrar información de tamaño en modal */}
            {productoACancelar.tamano_nombre && (
              <p className="text-sm mb-1">
                <span className="font-bold">Tamaño:</span> {productoACancelar.tamano_nombre}
              </p>
            )}
            
            {/* Mostrar información de ingrediente extra en modal */}
            {productoACancelar.ingrediente_nombre && (
              <p className="text-sm mb-1">
                <span className="font-bold">Ingrediente Extra:</span> {productoACancelar.ingrediente_nombre}
              </p>
            )}
            
            {/* Mostrar notas si existen */}
            {productoACancelar.notas && (
              <p className="text-sm mb-2 italic">
                <span className="font-bold">Notas:</span> {productoACancelar.notas}
              </p>
            )}
            
            <p className="mb-4">
              <span className="font-bold">Disponible para cancelar:</span> {productoACancelar.cantidad_disponible} unidades
              {productoACancelar.cantidad_preparada > 0 && (
                <span className="text-xs text-yellow-300 block mt-1">
                  ({productoACancelar.cantidad_preparada} unidades ya preparadas no se pueden cancelar)
                </span>
              )}
              {productoACancelar.cantidad_disponible < (productoACancelar.cantidad_neta || productoACancelar.cantidad) - (productoACancelar.cantidad_preparada || 0) && (
                <span className="text-xs text-red-300 block mt-1">
                  (Algunas unidades ya fueron canceladas previamente)
                </span>
              )}
            </p>
            
            <label className="block mb-2 font-bold">Cantidad a cancelar:</label>
            <div className="flex items-center gap-3 bg-negro rounded p-2 w-full mb-4">
              <button 
                onClick={() => setCantidadACancelar(prev => Math.max(1, prev - 1))}
                className="bg-amarillo text-negro px-3 py-1 rounded-full font-bold"
                disabled={productoACancelar.cantidad_disponible <= 0}
              >
                -
              </button>
              <span className="flex-1 text-center text-xl font-bold">{cantidadACancelar}</span>
              <button 
                onClick={() => setCantidadACancelar(prev => Math.min(productoACancelar.cantidad_disponible, prev + 1))}
                className="bg-amarillo text-negro px-3 py-1 rounded-full font-bold"
                disabled={productoACancelar.cantidad_disponible <= 0}
              >
                +
              </button>
            </div>
            
            <label className="block mb-2 font-bold">Razón de cancelación:</label>
            <textarea
              value={razonCancelacion}
              onChange={(e) => setRazonCancelacion(e.target.value)}
              placeholder="Ej: Error en la orden, Cliente cambió de opinión..."
              className="w-full px-4 py-2 rounded bg-negro text-white placeholder:text-gray-400 border border-amarillo"
              rows={2}
            />
          </div>
          
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setMostrarCancelacion(false)}
              className="px-4 py-2 rounded bg-negro text-white"
            >
              Cancelar
            </button>
            <button
              onClick={confirmarCancelacion}
              className="px-4 py-2 rounded bg-red-600 text-white font-bold"
              disabled={cantidadACancelar < 1 || cantidadACancelar > productoACancelar.cantidad_disponible || productoACancelar.cantidad_disponible <= 0}
            >
              Confirmar
            </button>
          </div>
        </div>
      </div>
    )}
    </section>
  );
}