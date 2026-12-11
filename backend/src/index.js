import express from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";
import ordersRoutes from "./routes/orders.route.js";
import productsRoutes from "./routes/products.route.js";
import clientsRoutes from "./routes/clients.route.js";
import employeesRoutes from "./routes/employees.route.js";
import reportsRoutes from "./routes/reports.route.js";
import pagosRoutes from "./routes/pagos.route.js";
import promocionesRoutes from "./routes/promociones.route.js";
import sentenciasRoutes from "./routes/sentencias.route.js";
import proveedoresRoutes from "./routes/proveedores.routes.js";
import insumosRoutes from "./routes/insumos.routes.js";
import requisicionesRoutes from "./routes/requisiciones.routes.js";
import comprasRoutes from "./routes/compras.routes.js";
import inventarioRoutes from "./routes/inventario.routes.js";
import variantesRoutes from "./routes/variantes.route.js";
import recetasRoutes from "./routes/recetas.routes.js";
import unidadesRoutes from "./routes/unidades.routes.js";
import impresionRoutes from "./routes/impresion.route.js";
import talleresRoutes from "./routes/talleres.routes.js";
import eventosRoutes from "./routes/eventos.routes.js";


dotenv.config();
const app = express();

// Configuraciones de seguridad y CORS
app.use(helmet());

// Configuración de CORS
const corsOptions = {
  origin: process.env.NODE_ENV === 'production' 
    ? [
        'https://regente2-0.vercel.app', // Dominios de producción
        process.env.TALLERES_ORIGIN || 'https://talleres-palacio.vercel.app', // Sitio público de talleres
      ]
    : process.env.NODE_ENV === 'staging'
      ? ['https://regente2-0-staging.vercel.app'] // Dominio de staging
      : ['http://localhost:4321', 'http://localhost:4322'], // Desarrollo: Regente y sitio de talleres
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Printer-Token'],
  credentials: true
};
app.use(cors(corsOptions));

app.use(express.json());

// Logger middleware
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);
  next();
});

// Rutas

app.use("/orders", ordersRoutes);
app.use("/products", productsRoutes);
app.use("/clients", clientsRoutes);
app.use("/employees", employeesRoutes);
app.use("/reports", reportsRoutes);
app.use("/pagos", pagosRoutes);
app.use("/promociones", promocionesRoutes);
app.use("/sentencias", sentenciasRoutes);
app.use("/proveedores", proveedoresRoutes);
app.use("/insumos", insumosRoutes);
app.use("/requisiciones", requisicionesRoutes);
app.use("/compras", comprasRoutes);
app.use("/inventario", inventarioRoutes);
app.use("/variantes", variantesRoutes);
app.use("/recetas", recetasRoutes);
app.use("/unidades", unidadesRoutes);
app.use("/impresion", impresionRoutes);
app.use("/talleres", talleresRoutes);
app.use("/eventos", eventosRoutes);

// Ruta base
app.get("/", (req, res) => {
  res.json({ message: "Bienvenido a la API del Penitenciario" });
});

// Red de seguridad: un error async sin capturar no debe tumbar el servidor completo
process.on("unhandledRejection", (reason) => {
  console.error("Unhandled rejection:", reason);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});
