# Corte Ideal — Diseña tu propio estilo

Aplicación web para personalizar diseños de corte y compartirlos con barberías. Los flujos locales heredados y las operaciones remotas se mantienen separados.

## 👥 Integrantes
* **Estudiante 1:** Quijije Quijije Deivis Michael
* **Estudiante 2:** Marrasquin Anthony

## 🛠️ Requisitos Previos
* Node.js LTS instalado (v22+ recomendado).
* Git configurado.
* VS Code recomendado.

## 🚀 Instrucciones para levantar el proyecto
1. Clona este repositorio:
   ```bash
   git clone https://github.com/uleam-web-2026-2/webIB-Quijije-Marrasquin.git
   cd webIB-Quijije-Marrasquin
   ```
2. Instala dependencias:
   ```bash
   npm install
   ```
3. Ejecuta la aplicación en desarrollo:
   ```bash
   npm run dev -- --host 0.0.0.0
   ```
4. Compila para producción:
   ```bash
   npm run build
   ```

## 📄 Documentación del Hito 3
- Contrato, vistas, matriz de roles y requisitos: [`docs/hito3_hoja.md`](docs/hito3_hoja.md).
- Migración incremental propuesta: [`docs/hito3/migraciones/001_roles_diseno_envios.sql`](docs/hito3/migraciones/001_roles_diseno_envios.sql). No aplicar hasta revisar el preflight y el esquema remoto.
- Las funciones remotas dependen de la migración; no se ha ejecutado SQL contra Supabase.

## ☁️ Integración con Supabase
* **Project URL** y **publishable key:** se configuran localmente mediante `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` en `.env.local`; no publicar sus valores.
* **Módulo de pago simulado:** configurar `VITE_MODULO_PAGO_URL` con la URL HTTPS del recurso independiente `modulo-pago.js` en el entorno de build. Para desarrollo/preview local puede usarse `http://127.0.0.1:4174/modulo-pago.js`. El módulo no procesa pagos reales.

## 🔎 Estado de validación
Validar el proyecto con `npm run check` y `npm run build`. El flujo de pago simulado independiente, la cola offline IndexedDB y el asistente Gemini siguen pendientes.
