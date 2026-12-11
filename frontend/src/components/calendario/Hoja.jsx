import { useEffect, useId, useRef, useState } from "react";

/**
 * Hoja inferior (bottom sheet) para ver o capturar sin salir del calendario.
 * - Se cierra con Esc, con el botón ✕ o tocando fuera.
 * - Bloquea el scroll del fondo y devuelve el foco al elemento que la abrió.
 * - `onCerrar` puede negarse a cerrar (p. ej. si hay cambios sin guardar).
 */
export default function Hoja({ titulo, onCerrar, children, pie }) {
  const idTitulo = useId();
  const panelRef = useRef(null);
  const cerrarRef = useRef(onCerrar);
  cerrarRef.current = onCerrar;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const anterior = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const raf = requestAnimationFrame(() => setVisible(true));
    panelRef.current?.focus({ preventScroll: true });

    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        cerrarRef.current();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      if (anterior instanceof HTMLElement) anterior.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4">
      <div
        className={`absolute inset-0 bg-black/70 motion-safe:transition-opacity motion-safe:duration-200 ${
          visible ? "opacity-100" : "opacity-0"
        }`}
        onClick={() => onCerrar()}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        tabIndex={-1}
        className={`relative flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-2xl border border-b-0 border-vino bg-[#141414] shadow-2xl outline-none sm:rounded-2xl sm:border-b motion-safe:transition-transform motion-safe:duration-200 ${
          visible ? "translate-y-0" : "translate-y-6"
        }`}
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <h2 id={idTitulo} className="min-w-0 truncate text-lg font-bold text-white">
            {titulo}
          </h2>
          <button
            type="button"
            onClick={() => onCerrar()}
            aria-label="Cerrar"
            className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-300 hover:bg-white/10 hover:text-white"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">{children}</div>
        {pie && (
          <footer className="shrink-0 border-t border-white/10 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {pie}
          </footer>
        )}
      </div>
    </div>
  );
}
