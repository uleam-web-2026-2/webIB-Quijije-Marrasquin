import { svelte } from '@sveltejs/vite-plugin-svelte'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { defineConfig, loadEnv } from 'vite'

function serviceWorkerSupabaseOrigin(apiOrigin: string) {
  let workerPath = ''

  return {
    name: 'corte-ideal-service-worker-supabase-origin',
    apply: 'build' as const,
    configResolved(config: { root: string; build: { outDir: string } }) {
      workerPath = resolve(config.root, config.build.outDir, 'sw.js')
    },
    async closeBundle() {
      const source = await readFile(workerPath, 'utf8')
      const placeholder = '__CORTE_IDEAL_SUPABASE_ORIGIN__'
      if (!source.includes(placeholder)) {
        throw new Error('No se encontró el marcador de origen de Supabase en dist/sw.js.')
      }
      await writeFile(workerPath, source.replaceAll(placeholder, apiOrigin), 'utf8')
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const supabaseUrl = env.VITE_SUPABASE_URL
  if (!supabaseUrl) {
    throw new Error('Falta VITE_SUPABASE_URL para configurar la aplicación y el Service Worker.')
  }

  let apiOrigin: string
  try {
    const parsedUrl = new URL(supabaseUrl)
    const hostLocal = ['localhost', '127.0.0.1', '[::1]'].includes(parsedUrl.hostname)
    if (
      parsedUrl.protocol !== 'https:' &&
      !(parsedUrl.protocol === 'http:' && hostLocal)
    ) {
      throw new Error('Supabase debe usar HTTPS, excepto HTTP en un host loopback local.')
    }
    if (
      parsedUrl.username ||
      parsedUrl.password ||
      parsedUrl.pathname !== '/' ||
      parsedUrl.search ||
      parsedUrl.hash
    ) {
      throw new Error('VITE_SUPABASE_URL debe contener solo el origen, sin credenciales ni ruta.')
    }
    apiOrigin = parsedUrl.origin
  } catch (error) {
    throw new Error(
      error instanceof Error
        ? `VITE_SUPABASE_URL no es válida: ${error.message}`
        : 'VITE_SUPABASE_URL no es válida.',
    )
  }

  return {
    plugins: [svelte(), serviceWorkerSupabaseOrigin(apiOrigin)],
  }
})
