import express from "express";
import { verifyToken } from "../middlewares/auth.js";
import {
  fetchEventos,
  fetchEvento,
  fetchOpciones,
  fetchDerrama,
  addEvento,
  updateEventoById,
  deleteEventoById,
} from "../controllers/eventos.controller.js";

const router = express.Router();

// Calendario interno: lo ve y lo edita todo el equipo con su usuario.
// Borrar queda limitado (gerencia o quien creó el evento) dentro del controlador.
router.use(verifyToken);

router.get("/", fetchEventos);
router.get("/opciones", fetchOpciones);
router.get("/:id", fetchEvento);
router.get("/:id/derrama", fetchDerrama);

router.post("/", addEvento);
router.patch("/:id", updateEventoById);
router.delete("/:id", deleteEventoById);

export default router;
