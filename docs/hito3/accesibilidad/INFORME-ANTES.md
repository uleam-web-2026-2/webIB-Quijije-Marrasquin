# Auditoría inicial de accesibilidad — ANTES

## Alcance y entorno

- Fecha: 2026-12-05 12:46 (UTC-05:00).
- Aplicación: Corte Ideal servida localmente con Vite, `http://localhost:5173/`.
- Ruta auditada: `/`. La aplicación renderiza sus secciones como un solo documento; no usa rutas separadas para formulario, acceso, barberías, envío, panel ni diseños.
- Condición: sesión anónima, formulario vacío, sin diseños locales, catálogo de tres barberías y secciones de envío y panel en estado vacío. No se inició sesión ni se probaron datos autenticados.
- Navegador integrado: Chromium 150, ventana de 1024 × 768.
- Motor: axe-core 4.10.3; reglas etiquetadas WCAG 2 A/AA, WCAG 2.1 A/AA y best-practice.
- Estado del código: auditoría ejecutada antes de modificar componentes o estilos. No se corrigió ningún hallazgo.

## Resultados

- Violaciones: **0** (critical 0, serious 0, moderate 0, minor 0).
- Reglas aprobadas: **41**.
- Comprobaciones incompletas: **1**.

La comprobación incompleta es `color-contrast` (impacto serious), sobre `#observaciones-diseno`. axe no pudo determinar el fondo porque informó que el elemento estaba parcialmente cubierto; no calculó una relación de contraste. Es un resultado que requiere revisión manual y **no** se registra como una violación confirmada.

## Limitaciones

Este resultado cubre la ruta inicial y las secciones presentes en el documento bajo la condición descrita. No cubre el formulario con errores, sesión autenticada, lista/detalle remoto, ni datos locales existentes. Tampoco sustituye la navegación manual por teclado ni las pruebas con lector de pantalla.

El informe completo de axe, con el entorno, las reglas, las aprobaciones, las comprobaciones incompletas y las violaciones, se conserva en [axe-resultados-antes-2026-12-05.json](./axe-resultados-antes-2026-12-05.json).
