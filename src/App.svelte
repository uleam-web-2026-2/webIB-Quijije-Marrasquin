<script lang="ts">
  import { onMount } from 'svelte';
  import type { Session } from '@supabase/supabase-js';
  import Formulario from './Formulario.svelte';
  import Pago from './Pago.svelte';
  import { barberiasRegistradas } from './lib/data/barberias';
  import type { Barberia } from './lib/data/barberias';
  import {
    actualizarDisenoCorte,
    crearDisenoCorte,
    obtenerEstilosBase,
    obtenerDisenosAutorizados,
    obtenerDisenoConEstiloPorId,
    actualizarEstadoDisenoCorte,
    EstadoDisenoConcurrentementeModificadoError,
    obtenerEstilosBaseAlmacenados,
    type DisenoConEstilo,
  } from './lib/consultasSupabase';
  import { cargarEnvios, guardarEnvios, type EnvioDiseño } from './lib/envios';
  import {
    cargarDiseños,
    estaCompleto,
    guardarDiseños,
    type CaracteristicasDiseño,
    type DiseñoCorte,
    type EstadoDiseño,
  } from './lib/diseños';
  import type {
    Barberia as BarberiaSupabase,
    DisenoCorte as DisenoCorteSupabase,
    EnvioDiseno,
    EstadoDiseno,
    EstadoEnvio,
    EstiloBase,
    SolicitudBarberia,
  } from './tipos';
  import {
    enviarDisenoABarberia,
    obtenerBarberiasDisponibles,
    obtenerEnviosBarberia,
    obtenerEnviosCliente,
    obtenerMiBarberia,
    obtenerPerfilCliente,
    responderEnvioBarberia,
    confirmarPagoSimulado,
    type EnvioBarberia,
    obtenerMiSolicitudBarberia,
    solicitarAltaBarberia,
  } from './lib/negocioSupabase';
  import type { PagoCompletadoDetail } from './moduloPago';
  import { supabase } from './lib/supabase';
  import { sesionCorteIdeal } from './lib/sesion.svelte';
  import {
    CODIGO_CUPON_BIENVENIDA,
    obtenerAtribucionAdquisicion,
    obtenerCuponPromocional,
    type OrigenAtribucion,
  } from './cupon';
  import {
    crearParametrosEvento,
    esIdGoogleAnalyticsValido,
    guardarConsentimientoAnalitica,
    obtenerConsentimientoAnalitica,
    type EventoEmbudo,
  } from './lib/analitica';
  import Inicio from './views/Inicio.svelte';
  import {
    actualizarEstadoDisenoOffline,
    actualizarOperacionOffline,
    encolarOperacionOffline,
    guardarDisenoRemotoEnIndexedDb,
    guardarDisenosLocalesEnIndexedDb,
    guardarDisenosRemotosEnIndexedDb,
    guardarMetadatoCatalogo,
    guardarPerfilOffline,
    obtenerDisenosLocalesDelDispositivo,
    obtenerDisenosRemotosDeIndexedDb,
    obtenerMetadatoCatalogo,
    obtenerOperacionesOffline,
    obtenerPerfilOffline,
    verificarMigracionDisenosLocales,
    type DatosDisenoOffline,
    type OperacionOffline,
  } from './lib/offlineDb';
  import { reintentarOperacionOffline, sincronizarOperacionesOffline } from './lib/sincronizacionOffline';
  import { explicarErrorAutenticacion } from './lib/authMensajes';
  import { finalizarDisenoEnSupabase } from './lib/flujoFinalizarDiseno';
  import { resolverRutaHash, type RutaNavegacion } from './lib/rutas';

  type FiltroEstadoDiseno = 'Todos' | EstadoDiseno;
  const claveFiltroDisenosSupabase = 'corte-ideal-filtro-disenos-supabase-v1';
  const idGoogleAnalytics = import.meta.env.VITE_GA_MEASUREMENT_ID?.trim() ?? '';
  const correoContactoPrivacidadConfigurado =
    import.meta.env.VITE_PRIVACY_CONTACT_EMAIL?.trim() ?? '';
  const correoContactoPrivacidad =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correoContactoPrivacidadConfigurado)
      ? correoContactoPrivacidadConfigurado
      : '';

  let diseños = $state<DiseñoCorte[]>([]);
  let estilosBaseDisponibles = $state<EstiloBase[]>([]);
  let cargandoEstilos = $state(true);
  let errorEstilos = $state('');
  let disenosSupabase = $state<DisenoCorteSupabase[]>([]);
  let disenoSupabaseSeleccionado = $state<DisenoCorteSupabase | null>(null);
  let cargandoDisenosSupabase = $state(false);
  let errorDisenosSupabase = $state('');
  let filtroDisenosSupabase = $state<FiltroEstadoDiseno>('Todos');
  let errorFiltroDisenosSupabase = $state('');
  let disenosSupabaseFiltrados = $derived(
    filtroDisenosSupabase === 'Todos'
      ? disenosSupabase
      : disenosSupabase.filter((diseno) => diseno.estado_diseno === filtroDisenosSupabase),
  );
  let detalleDiseno = $state<DisenoConEstilo | null>(null);
  let cargandoDetalle = $state(false);
  let errorDetalle = $state('');
  let idDisenoSeleccionado = $state<string | null>(null);
  let avisoDatosAlmacenados = $state('');
  let detalleLocalId = $state<string | null>(null);
  let rutaActual = $state<RutaNavegacion>('inicio');
  let creandoDisenoSupabase = false;
  let correoAcceso = $state('');
  let contrasenaAcceso = $state('');
  let correoRegistro = $state('');
  let nombreRegistro = $state('');
  let contrasenaRegistro = $state('');
  let autorizaContactoRegistro = $state(false);
  let autorizaContacto = $state(false);
  let actualizandoPreferenciaContacto = $state(false);
  let mensajePreferenciaContacto = $state('');
  let mensajePrivacidad = $state('');
  let consentimientoAnalitica = $state(false);
  let origenAtribucion = $state<OrigenAtribucion>('directo');
  let fechaLlegadaAtribucion = $state('');
  let atribucionEnEstaVisita = false;
  let atribucionRegistrada = false;
  let analiticaInicializada = false;
  let contrasenaNueva = $state('');
  let modoRecuperacion = $state(false);
  let correoRecuperacion = $state('');
  let barberiasSupabase = $state<BarberiaSupabase[]>([]);
  let errorBarberiasSupabase = $state('');
  let enviosClienteSupabase = $state<EnvioDiseno[]>([]);
  let enviosBarberiaSupabase = $state<EnvioBarberia[]>([]);
  let cargandoEnviosSupabase = $state(false);
  let errorEnviosSupabase = $state('');
  let disenoRemotoParaEnviar = $state('');
  let barberiaRemotaSeleccionada = $state('');
  let procesandoEnvioRemoto = $state(false);
  let envioRemotoMensaje = $state('');
  let envioRemotoError = $state(false);
  let cuponPromocional = $state('');
  let avisoCuponPromocional = $state('');
  let envioEnProceso = $state<string | null>(null);
  let procesandoAutenticacion = $state(false);
  let mensajeAutenticacion = $state('');
  let errorAutenticacion = $state(false);
  let mensajeInicioSesion = $state('');
  let errorInicioSesion = $state(false);
  let mensajeRegistro = $state('');
  let errorRegistro = $state(false);
  let mensajeRecuperacion = $state('');
  let errorRecuperacion = $state(false);
  let solicitudBarberia = $state<SolicitudBarberia | null>(null);
  let cargandoSolicitudBarberia = $state(false);
  let procesandoSolicitudBarberia = $state(false);
  let nombreSolicitudBarberia = $state('');
  let ubicacionSolicitudBarberia = $state('');
  let descripcionSolicitudBarberia = $state('');
  let mensajeSolicitudBarberia = $state('');
  let errorSolicitudBarberia = $state(false);
  let diseñoSeleccionado = $state<DiseñoCorte | null>(null);
  let versionFormulario = $state(0);
  let errorAlmacenamiento = $state('');
  let barberiaSeleccionadaId = $state<string | null>(null);
  let mensajeBarberia = $state('');
  let envios = $state<EnvioDiseño[]>([]);
  let diseñoParaEnviarId = $state('');
  let barberiaPanelId = $state('');
  let enviosRecibidos = $derived(envios.filter(
    (envio) => envio.idBarberia === barberiaPanelId,
  ));
  let mensajeEnvio = $state('');
  let errorEnvio = $state(false);
  let sinConexion = $state(false);
  let sesionSinValidarOffline = $state(false);
  let mensajeSincronizacion = $state('');
  let errorSincronizacion = $state(false);
  let sincronizandoOffline = $state(false);
  let operacionesOffline = $state<OperacionOffline[]>([]);
  let errorAlmacenamientoOffline = $state('');
  let propietarioBorradorOffline = $state<string | null>(null);
  let reintentoProgramado: number | null = null;

  function programarReintentoAutomatico(userId: string): void {
    if (reintentoProgramado !== null) {
      window.clearTimeout(reintentoProgramado);
      reintentoProgramado = null;
    }
    if (!navigator.onLine || sesionCorteIdeal.userId !== userId) return;
    const siguiente = operacionesOffline
      .filter((operacion) => operacion.estado === 'reintento' && operacion.reintentarEn)
      .flatMap((operacion) => operacion.reintentarEn
        ? [Date.parse(operacion.reintentarEn)]
        : [])
      .filter((fecha) => !Number.isNaN(fecha))
      .sort((a, b) => a - b)[0];
    if (siguiente === undefined) return;
    reintentoProgramado = window.setTimeout(() => {
      reintentoProgramado = null;
      if (sesionCorteIdeal.userId === userId && navigator.onLine) {
        void actualizarEstadoSincronizacion(userId);
      }
    }, Math.max(0, siguiente - Date.now()));
  }

  async function actualizarColaOffline(userId: string): Promise<void> {
    try {
      if (sesionCorteIdeal.userId !== userId) return;
      operacionesOffline = await obtenerOperacionesOffline(userId);
      programarReintentoAutomatico(userId);
    } catch {
      errorAlmacenamientoOffline =
        'No se pudo revisar la sincronización local. Los cambios guardados permanecen en este dispositivo.';
    }
  }

  async function cargarDisenosOffline(userId: string): Promise<DisenoCorteSupabase[]> {
    const registros = await obtenerDisenosRemotosDeIndexedDb(userId);
    return registros.flatMap((registro) =>
      registro.diseno && esDisenoSupabase(registro.diseno)
        ? [registro.diseno]
        : [],
    );
  }

  function esDisenoSupabase(valor: unknown): valor is DisenoCorteSupabase {
    if (typeof valor !== 'object' || valor === null) return false;
    const diseno = valor as Record<string, unknown>;
    return typeof diseno.id_diseno === 'string' &&
      typeof diseno.id_cliente === 'string' &&
      (typeof diseno.id_estilo === 'string' || diseno.id_estilo === null) &&
      typeof diseno.nombre_diseno === 'string' &&
      (diseno.estado_diseno === 'Borrador' ||
        diseno.estado_diseno === 'Personalizado' ||
        diseno.estado_diseno === 'Finalizado') &&
      typeof diseno.creado_en === 'string' &&
      typeof diseno.actualizado_en === 'string';
  }

  function combinarDisenosOffline(
    remotos: DisenoCorteSupabase[],
    locales: DisenoCorteSupabase[],
    propietarioId: string,
  ): DisenoCorteSupabase[] {
    const estadoLocalPorId = new Map(
      operacionesOffline
        .filter((operacion) => operacion.propietarioId === propietarioId)
        .map((operacion) => [operacion.idDiseno, operacion.estado]),
    );
    const resultado = new Map(remotos.map((diseno) => [diseno.id_diseno, diseno]));
    for (const diseno of locales) {
      if (estadoLocalPorId.has(diseno.id_diseno)) {
        resultado.set(diseno.id_diseno, diseno);
      }
    }
    return [...resultado.values()].sort(
      (a, b) => b.creado_en.localeCompare(a.creado_en),
    );
  }

  function estadoSincronizacionDiseno(idDiseno: string): string {
    const operacion = operacionesOffline.find(
      (item) => item.idDiseno === idDiseno && item.estado !== 'resuelto',
    );
    if (!operacion) return 'Guardado';
    if (operacion.estado === 'conflicto') return 'Conflicto: copia local conservada';
    if (operacion.estado === 'error') return 'No se pudo sincronizar; inténtalo de nuevo';
    return 'Pendiente de sincronización';
  }

  async function actualizarEstadoSincronizacion(userId: string): Promise<void> {
    if (sesionCorteIdeal.userId !== userId || sesionCorteIdeal.rol !== 'cliente') return;
    sincronizandoOffline = true;
    errorSincronizacion = false;
    try {
      const resultado = await sincronizarOperacionesOffline(userId);
      mensajeSincronizacion = resultado.mensaje;
      sinConexion = resultado.sinConexion;
      errorSincronizacion = resultado.requiereAutenticacion || resultado.errores > 0;
      await actualizarColaOffline(userId);
      if (sesionCorteIdeal.userId === userId && resultado.sincronizados > 0) {
        await cargarDisenosSupabase(userId);
      }
    } catch {
      errorSincronizacion = true;
      mensajeSincronizacion =
        'No se pudo procesar la sincronización. Tus cambios siguen guardados en este dispositivo.';
    } finally {
      sincronizandoOffline = false;
    }
  }

  async function cargarEstilosSupabase(): Promise<void> {
    try {
      const resultado = await obtenerEstilosBase();
      if (resultado.estilos.length > 0) {
        estilosBaseDisponibles = resultado.estilos;
        sinConexion = resultado.desdeCache;
        const actualizadoEn = resultado.actualizadoEn ?? new Date().toISOString();
        await guardarMetadatoCatalogo(
          'estilos-base',
          resultado.estilos,
          actualizadoEn,
        );
        avisoDatosAlmacenados = resultado.desdeCache
          ? crearAvisoDatosAlmacenados(actualizadoEn)
          : '';
        errorEstilos = '';
      } else {
        const copiaIndexedDb = await obtenerMetadatoCatalogo<EstiloBase[]>('estilos-base');
        const copiaServiceWorker = await obtenerEstilosBaseAlmacenados();
        const estilos = copiaIndexedDb?.valor ?? copiaServiceWorker?.estilos ?? [];
        estilosBaseDisponibles = estilos;
        const actualizadoEn = copiaIndexedDb?.actualizadoEn ??
          copiaServiceWorker?.actualizadoEn ?? null;
        avisoDatosAlmacenados = estilos.length > 0
          ? crearAvisoDatosAlmacenados(actualizadoEn)
          : '';
        errorEstilos = '';
      }
    } catch (error) {
      if (esErrorDeRed(error)) sinConexion = true;
      try {
        const copiaIndexedDb = await obtenerMetadatoCatalogo<EstiloBase[]>('estilos-base');
        const copiaServiceWorker = await obtenerEstilosBaseAlmacenados();
        const estilos = copiaIndexedDb?.valor ?? copiaServiceWorker?.estilos ?? [];
        const actualizadoEn = copiaIndexedDb?.actualizadoEn ??
          copiaServiceWorker?.actualizadoEn ?? null;
        if (estilos.length > 0) {
          estilosBaseDisponibles = estilos;
          errorEstilos = '';
          avisoDatosAlmacenados = crearAvisoDatosAlmacenados(actualizadoEn);
        } else {
          throw error;
        }
      } catch {
        if (esErrorDeRed(error)) sinConexion = true;
        errorEstilos = 'No se pudieron cargar los estilos. Revisa tu conexión e inténtalo de nuevo.';
        avisoDatosAlmacenados = '';
      }
    } finally {
      cargandoEstilos = false;
    }
  }

  function crearAvisoDatosAlmacenados(actualizadoEn: string | null): string {
    if (!actualizadoEn || Number.isNaN(Date.parse(actualizadoEn))) {
      return 'Sin conexión: mostrando una copia almacenada sin fecha conocida.';
    }
    const fecha = new Intl.DateTimeFormat('es-EC', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(actualizadoEn));
    return `Sin conexión: mostrando datos de las ${fecha}.`;
  }

  async function cargarDisenosSupabase(userId: string): Promise<void> {
    disenosSupabase = [];
    detalleDiseno = null;
    idDisenoSeleccionado = null;
    errorDisenosSupabase = '';
    errorDetalle = '';
    cargandoDisenosSupabase = true;
    cargandoDetalle = false;

    try {
      const resultados = await obtenerDisenosAutorizados();
      if (userId === sesionCorteIdeal.userId) {
        try {
          await guardarDisenosRemotosEnIndexedDb(userId, resultados);
        } catch (error) {
          errorAlmacenamientoOffline = error instanceof Error
            ? `Los diseños se cargaron, pero no se pudieron guardar para uso sin conexión: ${error.message}`
            : 'Los diseños se cargaron, pero no se pudieron guardar para uso sin conexión.';
        }
        await actualizarColaOffline(userId);
        const locales = await cargarDisenosOffline(userId);
        if (userId === sesionCorteIdeal.userId) {
          disenosSupabase = combinarDisenosOffline(resultados, locales, userId);
        }
      }
    } catch (error) {
      if (esErrorDeRed(error)) sinConexion = true;
      if (userId === sesionCorteIdeal.userId) {
        try {
          await actualizarColaOffline(userId);
          const locales = await cargarDisenosOffline(userId);
          if (locales.length > 0) {
            disenosSupabase = combinarDisenosOffline([], locales, userId);
            mensajeSincronizacion = 'Mostrando los diseños guardados en este dispositivo. Su estado en línea no se ha confirmado.';
          } else {
            throw new Error('No hay diseños almacenados para esta cuenta.');
          }
        } catch {
          errorDisenosSupabase =
            'No se pudieron cargar tus diseños. Revisa tu conexión e inténtalo de nuevo.';
        }
      }
    } finally {
      if (userId === sesionCorteIdeal.userId) {
        cargandoDisenosSupabase = false;
      }
    }
  }

  async function cargarBarberiasSupabase(): Promise<void> {
    try {
      barberiasSupabase = await obtenerBarberiasDisponibles();
      sinConexion = false;
      errorBarberiasSupabase = '';
    } catch (error) {
      if (esErrorDeRed(error)) sinConexion = true;
      errorBarberiasSupabase = 'No se pudieron cargar las barberías. Revisa tu conexión e inténtalo de nuevo.';
    }
  }

  async function cargarEnviosSupabase(
    userId: string,
    rol: 'cliente' | 'barberia',
  ): Promise<void> {
    cargandoEnviosSupabase = true;
    errorEnviosSupabase = '';
    enviosClienteSupabase = [];
    enviosBarberiaSupabase = [];

    try {
      if (rol === 'cliente') {
        const resultado = await obtenerEnviosCliente();
        if (sesionCorteIdeal.userId === userId && sesionCorteIdeal.rol === rol) {
          enviosClienteSupabase = resultado;
        }
      } else {
        const resultado = await obtenerEnviosBarberia();
        if (sesionCorteIdeal.userId === userId && sesionCorteIdeal.rol === rol) {
          enviosBarberiaSupabase = resultado;
        }
      }
    } catch {
      if (sesionCorteIdeal.userId === userId) {
        errorEnviosSupabase = 'No se pudieron cargar tus envíos. Revisa tu conexión e inténtalo de nuevo.';
      }
    } finally {
      if (sesionCorteIdeal.userId === userId) {
        cargandoEnviosSupabase = false;
      }
    }
  }

  async function cargarPerfilUsuario(userId: string): Promise<void> {
    sesionCorteIdeal.cargandoPerfil = true;
    sesionCorteIdeal.errorPerfil = '';
    sesionCorteIdeal.nombre = '';
    sesionCorteIdeal.idCliente = null;
    sesionCorteIdeal.idBarberia = null;
    sesionCorteIdeal.rol = null;

    try {
      const [perfilCliente, miBarberia] = await Promise.all([
        obtenerPerfilCliente(),
        obtenerMiBarberia(),
      ]);
      if (sesionCorteIdeal.userId !== userId) return;

      if (perfilCliente && miBarberia) {
        throw new Error(
          'La cuenta tiene perfiles de cliente y barbería. Un administrador debe dejar asignado un solo rol.',
        );
      }
      if (!perfilCliente && !miBarberia) {
        throw new Error(
          'La cuenta no tiene un perfil de cliente ni una barbería asignada. Contacta al administrador.',
        );
      }

      const rol: 'cliente' | 'barberia' = perfilCliente ? 'cliente' : 'barberia';
      if (perfilCliente) {
        sesionCorteIdeal.rol = 'cliente';
        sesionCorteIdeal.nombre = perfilCliente.nombre;
        sesionCorteIdeal.idCliente = perfilCliente.id_cliente;
      } else if (miBarberia) {
        sesionCorteIdeal.rol = 'barberia';
        sesionCorteIdeal.nombre = miBarberia.nombre;
        sesionCorteIdeal.idBarberia = miBarberia.id_barberia;
      }

      try {
        await guardarPerfilOffline({
          propietarioId: userId,
          rol,
          nombre: sesionCorteIdeal.nombre,
          idCliente: sesionCorteIdeal.idCliente,
          idBarberia: sesionCorteIdeal.idBarberia,
          actualizadoEn: new Date().toISOString(),
        });
        if (rol === 'cliente') await actualizarColaOffline(userId);
      } catch (error) {
        errorAlmacenamientoOffline = error instanceof Error
          ? `El perfil se validó, pero no se pudo guardar para modo sin conexión: ${error.message}`
          : 'El perfil se validó, pero no se pudo guardar para modo sin conexión.';
      }

      await Promise.all([
        cargarDisenosSupabase(userId),
        cargarEnviosSupabase(userId, rol),
      ]);
      if (rol === 'cliente') void actualizarEstadoSincronizacion(userId);
    } catch (error) {
      if (sesionCorteIdeal.userId === userId) {
        sesionCorteIdeal.errorPerfil = error instanceof Error
          ? error.message
          : 'No se pudo determinar el rol de esta cuenta.';
      }
    } finally {
      if (sesionCorteIdeal.userId === userId) {
        sesionCorteIdeal.cargandoPerfil = false;
      }
    }
  }

  function esErrorDeRed(error: unknown): boolean {
    if (typeof error !== 'object' || error === null) return false;
    const detalle = error as { name?: unknown; status?: unknown; message?: unknown };
    const mensaje = typeof detalle.message === 'string'
      ? detalle.message.toLowerCase()
      : '';
    return detalle.status === 0 ||
      detalle.status === 503 ||
      detalle.name === 'TypeError' ||
      mensaje.includes('failed to fetch') ||
      mensaje.includes('fetch failed') ||
      mensaje.includes('network request failed') ||
      mensaje.includes('networkerror');
  }

  function datosOfflineDesdeFormulario(
    datos: CaracteristicasDiseño,
  ): DatosDisenoOffline {
    const estilo = datos.estiloBase.trim()
      ? estilosBaseDisponibles.find((item) => item.nombre === datos.estiloBase.trim())
      : undefined;
    return {
      id_estilo: estilo?.id_estilo ?? null,
      nombre_diseno: datos.nombreDiseño.trim(),
      tipo_degradado: datos.tipoDegradado.trim() || null,
      longitud_superior: datos.longitudSuperior.trim() || null,
      textura: datos.textura.trim() || null,
      diseno_lateral: datos.diseñoLateral.trim() || null,
      terminacion_nuca: datos.terminacionNuca.trim() || null,
      estilo_barba: datos.estiloBarba.trim() || null,
      observaciones: datos.observaciones.trim() || null,
    };
  }

  async function guardarDisenoEnColaOffline(
    datos: CaracteristicasDiseño,
    disenoActual: DisenoCorteSupabase | null,
    userId: string,
    idConflicto: string | null = null,
    idDisenoNuevo?: string,
  ): Promise<{ diseno?: DisenoCorteSupabase; error?: string; estadoLocal?: 'pendiente' }> {
    if (!datos.nombreDiseño.trim()) {
      return { error: 'Escribe un nombre para el diseño antes de guardarlo.' };
    }
    if (disenoActual?.estado_diseno === 'Finalizado') {
      return { error: 'Los diseños finalizados no se pueden modificar.' };
    }
    if (sesionCorteIdeal.userId !== userId) {
      return { error: 'La cuenta cambió. Inicia sesión con la cuenta propietaria para continuar.' };
    }
    if (
      datos.estiloBase.trim() &&
      !estilosBaseDisponibles.some((estilo) => estilo.nombre === datos.estiloBase.trim())
    ) {
      return { error: 'El estilo base no está disponible en la copia local. Selecciónalo de nuevo cuando haya conexión.' };
    }

    const perfil = await obtenerPerfilOffline(userId);
    if (!perfil || perfil.rol !== 'cliente' || !perfil.idCliente) {
      return { error: 'No hay un perfil de cliente previamente validado para guardar esta operación localmente.' };
    }

    const ahora = new Date().toISOString();
    const datosOperacion = datosOfflineDesdeFormulario(datos);
    const idDiseno = disenoActual?.id_diseno ?? idDisenoNuevo ?? crypto.randomUUID();
    const estado: EstadoDiseno =
      disenoActual?.estado_diseno === 'Personalizado'
        ? 'Personalizado'
        : disenoActual?.estado_diseno === 'Borrador' && estaCompleto(datos)
          ? 'Personalizado'
          : 'Borrador';
    const optimista: DisenoCorteSupabase = {
      id_diseno: idDiseno,
      id_cliente: perfil.idCliente,
      ...datosOperacion,
      estado_diseno: estado,
      creado_en: disenoActual?.creado_en ?? ahora,
      actualizado_en: ahora,
    };
    const operacion: OperacionOffline = {
      idOperacion: crypto.randomUUID(),
      propietarioId: userId,
      tipo: disenoActual ? 'actualizar' : 'crear',
      idDiseno,
      datos: datosOperacion,
      versionEsperada: disenoActual?.actualizado_en ?? null,
      estado: 'pendiente',
      creadaEn: ahora,
      intentos: 0,
      intentada: false,
      reintentarEn: null,
      mensajeError: null,
      disenoRemoto: null,
    };

    const guardada = await encolarOperacionOffline(
      operacion,
      optimista,
      idConflicto,
    );
    if (!guardada) {
      return {
        error: 'Ya existe una operación para este diseño que debe reintentarse o resolverse antes de editarlo.',
      };
    }

    disenosSupabase = [
      optimista,
      ...disenosSupabase.filter((item) => item.id_diseno !== idDiseno),
    ];
    disenoSupabaseSeleccionado = optimista;
    await actualizarColaOffline(userId);
    mensajeSincronizacion = 'Diseño guardado en este dispositivo. Pendiente de sincronización.';
    errorSincronizacion = false;
    return { diseno: optimista, estadoLocal: 'pendiente' };
  }

  async function guardarDisenoSupabase(
    datos: CaracteristicasDiseño,
    disenoActual: DisenoCorteSupabase | null,
    finalizar: boolean,
    idDisenoLocal: string | null,
  ): Promise<{ diseno?: DisenoCorteSupabase; error?: string; estadoLocal?: 'pendiente' }> {
    if (creandoDisenoSupabase) {
      return { error: 'Ya se está guardando tu diseño. Espera un momento.' };
    }
    if (finalizar && typeof navigator !== 'undefined' && !navigator.onLine) {
      return { error: 'Conéctate a Internet para finalizar. El borrador y los cambios pendientes se conservaron.' };
    }

    creandoDisenoSupabase = true;
    let usuarioIdEnProceso: string | null = null;
    let disenoEnProceso = disenoActual;
    let disenoObjetivoEnProceso = disenoActual;
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData.session) {
        return { error: 'Inicia sesión con una cuenta cliente para guardar tus diseños.' };
      }

      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!userData.user || userData.user.id !== sessionData.session.user.id) {
        return { error: 'No se pudo validar tu sesión. Inicia sesión nuevamente.' };
      }
      if (userData.user.id !== sesionCorteIdeal.userId) {
        actualizarSesion(sessionData.session);
        return { error: 'La sesión cambió. Espera a que se cargue tu perfil e inténtalo nuevamente.' };
      }
      usuarioIdEnProceso = userData.user.id;

      if (sesionCorteIdeal.rol !== 'cliente' || !sesionCorteIdeal.idCliente) {
        return { error: 'Solo una cuenta cliente puede guardar o finalizar sus diseños.' };
      }
      const idCliente = sesionCorteIdeal.idCliente;
      const conectado = typeof navigator === 'undefined' || navigator.onLine;
      const operacionesDelUsuario = conectado
        ? await obtenerOperacionesOffline(userData.user.id)
        : [];
      let idDisenoAResolver = disenoActual?.id_diseno ?? idDisenoLocal;
      if (!disenoActual && conectado) {
        const nombreNormalizado = datos.nombreDiseño.trim().toLowerCase();
        const operacionesConMismoNombre = operacionesDelUsuario.filter(
          (operacion) =>
            operacion.estado !== 'resuelto' &&
            operacion.datos.nombre_diseno.trim().toLowerCase() === nombreNormalizado,
        );
        const disenosConMismoNombre = disenosSupabase.filter(
          (diseno) =>
            diseno.nombre_diseno.trim().toLowerCase() === nombreNormalizado,
        );
        if (
          operacionesConMismoNombre.length === 1 &&
          !disenosConMismoNombre.some(
            (diseno) =>
              diseno.id_diseno !== operacionesConMismoNombre[0].idDiseno,
          )
        ) {
          idDisenoAResolver = operacionesConMismoNombre[0].idDiseno;
        } else if (operacionesConMismoNombre.length > 1) {
          return {
            error: 'Hay varios diseños con cambios pendientes y el mismo nombre. Selecciona el diseño que quieres continuar desde Mis diseños.',
          };
        }
      }
      if (idDisenoAResolver && conectado) {
        const hayCambiosPendientes = operacionesDelUsuario.some(
          (operacion) =>
            operacion.idDiseno === idDisenoAResolver &&
            operacion.estado !== 'resuelto',
        );
        if (hayCambiosPendientes) {
          await actualizarEstadoSincronizacion(userData.user.id);
          const operacionesRestantes = await obtenerOperacionesOffline(userData.user.id);
          if (operacionesRestantes.some(
            (operacion) =>
              operacion.idDiseno === idDisenoAResolver &&
              operacion.estado !== 'resuelto',
          )) {
            return {
              error: 'Hay cambios de este diseño que aún no se sincronizaron. Se conservaron en este dispositivo; vuelve a intentarlo cuando se resuelvan.',
            };
          }

          await cargarDisenosSupabase(userData.user.id);
          const remotoActualizado = disenosSupabase.find(
            (diseno) => diseno.id_diseno === idDisenoAResolver,
          );
          if (!remotoActualizado) {
            return {
              error: 'Los cambios se sincronizaron, pero no se pudo volver a cargar el diseño. Actualiza la lista antes de continuar.',
            };
          }
          disenoActual = remotoActualizado;
        }
      }

      if (!finalizar && !conectado) {
        const resultadoLocal = await guardarDisenoEnColaOffline(
          datos,
          disenoActual,
          userData.user.id,
          null,
          idDisenoLocal ?? undefined,
        );
        if (resultadoLocal.diseno) {
          registrarEventoEmbudo('design_saved', { storage_mode: 'offline' });
          void actualizarEstadoSincronizacion(userData.user.id);
        }
        return resultadoLocal;
      }

      if (disenoActual?.estado_diseno === 'Finalizado') {
        return finalizar
          ? { diseno: disenoActual }
          : { error: 'Este diseño ya está finalizado y listo para enviar.' };
      }
      if (!datos.nombreDiseño.trim()) {
        return { error: 'El nombre del diseño es obligatorio.' };
      }

      const estiloSeleccionado = datos.estiloBase.trim()
        ? estilosBaseDisponibles.find((estilo) => estilo.nombre === datos.estiloBase.trim())
        : undefined;
      if (datos.estiloBase.trim() && !estiloSeleccionado) {
        return {
          error: 'El estilo base seleccionado ya no está disponible. Selecciónalo de nuevo o déjalo vacío.',
        };
      }

      const campos = {
        id_estilo: estiloSeleccionado?.id_estilo ?? null,
        nombre_diseno: datos.nombreDiseño.trim(),
        tipo_degradado: datos.tipoDegradado.trim() || null,
        longitud_superior: datos.longitudSuperior.trim() || null,
        textura: datos.textura.trim() || null,
        diseno_lateral: datos.diseñoLateral.trim() || null,
        terminacion_nuca: datos.terminacionNuca.trim() || null,
        estilo_barba: datos.estiloBarba.trim() || null,
        observaciones: datos.observaciones.trim() || null,
      };
      if (disenoActual) {
        const remotoCargado = disenosSupabase.find(
          (diseno) => diseno.id_diseno === disenoActual?.id_diseno,
        );
        const camposCoinciden =
          remotoCargado?.id_estilo === campos.id_estilo &&
          remotoCargado.nombre_diseno === campos.nombre_diseno &&
          remotoCargado.tipo_degradado === campos.tipo_degradado &&
          remotoCargado.longitud_superior === campos.longitud_superior &&
          remotoCargado.textura === campos.textura &&
          remotoCargado.diseno_lateral === campos.diseno_lateral &&
          remotoCargado.terminacion_nuca === campos.terminacion_nuca &&
          remotoCargado.estilo_barba === campos.estilo_barba &&
          remotoCargado.observaciones === campos.observaciones;
        if (
          remotoCargado &&
          camposCoinciden &&
          Date.parse(remotoCargado.actualizado_en) > Date.parse(disenoActual.actualizado_en)
        ) {
          disenoActual = remotoCargado;
        }
      }
      let disenoObjetivo = disenoActual;
      if (!disenoObjetivo && idDisenoLocal && diseños.some((diseno) => diseno.id === idDisenoLocal)) {
        const operacionesPendientes = await obtenerOperacionesOffline(userData.user.id);
        const idsConOperacionPendiente = new Set(
          operacionesPendientes
            .filter((operacion) => operacion.estado !== 'resuelto')
            .map((operacion) => operacion.idDiseno),
        );
        if (idsConOperacionPendiente.has(idDisenoLocal)) {
          return { error: 'Este diseño tiene cambios pendientes de sincronización. Resuélvelos antes de finalizarlo.' };
        }
        const todosConMismoNombre = disenosSupabase.filter(
          (diseno) =>
            diseno.nombre_diseno.trim().toLowerCase() === campos.nombre_diseno.toLowerCase(),
        );
        const conMismoNombre = disenosSupabase.filter(
          (diseno) =>
            diseno.nombre_diseno.trim().toLowerCase() === campos.nombre_diseno.toLowerCase() &&
            !idsConOperacionPendiente.has(diseno.id_diseno),
        );
        const coincidenciasExactas = conMismoNombre.filter(
          (diseno) =>
            diseno.id_estilo === campos.id_estilo &&
            diseno.tipo_degradado === campos.tipo_degradado &&
            diseno.longitud_superior === campos.longitud_superior &&
            diseno.textura === campos.textura &&
            diseno.diseno_lateral === campos.diseno_lateral &&
            diseno.terminacion_nuca === campos.terminacion_nuca &&
            diseno.estilo_barba === campos.estilo_barba &&
            diseno.observaciones === campos.observaciones,
        );
        if (coincidenciasExactas.length > 1) {
          return { error: 'Hay varios diseños con estos mismos datos. Selecciona el que quieres editar desde Mis diseños.' };
        }
        if (coincidenciasExactas[0]?.estado_diseno === 'Finalizado') {
          return { error: 'Este diseño ya está finalizado y listo para enviar.' };
        }
        if (coincidenciasExactas.length === 1) {
          disenoObjetivo = coincidenciasExactas[0];
        } else if (todosConMismoNombre.some((diseno) => idsConOperacionPendiente.has(diseno.id_diseno))) {
          return { error: 'Hay cambios de un diseño con este nombre pendientes. Sincronízalos desde Mis diseños antes de continuar.' };
        } else if (conMismoNombre.length > 0) {
          return { error: 'Ya existe un diseño con ese nombre. Selecciónalo desde Mis diseños antes de editarlo para evitar duplicados.' };
        }
      }
      if (finalizar && !disenoObjetivo) {
        const existeNombreRemoto = disenosSupabase.some(
          (diseno) =>
            diseno.nombre_diseno.trim().toLowerCase() === campos.nombre_diseno.toLowerCase(),
        );
        if (existeNombreRemoto) {
          return { error: 'Ya existe un diseño con ese nombre. Selecciónalo desde Mis diseños antes de finalizar para evitar duplicados.' };
        }
      }
      disenoObjetivoEnProceso = disenoObjetivo;
      disenoEnProceso = disenoObjetivo;
      let diseno: DisenoCorteSupabase;

      if (finalizar) {
        if (!estaCompleto(datos) || !estiloSeleccionado) {
          return { error: 'Completa el estilo base y todas las características obligatorias antes de finalizar.' };
        }
        diseno = await finalizarDisenoEnSupabase(
          disenoObjetivo,
          campos,
          {
            crearBorrador: async () => {
              const idDiseno = crypto.randomUUID();
              const creadoEn = new Date().toISOString();
              const borradorProvisional: DisenoCorteSupabase = {
                id_diseno: idDiseno,
                id_cliente: idCliente,
                ...campos,
                estado_diseno: 'Borrador',
                creado_en: creadoEn,
                actualizado_en: creadoEn,
              };
              disenoEnProceso = borradorProvisional;
              const borrador = await crearDisenoCorte({
                id_diseno: idDiseno,
                id_cliente: idCliente,
                ...campos,
                estado_diseno: 'Borrador',
              });
              disenoEnProceso = borrador;
              return borrador;
            },
            actualizar: async (actual, nuevosCampos, nuevoEstado) => {
              if (
                actual.estado_diseno !== 'Borrador' &&
                actual.estado_diseno !== 'Personalizado'
              ) {
                throw new Error('Solo se puede personalizar un borrador o actualizar un diseño personalizado.');
              }
              const actualizado = await actualizarDisenoCorte(
                actual.id_diseno,
                actual.estado_diseno,
                actual.actualizado_en,
                nuevosCampos,
                nuevoEstado,
              );
              disenoEnProceso = actualizado;
              return actualizado;
            },
            finalizar: async (actual) => {
              const actualizado = await actualizarEstadoDisenoCorte(
                actual.id_diseno,
                'Personalizado',
                actual.actualizado_en,
                'Finalizado',
              );
              disenoEnProceso = {
                ...actual,
                estado_diseno: actualizado.estado_diseno,
                actualizado_en: actualizado.actualizado_en,
              };
              return actualizado;
            },
          },
        );
      } else if (disenoObjetivo) {
        if (disenoObjetivo.estado_diseno === 'Finalizado') {
          return { error: 'Este diseño ya está finalizado y listo para enviar.' };
        }
        const nuevoEstado: 'Borrador' | 'Personalizado' =
          disenoObjetivo.estado_diseno === 'Borrador' && estaCompleto(datos)
            ? 'Personalizado'
            : disenoObjetivo.estado_diseno;
        diseno = await actualizarDisenoCorte(
          disenoObjetivo.id_diseno,
          disenoObjetivo.estado_diseno,
          disenoObjetivo.actualizado_en,
          campos,
          nuevoEstado,
        );
      } else {
        const idDiseno = crypto.randomUUID();
        const creadoEn = new Date().toISOString();
        disenoEnProceso = {
          id_diseno: idDiseno,
          id_cliente: idCliente,
          ...campos,
          estado_diseno: 'Borrador',
          creado_en: creadoEn,
          actualizado_en: creadoEn,
        };
        diseno = await crearDisenoCorte({
          id_diseno: idDiseno,
          id_cliente: idCliente,
          ...campos,
          estado_diseno: 'Borrador',
        });
      }
      if (finalizar && diseno.estado_diseno !== 'Finalizado') {
        return { error: 'No se confirmó la finalización. El diseño no está listo para enviar todavía.' };
      }
      disenoEnProceso = diseno;
      await cargarDisenosSupabase(userData.user.id);
      disenosSupabase = [
        diseno,
        ...disenosSupabase.filter((item) => item.id_diseno !== diseno.id_diseno),
      ];
      disenoSupabaseSeleccionado = diseno;
      registrarEventoEmbudo(finalizar ? 'design_finalized' : 'design_saved', {
        storage_mode: 'supabase',
      });
      return { diseno };
    } catch (error) {
      if (esErrorDeRed(error)) sinConexion = true;
      const disenoEnProcesoActual = disenoEnProceso;
      const usuarioIdActual = usuarioIdEnProceso;
      if (
        disenoEnProcesoActual &&
        usuarioIdActual &&
        usuarioIdActual === sesionCorteIdeal.userId
      ) {
        await cargarDisenosSupabase(usuarioIdActual);
        const remotoRecuperado = disenosSupabase.find(
          (item) => item.id_diseno === disenoEnProcesoActual.id_diseno,
        ) ?? null;
        disenoSupabaseSeleccionado = remotoRecuperado;
        if (remotoRecuperado) disenoObjetivoEnProceso = remotoRecuperado;
        if (finalizar && remotoRecuperado?.estado_diseno === 'Finalizado') {
          disenosSupabase = [
            remotoRecuperado,
            ...disenosSupabase.filter(
              (item) => item.id_diseno !== remotoRecuperado.id_diseno,
            ),
          ];
          registrarEventoEmbudo('design_finalized', { storage_mode: 'supabase' });
          return { diseno: remotoRecuperado };
        }
      }
      if (
        !finalizar &&
        esErrorDeRed(error) &&
        sesionCorteIdeal.userId
      ) {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const propietarioId = sessionData.session?.user.id;
          if (propietarioId && propietarioId === sesionCorteIdeal.userId) {
            const resultadoLocal = await guardarDisenoEnColaOffline(
              datos,
              disenoObjetivoEnProceso,
              propietarioId,
              null,
              disenoObjetivoEnProceso
                ? undefined
                : disenoEnProceso?.id_diseno,
            );
            if (resultadoLocal.diseno) {
              registrarEventoEmbudo('design_saved', { storage_mode: 'offline' });
              return resultadoLocal;
            }
            return { error: resultadoLocal.error };
          }
        } catch {
          return {
            error: 'No se pudo guardar en este dispositivo. Tus datos siguen en el formulario; inténtalo de nuevo.',
          };
        }
      }
      return {
        error: error instanceof EstadoDisenoConcurrentementeModificadoError
          ? 'El diseño cambió desde que lo abriste. Recarga Mis diseños antes de volver a guardar.'
          : esErrorDeRed(error)
            ? finalizar
              ? 'No se pudo confirmar la finalización. Revisa tu conexión e inténtalo de nuevo; el diseño no está listo para enviar.'
              : 'No se pudo confirmar el guardado. Revisa tu conexión e inténtalo de nuevo.'
            : finalizar
              ? 'No se pudo confirmar la finalización. Revisa los datos e inténtalo de nuevo; el diseño no está listo para enviar.'
              : 'No se pudo guardar el diseño. Revisa los datos e inténtalo de nuevo.',
      };
    } finally {
      creandoDisenoSupabase = false;
    }
  }

  async function verDetalleDiseno(idDiseno: string): Promise<void> {
    const userId = sesionCorteIdeal.userId;
    if (!userId) return;

    idDisenoSeleccionado = idDiseno;
    detalleDiseno = null;
    cargandoDetalle = true;
    errorDetalle = '';

    try {
      const resultado = await obtenerDisenoConEstiloPorId(idDiseno);
      if (userId === sesionCorteIdeal.userId && idDiseno === idDisenoSeleccionado) {
        detalleDiseno = resultado;
      }
    } catch (error) {
      if (userId === sesionCorteIdeal.userId && idDiseno === idDisenoSeleccionado) {
        try {
          const locales = await cargarDisenosOffline(userId);
          const local = locales.find((diseno) => diseno.id_diseno === idDiseno);
          if (!local) throw error;
          detalleDiseno = {
            ...local,
            estilos_base: local.id_estilo
              ? estilosBaseDisponibles.find((estilo) => estilo.id_estilo === local.id_estilo) ?? null
              : null,
          };
          errorDetalle = '';
        } catch (errorLocal) {
          const detalleRemoto = error instanceof Error
            ? error.message
            : 'Error desconocido';
          const detalleCopia = errorLocal instanceof Error
            ? errorLocal.message
            : 'Error desconocido';
          errorDetalle =
            `No se pudo cargar el detalle remoto (${detalleRemoto}) ni la copia local (${detalleCopia}).`;
        }
      }
    } finally {
      if (userId === sesionCorteIdeal.userId && idDiseno === idDisenoSeleccionado) {
        cargandoDetalle = false;
      }
    }
  }

  function cambiarFiltroDisenosSupabase(valor: string): void {
    if (
      valor !== 'Todos' &&
      valor !== 'Borrador' &&
      valor !== 'Personalizado' &&
      valor !== 'Finalizado'
    ) {
      filtroDisenosSupabase = 'Todos';
    } else {
      filtroDisenosSupabase = valor;
    }

    try {
      localStorage.setItem(claveFiltroDisenosSupabase, filtroDisenosSupabase);
      errorFiltroDisenosSupabase = '';
    } catch (error) {
      errorFiltroDisenosSupabase = error instanceof Error
        ? `No se pudo guardar el filtro en este navegador: ${error.message}`
        : 'No se pudo guardar el filtro en este navegador.';
    }
  }

  async function reintentarOperacionPendiente(operacion: OperacionOffline): Promise<void> {
    const userId = sesionCorteIdeal.userId;
    if (!userId || operacion.propietarioId !== userId) return;
    try {
      await reintentarOperacionOffline(operacion.idOperacion, userId);
      await actualizarColaOffline(userId);
      void actualizarEstadoSincronizacion(userId);
    } catch (error) {
      if (esErrorDeRed(error)) sinConexion = true;
      errorSincronizacion = true;
      mensajeSincronizacion = error instanceof Error
        ? `No se pudo preparar el reintento: ${error.message}`
        : 'No se pudo preparar el reintento.';
    }
  }

  async function recargarVersionRemota(operacion: OperacionOffline): Promise<void> {
    const userId = sesionCorteIdeal.userId;
    if (!userId || userId !== operacion.propietarioId) return;
    try {
      const remoto = await obtenerDisenoConEstiloPorId(operacion.idDiseno);
      if (!remoto || userId !== sesionCorteIdeal.userId) {
        throw new Error('La versión remota no está disponible para esta cuenta.');
      }
      const { estilos_base: _estilo, ...disenoRemoto } = remoto;
      await actualizarOperacionOffline({
        ...operacion,
        disenoRemoto,
      });
      await actualizarColaOffline(userId);
      mensajeSincronizacion = 'Versión remota cargada. Tu copia local sigue conservada como conflicto.';
      errorSincronizacion = false;
    } catch (error) {
      if (esErrorDeRed(error)) sinConexion = true;
      errorSincronizacion = true;
      mensajeSincronizacion = error instanceof Error
        ? `No se pudo recuperar la versión remota: ${error.message}`
        : 'No se pudo recuperar la versión remota.';
    }
  }

  async function reaplicarTrabajoLocal(operacion: OperacionOffline): Promise<void> {
    const userId = sesionCorteIdeal.userId;
    const remoto = operacion.disenoRemoto;
    if (
      !userId ||
      userId !== operacion.propietarioId ||
      sesionCorteIdeal.rol !== 'cliente' ||
      !remoto
    ) return;
    if (remoto.estado_diseno === 'Finalizado') {
      mensajeSincronizacion = 'La versión más reciente ya está finalizada y no se puede reabrir. Tus cambios locales se conservaron.';
      errorSincronizacion = true;
      return;
    }

    try {
      const perfil = await obtenerPerfilOffline(userId);
      if (!perfil?.idCliente) {
        throw new Error('No se pudo validar el perfil de cliente propietario.');
      }
      const datos = operacion.datos;
      const completo = Boolean(
        datos.id_estilo &&
        datos.tipo_degradado?.trim() &&
        datos.longitud_superior?.trim() &&
        datos.textura?.trim() &&
        datos.diseno_lateral?.trim() &&
        datos.terminacion_nuca?.trim() &&
        datos.estilo_barba?.trim(),
      );
      const ahora = new Date().toISOString();
      const datosCopia = { ...datos };
      const optimista: DisenoCorteSupabase = {
        ...remoto,
        ...datosCopia,
        estado_diseno: remoto.estado_diseno === 'Borrador' && completo
          ? 'Personalizado'
          : remoto.estado_diseno,
        actualizado_en: ahora,
      };
      const nuevaOperacion: OperacionOffline = {
        ...operacion,
        idOperacion: crypto.randomUUID(),
        tipo: 'actualizar',
        datos: datosCopia,
        versionEsperada: remoto.actualizado_en,
        estado: 'pendiente',
        creadaEn: ahora,
        intentos: 0,
        intentada: false,
        reintentarEn: null,
        mensajeError: null,
        disenoRemoto: null,
      };
      const guardada = await encolarOperacionOffline(
        nuevaOperacion,
        optimista,
        operacion.idOperacion,
      );
      if (!guardada) {
        throw new Error('No se pudo crear una nueva operación de resolución.');
      }
      disenosSupabase = [
        optimista,
        ...disenosSupabase.filter((item) => item.id_diseno !== optimista.id_diseno),
      ];
      await actualizarColaOffline(userId);
      mensajeSincronizacion =
        'Se creó una nueva operación con la versión remota actual. La operación anterior quedó en el historial de conflictos resueltos.';
      errorSincronizacion = false;
      if (navigator.onLine) void actualizarEstadoSincronizacion(userId);
    } catch (error) {
      errorSincronizacion = true;
      mensajeSincronizacion = error instanceof Error
        ? `No se pudo reaplicar el trabajo local: ${error.message}`
        : 'No se pudo reaplicar el trabajo local.';
    }
  }

  function actualizarSesion(session: Session | null): void {
    const nuevoUserId = session?.user.id ?? null;
    const userIdAnterior = sesionCorteIdeal.userId;
    autorizaContacto = session?.user.user_metadata?.autoriza_contacto === true;
    if (!session) sesionSinValidarOffline = false;
    sesionCorteIdeal.autenticada = nuevoUserId !== null;
    sesionCorteIdeal.correo = session?.user.email ?? '';
    sesionCorteIdeal.userId = nuevoUserId;
    if (nuevoUserId === userIdAnterior) return;

    sesionSinValidarOffline = false;
    propietarioBorradorOffline = nuevoUserId;
    if (reintentoProgramado !== null) {
      window.clearTimeout(reintentoProgramado);
      reintentoProgramado = null;
    }
    operacionesOffline = [];
    mensajeSincronizacion = '';
    errorSincronizacion = false;

    if (nuevoUserId) {
      disenosSupabase = [];
      disenoSupabaseSeleccionado = null;
      enviosClienteSupabase = [];
      enviosBarberiaSupabase = [];
      errorEnviosSupabase = '';
      void cargarSolicitudBarberia();
      void cargarPerfilUsuario(nuevoUserId);
    } else {
      disenosSupabase = [];
      disenoSupabaseSeleccionado = null;
      cargandoDisenosSupabase = false;
      errorDisenosSupabase = '';
      detalleDiseno = null;
      idDisenoSeleccionado = null;
      errorDetalle = '';
      cargandoDetalle = false;
      enviosClienteSupabase = [];
      enviosBarberiaSupabase = [];
      cargandoEnviosSupabase = false;
      errorEnviosSupabase = '';
      solicitudBarberia = null;
      mensajeSolicitudBarberia = '';
      errorSolicitudBarberia = false;
      sesionCorteIdeal.nombre = '';
      sesionCorteIdeal.idCliente = null;
      sesionCorteIdeal.idBarberia = null;
      sesionCorteIdeal.rol = null;
      sesionCorteIdeal.cargandoPerfil = false;
      sesionCorteIdeal.errorPerfil = '';
    }
  }

  function esSesionRechazada(error: unknown): boolean {
    if (typeof error !== 'object' || error === null) return false;
    const detalle = error as { status?: unknown; message?: unknown };
    const mensaje = typeof detalle.message === 'string'
      ? detalle.message.toLowerCase()
      : '';
    return detalle.status === 401 ||
      detalle.status === 403 ||
      mensaje.includes('invalid jwt') ||
      mensaje.includes('jwt expired') ||
      mensaje.includes('token is expired') ||
      mensaje.includes('refresh token not found') ||
      mensaje.includes('invalid refresh token');
  }

  async function limpiarSesionRechazada(): Promise<void> {
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    actualizarSesion(null);
    errorAutenticacion = true;
    mensajeAutenticacion = error
      ? 'El servidor rechazó la sesión y no se pudo limpiar su almacenamiento local. Inicia sesión nuevamente.'
      : 'La sesión guardada expiró o fue rechazada. Inicia sesión nuevamente.';
  }

  async function restaurarSesion(): Promise<void> {
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      if (!data.session) {
        actualizarSesion(null);
        return;
      }

      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) {
        if (esSesionRechazada(userError)) {
          await limpiarSesionRechazada();
          return;
        }
        const perfilLocal = typeof navigator !== 'undefined' && !navigator.onLine ||
          esErrorDeRed(userError)
          ? await obtenerPerfilOffline(data.session.user.id)
          : null;
        if (perfilLocal) {
          sesionSinValidarOffline = true;
          sesionCorteIdeal.autenticada = true;
          sesionCorteIdeal.correo = data.session.user.email ?? '';
          sesionCorteIdeal.userId = data.session.user.id;
          propietarioBorradorOffline = data.session.user.id;
          sesionCorteIdeal.nombre = perfilLocal.nombre;
          sesionCorteIdeal.idCliente = perfilLocal.idCliente;
          sesionCorteIdeal.idBarberia = perfilLocal.idBarberia;
          sesionCorteIdeal.rol = perfilLocal.rol;
          sesionCorteIdeal.cargandoPerfil = false;
          sesionCorteIdeal.errorPerfil = '';
          sinConexion = true;
          errorAutenticacion = false;
          mensajeAutenticacion =
            'Sin conexión: se usa el perfil local previamente validado. Las acciones remotas requieren validar la sesión al recuperar Internet.';
          await actualizarColaOffline(data.session.user.id);
          if (perfilLocal.rol === 'cliente') {
            await cargarDisenosSupabase(data.session.user.id);
          }
          return;
        }
        actualizarSesion(null);
        throw userError;
      }

      if (!userData.user || userData.user.id !== data.session.user.id) {
        await limpiarSesionRechazada();
        return;
      }

      sesionSinValidarOffline = false;
      if (sesionCorteIdeal.userId === data.session.user.id) {
        await cargarPerfilUsuario(data.session.user.id);
      } else {
        actualizarSesion(data.session);
      }
    } catch (error) {
      actualizarSesion(null);
      errorAutenticacion = true;
      mensajeAutenticacion = error instanceof Error
        ? `No se pudo validar la sesión con el servidor: ${error.message}`
        : 'No se pudo validar la sesión con el servidor. Inicia sesión nuevamente.';
    } finally {
      sesionCorteIdeal.cargando = false;
    }
  }

  function iniciarAnaliticaSiConsentida(): boolean {
    if (!consentimientoAnalitica || !esIdGoogleAnalyticsValido(idGoogleAnalytics)) {
      return false;
    }

    window.dataLayer = window.dataLayer ?? [];
    window.gtag = window.gtag ?? function (): void {
      window.dataLayer?.push(arguments);
    };

    if (!analiticaInicializada) {
      window.gtag('consent', 'default', { analytics_storage: 'denied' });
      window.gtag('js', new Date());
      const paginaSinParametros = crearParametrosEvento(
        new Date(),
        window.location.origin,
        window.location.pathname,
      );
      window.gtag('config', idGoogleAnalytics, {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        page_location: paginaSinParametros.page_location,
        page_path: paginaSinParametros.page_path,
        page_referrer: '',
      });

      const scriptId = `google-analytics-${idGoogleAnalytics}`;
      if (!document.getElementById(scriptId)) {
        const script = document.createElement('script');
        script.id = scriptId;
        script.async = true;
        script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(idGoogleAnalytics)}`;
        document.head.append(script);
      }
      analiticaInicializada = true;
    }

    window.gtag('consent', 'update', { analytics_storage: 'granted' });
    return true;
  }

  function registrarEventoEmbudo(
    evento: EventoEmbudo,
    parametros: Record<string, string | boolean> = {},
  ): boolean {
    if (!iniciarAnaliticaSiConsentida() || !window.gtag) return false;
    window.gtag('event', evento, {
      ...parametros,
      ...crearParametrosEvento(
        new Date(),
        window.location.origin,
        window.location.pathname,
      ),
    });
    return true;
  }

  function registrarVisitaReferida(): void {
    if (
      atribucionEnEstaVisita &&
      !atribucionRegistrada &&
      registrarEventoEmbudo('referral_visit', { source: origenAtribucion })
    ) {
      atribucionRegistrada = true;
    }
  }

  function cambiarConsentimientoAnalitica(event: Event): void {
    const aceptado = (event.currentTarget as HTMLInputElement).checked;
    try {
      guardarConsentimientoAnalitica(window.localStorage, aceptado);
    } catch {
      consentimientoAnalitica = false;
      mensajePrivacidad = 'No se pudo guardar tu preferencia. La analítica permanecerá desactivada.';
      return;
    }

    consentimientoAnalitica = aceptado;
    if (aceptado) {
      iniciarAnaliticaSiConsentida();
      registrarVisitaReferida();
      mensajePrivacidad = esIdGoogleAnalyticsValido(idGoogleAnalytics)
        ? 'Preferencia guardada. Puedes retirar tu consentimiento desmarcando esta opción.'
        : 'Preferencia guardada. Google Analytics no está configurado; no se enviarán eventos.';
    } else {
      window.gtag?.('consent', 'update', { analytics_storage: 'denied' });
      mensajePrivacidad = 'Preferencia guardada. No se enviarán nuevos eventos de analítica.';
    }
  }

  async function cambiarAutorizacionContacto(event: Event): Promise<void> {
    const aceptado = (event.currentTarget as HTMLInputElement).checked;
    const anterior = autorizaContacto;
    autorizaContacto = aceptado;
    actualizandoPreferenciaContacto = true;
    mensajePreferenciaContacto = '';

    try {
      const { error } = await supabase.auth.updateUser({
        data: {
          autoriza_contacto: aceptado,
          fecha_autorizacion_contacto: aceptado ? new Date().toISOString() : null,
        },
      });
      if (error) throw error;
      autorizaContacto = aceptado;
      mensajePreferenciaContacto = aceptado
        ? 'Autorización de contacto guardada.'
        : 'Autorización de contacto retirada.';
    } catch (error) {
      autorizaContacto = anterior;
      mensajePreferenciaContacto = error instanceof Error
        ? `No se pudo actualizar la autorización de contacto: ${error.message}`
        : 'No se pudo actualizar la autorización de contacto.';
    } finally {
      actualizandoPreferenciaContacto = false;
    }
  }

  async function iniciarSesion(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    procesandoAutenticacion = true;
    mensajeInicioSesion = 'Iniciando sesión...';
    errorInicioSesion = false;
    mensajeAutenticacion = '';
    errorAutenticacion = false;

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: correoAcceso.trim(),
        password: contrasenaAcceso,
      });

      if (error) throw error;
      actualizarSesion(data.session);
      contrasenaAcceso = '';
      mensajeInicioSesion = '';
      mensajeAutenticacion = 'Sesión iniciada correctamente.';
    } catch (error) {
      errorInicioSesion = true;
      mensajeInicioSesion = error instanceof Error
        ? explicarErrorAutenticacion(error)
        : 'No se pudo iniciar sesión. Revisa tus credenciales e inténtalo nuevamente.';
    } finally {
      procesandoAutenticacion = false;
    }
  }

  async function crearCuenta(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    procesandoAutenticacion = true;
    mensajeRegistro = 'Creando cuenta...';
    errorRegistro = false;
    mensajeAutenticacion = '';
    errorAutenticacion = false;

    try {
      const { data, error } = await supabase.auth.signUp({
        email: correoRegistro.trim(),
        password: contrasenaRegistro,
        options: {
          data: {
            nombre: nombreRegistro.trim(),
            autoriza_contacto: autorizaContactoRegistro,
            fecha_autorizacion_contacto: autorizaContactoRegistro
              ? new Date().toISOString()
              : null,
            hito3_origen: origenAtribucion,
            hito3_fecha_llegada: fechaLlegadaAtribucion,
          },
          emailRedirectTo: new URL('/', window.location.origin).toString(),
        },
      });
      if (error) throw error;

      contrasenaRegistro = '';
      if (data.session || (data.user?.identities?.length ?? 0) > 0) {
        registrarEventoEmbudo('account_created');
      }
      autorizaContactoRegistro = false;
      if (data.session) {
        actualizarSesion(data.session);
        mensajeRegistro = '';
        mensajeAutenticacion =
          'Cuenta creada y sesión iniciada. Supabase devolvió una sesión activa; este registro no requirió confirmación previa del correo.';
      } else if ((data.user?.identities?.length ?? 0) > 0) {
        mensajeRegistro =
          'Cuenta creada. Confirma tu correo con el enlace que enviamos antes de iniciar sesión. El servicio de correo puede tardar unos minutos.';
      } else {
        mensajeRegistro =
          'No se pudo confirmar la creación de una cuenta. Si el correo es nuevo, revisa tu bandeja; si ya tienes cuenta, inicia sesión o recupera la contraseña.';
      }
    } catch (error) {
      errorRegistro = true;
      mensajeRegistro = error instanceof Error
        ? explicarErrorAutenticacion(error)
        : 'No se pudo crear la cuenta. Revisa los datos e inténtalo nuevamente.';
    } finally {
      procesandoAutenticacion = false;
    }
  }

  async function recuperarContrasena(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    procesandoAutenticacion = true;
    mensajeRecuperacion = 'Solicitando el enlace de recuperación...';
    errorRecuperacion = false;

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        correoRecuperacion.trim(),
        { redirectTo: new URL('/', window.location.origin).toString() },
      );
      if (error) throw error;
      mensajeRecuperacion =
        'Si el correo está registrado y la recuperación está habilitada, recibirás instrucciones.';
    } catch (error) {
      errorRecuperacion = true;
      mensajeRecuperacion = error instanceof Error
        ? explicarErrorAutenticacion(error)
        : 'No se pudo solicitar la recuperación de contraseña.';
    } finally {
      procesandoAutenticacion = false;
    }
  }

  async function actualizarContrasena(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    procesandoAutenticacion = true;
    mensajeAutenticacion = 'Actualizando contraseña...';
    errorAutenticacion = false;

    try {
      const { error } = await supabase.auth.updateUser({ password: contrasenaNueva });
      if (error) throw error;
      contrasenaNueva = '';
      modoRecuperacion = false;
      mensajeAutenticacion = 'Contraseña actualizada correctamente.';
    } catch (error) {
      errorAutenticacion = true;
      mensajeAutenticacion = error instanceof Error
        ? `No se pudo actualizar la contraseña: ${error.message}`
        : 'No se pudo actualizar la contraseña.';
    } finally {
      procesandoAutenticacion = false;
    }
  }

  async function cerrarSesion(): Promise<void> {
    procesandoAutenticacion = true;
    mensajeAutenticacion = 'Cerrando sesión...';
    errorAutenticacion = false;

    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      actualizarSesion(null);
      mensajeAutenticacion = 'Sesión cerrada correctamente.';
    } catch (error) {
      errorAutenticacion = true;
      mensajeAutenticacion = error instanceof Error
        ? explicarErrorAutenticacion(error)
        : 'No se pudo cerrar la sesión. Inténtalo nuevamente.';
    } finally {
      procesandoAutenticacion = false;
    }
  }

  async function cargarSolicitudBarberia(): Promise<void> {
    if (!sesionCorteIdeal.autenticada) {
      solicitudBarberia = null;
      return;
    }
    cargandoSolicitudBarberia = true;
    try {
      solicitudBarberia = await obtenerMiSolicitudBarberia();
    } catch (error) {
      errorSolicitudBarberia = true;
      mensajeSolicitudBarberia = error instanceof Error
        ? `No se pudo consultar la solicitud: ${error.message}`
        : 'No se pudo consultar la solicitud de barbería.';
    } finally {
      cargandoSolicitudBarberia = false;
    }
  }

  async function solicitarBarberia(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    procesandoSolicitudBarberia = true;
    errorSolicitudBarberia = false;
    mensajeSolicitudBarberia = 'Enviando solicitud...';
    try {
      solicitudBarberia = await solicitarAltaBarberia(
        nombreSolicitudBarberia,
        ubicacionSolicitudBarberia,
        descripcionSolicitudBarberia,
      );
      nombreSolicitudBarberia = '';
      ubicacionSolicitudBarberia = '';
      descripcionSolicitudBarberia = '';
      mensajeSolicitudBarberia =
        'Solicitud enviada. Permanece pendiente hasta que un administrador la apruebe.';
    } catch (error) {
      errorSolicitudBarberia = true;
      mensajeSolicitudBarberia = error instanceof Error
        ? `No se pudo enviar la solicitud: ${error.message}`
        : 'No se pudo enviar la solicitud de barbería.';
    } finally {
      procesandoSolicitudBarberia = false;
    }
  }

  onMount(() => {
    sinConexion = !navigator.onLine;
    const parametrosVisita = new URLSearchParams(window.location.search);
    const origenReferido = parametrosVisita.get('ref')?.trim().toLowerCase();
    const referidoConCupon = origenReferido === 'tiktok' || origenReferido === 'prueba';
    atribucionEnEstaVisita = parametrosVisita.has('ref');
    try {
      const atribucion = obtenerAtribucionAdquisicion(
        window.location.search,
        window.localStorage,
      );
      origenAtribucion = atribucion.origen;
      fechaLlegadaAtribucion = atribucion.fechaLlegada;
    } catch {
      fechaLlegadaAtribucion = new Date().toISOString();
    }
    try {
      consentimientoAnalitica = obtenerConsentimientoAnalitica(window.localStorage);
      if (consentimientoAnalitica) {
        iniciarAnaliticaSiConsentida();
        registrarVisitaReferida();
      }
    } catch {
      consentimientoAnalitica = false;
      mensajePrivacidad = 'No se pudo leer la preferencia del navegador. La analítica permanecerá desactivada.';
    }
    try {
      const resultadoCupon = obtenerCuponPromocional(
        window.location.search,
        window.localStorage,
      );
      cuponPromocional = resultadoCupon.codigo;
      if (referidoConCupon && !resultadoCupon.persistido) {
        avisoCuponPromocional =
          'El cupón BIENVENIDA10 está disponible en esta visita, pero el navegador no permitió conservarlo para después.';
      }
    } catch {
      if (referidoConCupon) {
        cuponPromocional = CODIGO_CUPON_BIENVENIDA;
        avisoCuponPromocional =
          'El cupón BIENVENIDA10 está disponible en esta visita, pero el navegador no permitió conservarlo para después.';
      }
    }
    const actualizarRuta = (): void => {
      const ruta = resolverRutaHash(window.location.hash);
      rutaActual = ruta.ruta;
      detalleLocalId = ruta.detalleLocalId;
      requestAnimationFrame(() => {
        if (ruta.detalleLocalId) {
          document.getElementById('detalle-diseno-local')?.scrollIntoView();
        } else {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
      });
    };
    actualizarRuta();
    window.addEventListener('hashchange', actualizarRuta);
    const alRecuperarConexion = (): void => {
      sinConexion = false;
      void restaurarSesion().then(() => {
        const userId = sesionCorteIdeal.userId;
        if (userId && sesionCorteIdeal.rol === 'cliente') {
          void actualizarEstadoSincronizacion(userId);
        }
      });
    };
    const alPerderConexion = (): void => {
      sinConexion = true;
      mensajeSincronizacion = 'Sin conexión. Los diseños guardados en este dispositivo siguen pendientes de sincronización.';
    };
    window.addEventListener('online', alRecuperarConexion);
    window.addEventListener('offline', alPerderConexion);

    void cargarEstilosSupabase();
    void cargarBarberiasSupabase();
    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      queueMicrotask(() => {
        if (event === 'INITIAL_SESSION') return;
        if (event === 'PASSWORD_RECOVERY') modoRecuperacion = true;
        if (event === 'SIGNED_OUT') modoRecuperacion = false;
        actualizarSesion(session);
      });
    });

    void restaurarSesion();

    try {
      diseños = cargarDiseños();
      void verificarMigracionDisenosLocales(diseños).catch(() => {
        errorAlmacenamientoOffline =
          'No se pudo verificar la copia local para uso sin conexión. Los diseños originales se conservaron sin cambios.';
      });
    } catch (error) {
      errorAlmacenamiento = error instanceof Error
        ? `No se pudieron cargar los diseños guardados: ${error.message}`
        : 'No se pudieron cargar los diseños guardados.';
    }

    try {
      const filtroGuardado = localStorage.getItem(claveFiltroDisenosSupabase);
      filtroDisenosSupabase =
        filtroGuardado === 'Borrador' ||
        filtroGuardado === 'Personalizado' ||
        filtroGuardado === 'Finalizado'
          ? filtroGuardado
          : 'Todos';
    } catch (error) {
      errorFiltroDisenosSupabase = error instanceof Error
        ? `No se pudo restaurar el filtro: ${error.message}`
        : 'No se pudo restaurar el filtro.';
    }

    try {
      envios = cargarEnvios();
      const idGuardado = localStorage.getItem('corte-ideal-barberia-seleccionada-v1');
      barberiaSeleccionadaId = barberiasRegistradas.some(
        (barberia) => barberia.idBarberia === idGuardado,
      )
        ? idGuardado
        : null;
      barberiaPanelId = barberiaSeleccionadaId ?? barberiasRegistradas[0]?.idBarberia ?? '';
    } catch (error) {
      errorEnvio = true;
      mensajeEnvio = error instanceof Error
        ? `No se pudieron cargar los envíos locales: ${error.message}`
        : 'No se pudieron cargar los envíos locales.';
    }

    return () => {
      authListener.subscription.unsubscribe();
      window.removeEventListener('hashchange', actualizarRuta);
      window.removeEventListener('online', alRecuperarConexion);
      window.removeEventListener('offline', alPerderConexion);
    };
  });

  function guardarDiseño(
    datos: CaracteristicasDiseño,
    id: string | null,
    finalizar: boolean,
  ): { diseño?: DiseñoCorte; error?: string } {
    if (!datos.cliente.trim() || !datos.nombreDiseño.trim()) {
      return { error: 'El nombre del cliente y el nombre del diseño son obligatorios.' };
    }
    if (finalizar && !estaCompleto(datos)) {
      return { error: 'Completa todas las características antes de finalizar el diseño.' };
    }

    const existente = id ? diseños.find((diseño) => diseño.id === id) : undefined;
    if (id && !existente) {
      return { error: 'No se encontró el diseño que intentas editar.' };
    }
    if (existente?.estado === 'Finalizado') {
      return { error: 'Los diseños finalizados no se pueden modificar.' };
    }

    const ahora = new Date().toISOString();
    const diseñoGuardado: DiseñoCorte = {
      ...datos,
      cliente: datos.cliente.trim(),
      nombreDiseño: datos.nombreDiseño.trim(),
      id: existente?.id ?? crypto.randomUUID(),
      estado: finalizar ? 'Finalizado' : estaCompleto(datos) ? 'Personalizado' : 'Borrador',
      creadoEn: existente?.creadoEn ?? ahora,
      actualizadoEn: ahora,
    };
    const siguientesDiseños = existente
      ? diseños.map((diseño) => diseño.id === existente.id ? diseñoGuardado : diseño)
      : [diseñoGuardado, ...diseños];

    try {
      guardarDiseños(siguientesDiseños);
      diseños = siguientesDiseños;
      registrarEventoEmbudo(finalizar ? 'design_finalized' : 'design_saved', {
        storage_mode: 'local',
      });
      errorAlmacenamiento = '';
      void guardarDisenosLocalesEnIndexedDb(siguientesDiseños).catch(() => {
        errorAlmacenamientoOffline =
          'El diseño se guardó en este dispositivo, pero no se pudo actualizar su copia para uso sin conexión. El original se conservó.';
      });
      return { diseño: diseñoGuardado };
    } catch (error) {
      return {
        error: error instanceof Error
          ? `No se pudo guardar el diseño en este dispositivo: ${error.message}`
          : 'No se pudo guardar el diseño en este dispositivo.',
      };
    }
  }

  function seleccionarParaEditar(diseño: DiseñoCorte): void {
    if (diseño.estado !== 'Finalizado') {
      disenoSupabaseSeleccionado = null;
      diseñoSeleccionado = diseño;
    }
  }

  function seleccionarDisenoSupabase(diseno: DisenoCorteSupabase): void {
    if (sesionCorteIdeal.rol === 'cliente' && diseno.estado_diseno !== 'Finalizado') {
      diseñoSeleccionado = null;
      disenoSupabaseSeleccionado = diseno;
      window.location.hash = '#formulario';
    }
  }

  function crearNuevoDiseño(): void {
    diseñoSeleccionado = null;
    disenoSupabaseSeleccionado = null;
    versionFormulario += 1;
  }

  function seleccionarBarberia(barberia: Barberia): void {
    try {
      localStorage.setItem('corte-ideal-barberia-seleccionada-v1', barberia.idBarberia);
      barberiaSeleccionadaId = barberia.idBarberia;
      barberiaPanelId = barberia.idBarberia;
      mensajeBarberia = `Barbería seleccionada: ${barberia.nombre}.`;
    } catch (error) {
      mensajeBarberia = error instanceof Error
        ? `No se pudo guardar la selección: ${error.message}`
        : 'No se pudo guardar la selección de barbería.';
    }
  }

  function seleccionarBarberiaSupabase(barberia: BarberiaSupabase): void {
    barberiaRemotaSeleccionada = barberia.id_barberia;
    envioRemotoError = false;
    envioRemotoMensaje = `Barbería seleccionada: ${barberia.nombre}. Elige un diseño finalizado para continuar.`;
    window.location.hash = '#envio';
  }

  function confirmarEnvio(): void {
    errorEnvio = true;
    mensajeEnvio = '';

    const diseño = diseños.find((item) => item.id === diseñoParaEnviarId);
    if (!diseño || diseño.estado !== 'Finalizado' || !diseño.cliente.trim()) {
      mensajeEnvio = 'Selecciona un diseño finalizado que tenga un cliente asociado.';
      return;
    }

    const barberia = barberiasRegistradas.find(
      (item) => item.idBarberia === barberiaSeleccionadaId,
    );
    if (!barberia) {
      mensajeEnvio = 'Selecciona una barbería registrada antes de confirmar el envío.';
      return;
    }

    const envio: EnvioDiseño = {
      idEnvio: crypto.randomUUID(),
      idDiseño: diseño.id,
      idBarberia: barberia.idBarberia,
      fechaEnvio: new Date().toISOString(),
      estadoEnvio: 'Recibido',
      respuesta: '',
      copiaDiseño: {
        cliente: diseño.cliente,
        nombreDiseño: diseño.nombreDiseño,
        estiloBase: diseño.estiloBase,
        tipoDegradado: diseño.tipoDegradado,
        longitudSuperior: diseño.longitudSuperior,
        textura: diseño.textura,
        diseñoLateral: diseño.diseñoLateral,
        terminacionNuca: diseño.terminacionNuca,
        estiloBarba: diseño.estiloBarba,
        observaciones: diseño.observaciones,
      },
    };

    const siguientesEnvios = [envio, ...envios];
    try {
      guardarEnvios(siguientesEnvios);
      envios = siguientesEnvios;
      registrarEventoEmbudo('submission_created', {
        status: 'Recibido',
        storage_mode: 'local',
      });
      barberiaPanelId = barberia.idBarberia;
      mensajeEnvio = 'Tu diseño quedó registrado en este navegador. No se ha enviado por Internet a la barbería.';
      errorEnvio = false;
    } catch (error) {
      mensajeEnvio = error instanceof Error
        ? `No se pudo guardar el envío en este navegador: ${error.message}`
        : 'No se pudo guardar el envío en este navegador.';
    }
  }

  async function confirmarEnvioRemoto(): Promise<void> {
    if (procesandoEnvioRemoto) return;
    envioRemotoError = false;
    envioRemotoMensaje = '';

    if (sesionCorteIdeal.rol !== 'cliente') {
      envioRemotoError = true;
      envioRemotoMensaje = 'Inicia sesión con una cuenta cliente para enviar un diseño.';
      return;
    }

    const diseno = disenosSupabase.find(
      (item) => item.id_diseno === disenoRemotoParaEnviar,
    );
    if (!diseno || diseno.estado_diseno !== 'Finalizado') {
      envioRemotoError = true;
      envioRemotoMensaje = 'Selecciona un diseño finalizado de tu cuenta.';
      return;
    }
    if (!barberiasSupabase.some(
      (barberia) => barberia.id_barberia === barberiaRemotaSeleccionada,
    )) {
      envioRemotoError = true;
      envioRemotoMensaje = 'Selecciona una barbería del catálogo.';
      return;
    }

    procesandoEnvioRemoto = true;
    try {
      const envio = await enviarDisenoABarberia(
        diseno.id_diseno,
        barberiaRemotaSeleccionada,
      );
      enviosClienteSupabase = await obtenerEnviosCliente();
      registrarEventoEmbudo('submission_created', { status: envio.estado_envio });
      envioRemotoMensaje = envio.estado_envio === 'Recibido'
        ? 'Diseño enviado a la barbería. La solicitud está pendiente de respuesta.'
        : `El envío ya existía y conserva el estado ${envio.estado_envio}.`;
    } catch (error) {
      envioRemotoError = true;
      envioRemotoMensaje = error instanceof Error
        ? `No se pudo enviar el diseño: ${error.message}`
        : 'No se pudo enviar el diseño a la barbería.';
    } finally {
      procesandoEnvioRemoto = false;
    }
  }

  async function responderEnvioRemoto(
    envio: EnvioBarberia,
    decision: Extract<EstadoEnvio, 'Aceptado' | 'Rechazado'>,
  ): Promise<void> {
    if (envioEnProceso) return;
    envioEnProceso = envio.id_envio;
    errorEnviosSupabase = '';

    try {
      await responderEnvioBarberia(envio.id_envio, decision);
      registrarEventoEmbudo('submission_decision', { decision: decision.toLowerCase() });
      if (sesionCorteIdeal.userId) {
        enviosBarberiaSupabase = await obtenerEnviosBarberia();
      }
    } catch (error) {
      errorEnviosSupabase = 'No se pudo responder el envío. Revisa tu conexión e inténtalo de nuevo.';
    } finally {
      envioEnProceso = null;
    }
  }

  async function confirmarPagoRemoto(
    envio: EnvioDiseno,
    detalle: PagoCompletadoDetail,
  ): Promise<EnvioDiseno> {
    const userId = sesionCorteIdeal.userId;
    if (!userId || sesionCorteIdeal.rol !== 'cliente') {
      throw new Error('Inicia sesión con una cuenta cliente para confirmar el pago.');
    }
    await verificarConexionRemotaParaPago(userId);
    if (
      detalle.pedido !== envio.id_envio ||
      envio.estado_envio !== 'Aceptado' ||
      envio.estado_pago !== 'Pendiente' ||
      envio.costo_servicio === null ||
      envio.costo_servicio <= 0 ||
      detalle.moneda !== 'USD' ||
      !Number.isFinite(detalle.monto) ||
      detalle.monto <= 0
    ) {
      throw new Error('El envío ya no reúne las condiciones para esta simulación.');
    }

    const confirmado = await confirmarPagoSimulado(
      envio.id_envio,
      detalle.referencia,
      detalle.cupon,
    );
    if (sesionCorteIdeal.userId !== userId || sesionCorteIdeal.rol !== 'cliente') {
      throw new Error('La sesión cambió durante la confirmación; vuelve a cargar tus envíos.');
    }
    if (
      confirmado.estado_pago !== 'Pagado' ||
      confirmado.referencia_pago !== detalle.referencia ||
      confirmado.monto_pagado === null
    ) {
      throw new Error('La respuesta de Supabase no confirmó el pago de este envío.');
    }
    registrarEventoEmbudo('simulated_payment_confirmed', {
      coupon_applied: confirmado.cupon_aplicado !== null,
    });
    return confirmado;
  }

  async function verificarConexionRemotaParaPago(userId: string): Promise<void> {
    if (!navigator.onLine || sinConexion) {
      throw new Error('Se requiere conexión a Internet para pagar.');
    }

    const { data, error } = await supabase.auth.getUser();
    if (error) {
      if (esErrorDeRed(error)) sinConexion = true;
      throw new Error(
        esErrorDeRed(error)
          ? 'No se pudo validar la conexión con Supabase.'
          : `No se pudo validar la sesión: ${error.message}`,
      );
    }
    if (data.user?.id !== userId || sesionCorteIdeal.userId !== userId) {
      throw new Error('La sesión cliente expiró o cambió. Inicia sesión nuevamente.');
    }
  }

  function reflejarPagoConfirmado(envio: EnvioDiseno): void {
    if (
      sesionCorteIdeal.rol !== 'cliente' ||
      !enviosClienteSupabase.some((actual) => actual.id_envio === envio.id_envio)
    ) return;
    enviosClienteSupabase = enviosClienteSupabase.map((actual) =>
      actual.id_envio === envio.id_envio ? envio : actual,
    );
  }

  function claseEstado(estado: EstadoDiseño): string {
    if (estado === 'Finalizado') return 'estado-finalizado';
    if (estado === 'Personalizado') return 'estado-personalizado';
    return 'estado-borrador';
  }
</script>

<div class="lamina">
  <header class="cabecera">
    <div class="marca">
      <p class="marca-nombre"><strong>Corte Ideal</strong></p>
      <p class="marca-local">Diseña tu propio estilo</p>
    </div>

    <nav class="menu" aria-label="Navegación principal">
      <ul>
        <li><a href="#inicio" aria-current={rutaActual === 'inicio' ? 'page' : undefined}>Inicio</a></li>
        <li><a href="#disenos" aria-current={rutaActual === 'disenos' ? 'page' : undefined}>Mis diseños</a></li>
        <li><a href="#formulario" aria-current={rutaActual === 'formulario' ? 'page' : undefined}>Personalizar corte</a></li>
        <li><a href="#barberias" aria-current={rutaActual === 'barberias' ? 'page' : undefined}>Barberías</a></li>
        <li><a href="#envio" aria-current={rutaActual === 'envio' ? 'page' : undefined}>Enviar diseño</a></li>
        <li><a href="#panel-barberia" aria-current={rutaActual === 'panel-barberia' ? 'page' : undefined}>Panel de barbería</a></li>
        <li><a href="#acceso" aria-current={rutaActual === 'acceso' ? 'page' : undefined}>Mi cuenta</a></li>
        <li><a href="#aviso-privacidad" aria-current={rutaActual === 'aviso-privacidad' ? 'page' : undefined}>Aviso de privacidad</a></li>
      </ul>
    </nav>

    <a class="accion-principal" href="#formulario" onclick={crearNuevoDiseño}>Crear diseño</a>
  </header>

  <main class="contenido" id="contenido">
    <section class="vista-inicio" hidden={rutaActual !== 'inicio'}>
      <Inicio />
      {#if cuponPromocional}
        <p role="status" aria-live="polite" data-cupon={cuponPromocional}>
          Cupón promocional BIENVENIDA10 disponible: 10 % de descuento en un envío aceptado con costo mayor que cero.
        </p>
      {/if}
      {#if avisoCuponPromocional}
        <p role="status" aria-live="polite">{avisoCuponPromocional}</p>
      {/if}
      <a class="accion-principal" href="#formulario" onclick={crearNuevoDiseño}>Crear diseño</a>
    </section>

    <div class="avisos-operacion" hidden={rutaActual !== 'formulario' && rutaActual !== 'disenos'}>
      {#if sinConexion}
        <p class="mensaje-error" role="status" aria-live="polite">
          Sin conexión. Los cambios guardados en este dispositivo siguen pendientes de sincronización.
        </p>
      {/if}
      {#if avisoDatosAlmacenados}
        <p class="mensaje-error" role="status">{avisoDatosAlmacenados}</p>
      {/if}

      {#if mensajeSincronizacion}
        <p class={errorSincronizacion ? 'mensaje-error' : ''} role={errorSincronizacion ? 'alert' : 'status'} aria-live={errorSincronizacion ? 'assertive' : 'polite'}>
          {mensajeSincronizacion}
        </p>
      {/if}
      {#if errorAlmacenamientoOffline}
        <p class="mensaje-error" role="alert">{errorAlmacenamientoOffline}</p>
      {/if}

      {#if errorAlmacenamiento}
        <p class="mensaje-error" role="alert">{errorAlmacenamiento}</p>
      {/if}
    </div>

    <div hidden={rutaActual !== 'formulario'}>
      <Formulario
        diseñoSeleccionado={diseñoSeleccionado}
        disenoSupabaseSeleccionado={disenoSupabaseSeleccionado}
        nombreClienteAutenticado={sesionCorteIdeal.nombre}
        propietarioBorradorOffline={propietarioBorradorOffline}
        puedeGuardarSupabase={sesionCorteIdeal.rol === 'cliente' && !sesionCorteIdeal.cargandoPerfil}
        puedeUsarAsistente={sesionCorteIdeal.rol === 'cliente' && !sesionCorteIdeal.cargandoPerfil && !sesionSinValidarOffline}
        asistenteConConexion={!sinConexion && navigator.onLine}
        versionFormulario={versionFormulario}
        estilosBaseDisponibles={estilosBaseDisponibles}
        cargandoEstilos={cargandoEstilos}
        errorEstilos={errorEstilos}
        onGuardar={guardarDiseño}
        onGuardarSupabase={guardarDisenoSupabase}
      />
    </div>

    <section id="acceso" class="tarjeta formulario-diseno" aria-labelledby="titulo-acceso" hidden={rutaActual !== 'acceso'}>
      <p class="etiqueta">CUENTA</p>
      <h2 id="titulo-acceso">
        {sesionCorteIdeal.autenticada
          ? sesionSinValidarOffline
            ? 'Sesión almacenada sin validar'
            : 'Sesión activa'
          : 'Acceso de cliente o barbería'}
      </h2>
      {#if sesionCorteIdeal.cargando}
        <p role="status">Comprobando sesión...</p>
      {:else if sesionCorteIdeal.autenticada}
        {#if sesionSinValidarOffline}
          <p>
            La sesión guardada para {sesionCorteIdeal.correo} no pudo validarse sin conexión.
            La copia local se limita a este perfil; para sincronizar, vuelve a conectar y valida la sesión.
          </p>
        {:else}
          <p>Sesión iniciada como {sesionCorteIdeal.correo}.</p>
        {/if}
        {#if modoRecuperacion}
          <h3>Establecer nueva contraseña</h3>
          <form onsubmit={actualizarContrasena}>
            <div class="campo-formulario">
              <label for="contrasena-nueva">Nueva contraseña</label>
              <input
                id="contrasena-nueva"
                name="new-password"
                type="password"
                autocomplete="new-password"
                required
                bind:value={contrasenaNueva}
              />
            </div>
            <button type="submit" disabled={procesandoAutenticacion}>
              {procesandoAutenticacion ? 'Actualizando...' : 'Actualizar contraseña'}
            </button>
          </form>
        {/if}
        {#if sesionCorteIdeal.cargandoPerfil}
          <p role="status">Comprobando perfil y permisos...</p>
        {:else if sesionCorteIdeal.errorPerfil}
          <p class="mensaje-error" role="alert">{sesionCorteIdeal.errorPerfil}</p>
        {:else}
          <p>Perfil: {sesionCorteIdeal.nombre} ({sesionCorteIdeal.rol}).</p>
        {/if}
        {#if sesionCorteIdeal.rol !== 'barberia'}
          <h3>Solicitar registro de barbería</h3>
          <p>
            Esta solicitud no concede el rol de barbería. Un administrador debe aprobarla y vincularla manualmente.
          </p>
          {#if cargandoSolicitudBarberia}
            <p role="status" aria-live="polite">Consultando solicitud...</p>
          {:else if solicitudBarberia}
            <p role="status" aria-live="polite">
              Solicitud para <strong>{solicitudBarberia.nombre}</strong>: {solicitudBarberia.estado}.
            </p>
          {:else}
            <form onsubmit={solicitarBarberia}>
              <div class="campo-formulario">
                <label for="nombre-solicitud-barberia">Nombre de la barbería</label>
                <input
                  id="nombre-solicitud-barberia"
                  name="shop-name"
                  type="text"
                  required
                  minlength="2"
                  maxlength="120"
                  bind:value={nombreSolicitudBarberia}
                />
              </div>
              <div class="campo-formulario">
                <label for="ubicacion-solicitud-barberia">Ubicación</label>
                <input
                  id="ubicacion-solicitud-barberia"
                  name="shop-location"
                  type="text"
                  required
                  minlength="2"
                  maxlength="160"
                  bind:value={ubicacionSolicitudBarberia}
                />
              </div>
              <div class="campo-formulario">
                <label for="descripcion-solicitud-barberia">Descripción</label>
                <textarea
                  id="descripcion-solicitud-barberia"
                  name="shop-description"
                  required
                  minlength="10"
                  maxlength="1000"
                  bind:value={descripcionSolicitudBarberia}
                ></textarea>
              </div>
              <button type="submit" disabled={procesandoSolicitudBarberia}>
                {procesandoSolicitudBarberia ? 'Enviando...' : 'Solicitar registro'}
              </button>
            </form>
          {/if}
          {#if mensajeSolicitudBarberia}
            <p
              class={errorSolicitudBarberia ? 'mensaje-error' : ''}
              role={errorSolicitudBarberia ? 'alert' : 'status'}
              aria-live={errorSolicitudBarberia ? 'assertive' : 'polite'}
            >
              {mensajeSolicitudBarberia}
            </p>
          {/if}
        {/if}
        <div class="preferencia-privacidad">
          <label for="autoriza-contacto">
            <input
              id="autoriza-contacto"
              type="checkbox"
              checked={autorizaContacto}
              onchange={cambiarAutorizacionContacto}
              disabled={actualizandoPreferenciaContacto}
            />
            Autorizo que el equipo de Corte Ideal me contacte sobre mi cuenta y el uso de la aplicación.
          </label>
          <p>Es opcional y puedes retirarlo aquí en cualquier momento.</p>
          {#if mensajePreferenciaContacto}
            <p role="status">{mensajePreferenciaContacto}</p>
          {/if}
        </div>
        <button
          class="accion-seleccion"
          type="button"
          onclick={cerrarSesion}
          disabled={procesandoAutenticacion}
        >
          {procesandoAutenticacion ? 'Cerrando sesión...' : 'Cerrar sesión'}
        </button>
      {:else}
        <h3>Iniciar sesión</h3>
        <form onsubmit={iniciarSesion}>
          <div class="campo-formulario">
            <label for="correo-acceso">Correo electrónico</label>
            <input
              id="correo-acceso"
              name="email"
              type="email"
              autocomplete="username"
              required
              bind:value={correoAcceso}
            />
          </div>
          <div class="campo-formulario">
            <label for="contrasena-acceso">Contraseña</label>
            <input
              id="contrasena-acceso"
              name="password"
              type="password"
              autocomplete="current-password"
              required
              bind:value={contrasenaAcceso}
            />
          </div>
          <button type="submit" disabled={procesandoAutenticacion}>
            {procesandoAutenticacion ? 'Iniciando sesión...' : 'Iniciar sesión'}
          </button>
        </form>
        {#if mensajeInicioSesion}
          <p
            class={errorInicioSesion ? 'mensaje-error' : ''}
            role={errorInicioSesion ? 'alert' : 'status'}
            aria-live={errorInicioSesion ? 'assertive' : 'polite'}
          >
            {mensajeInicioSesion}
          </p>
        {/if}

        <h3>Crear cuenta de cliente</h3>
        <p>Las cuentas de barbería se asignan por administración; el registro no concede ese rol.</p>
        <p>
          La cuenta requiere confirmación por correo. Usa una dirección a la que tengas acceso y sigue
          el enlace recibido para iniciar sesión.
        </p>
        <form onsubmit={crearCuenta}>
          <div class="campo-formulario">
            <label for="nombre-registro">Nombre</label>
            <input id="nombre-registro" name="name" autocomplete="name" required bind:value={nombreRegistro} />
          </div>
          <div class="campo-formulario">
            <label for="correo-registro">Correo electrónico</label>
            <input id="correo-registro" name="email" type="email" autocomplete="email" required bind:value={correoRegistro} />
          </div>
          <div class="campo-formulario">
            <label for="contrasena-registro">Contraseña</label>
            <input id="contrasena-registro" name="new-password" type="password" autocomplete="new-password" required bind:value={contrasenaRegistro} />
          </div>
          <div class="preferencia-privacidad">
            <label for="autoriza-contacto-registro">
              <input
                id="autoriza-contacto-registro"
                type="checkbox"
                bind:checked={autorizaContactoRegistro}
              />
              Autorizo que el equipo de Corte Ideal me contacte sobre mi cuenta y el uso de la aplicación (opcional).
            </label>
          </div>
          <p>
            Revisa el <a href="#aviso-privacidad">aviso de privacidad</a> antes de registrarte.
          </p>
          <button type="submit" disabled={procesandoAutenticacion}>
            {procesandoAutenticacion ? 'Creando cuenta...' : 'Crear cuenta'}
          </button>
        </form>
        {#if mensajeRegistro}
          <p
            class={errorRegistro ? 'mensaje-error' : ''}
            role={errorRegistro ? 'alert' : 'status'}
            aria-live={errorRegistro ? 'assertive' : 'polite'}
          >
            {mensajeRegistro}
          </p>
        {/if}

        <h3>Recuperar contraseña</h3>
        <form onsubmit={recuperarContrasena}>
          <div class="campo-formulario">
            <label for="correo-recuperacion">Correo electrónico</label>
            <input id="correo-recuperacion" name="email" type="email" autocomplete="email" required bind:value={correoRecuperacion} />
          </div>
          <button type="submit" disabled={procesandoAutenticacion}>
            {procesandoAutenticacion ? 'Enviando...' : 'Solicitar recuperación'}
          </button>
        </form>
        {#if mensajeRecuperacion}
          <p
            class={errorRecuperacion ? 'mensaje-error' : ''}
            role={errorRecuperacion ? 'alert' : 'status'}
            aria-live={errorRecuperacion ? 'assertive' : 'polite'}
          >
            {mensajeRecuperacion}
          </p>
        {/if}
      {/if}
      {#if mensajeAutenticacion}
        <p
          class={errorAutenticacion ? 'mensaje-error' : ''}
          role={errorAutenticacion ? 'alert' : 'status'}
          aria-live={errorAutenticacion ? 'assertive' : 'polite'}
        >
          {mensajeAutenticacion}
        </p>
      {/if}
    </section>

    {#if !sesionCorteIdeal.cargando && sesionCorteIdeal.autenticada}
      <section id="disenos-supabase" class="tarjeta" aria-labelledby="titulo-disenos-supabase" hidden={rutaActual !== 'disenos'}>
        <div class="cabecera-seccion">
          <div>
            <p class="etiqueta">TUS DISEÑOS Y CAMBIOS PENDIENTES</p>
            <h2 id="titulo-disenos-supabase">
              {sesionCorteIdeal.rol === 'barberia' ? 'Diseños enviados a la barbería' : 'Mis diseños guardados'}
            </h2>
          </div>
          {#if sesionCorteIdeal.rol === 'cliente'}
            <button
              class="accion-seleccion"
              type="button"
              disabled={sincronizandoOffline || operacionesOffline.length === 0}
              onclick={() => sesionCorteIdeal.userId && actualizarEstadoSincronizacion(sesionCorteIdeal.userId)}
            >
              {sincronizandoOffline ? 'Sincronizando...' : 'Reintentar sincronización'}
            </button>
          {/if}
        </div>

        <div class="campo-formulario">
          <label for="filtro-disenos-supabase">Filtrar diseños por estado</label>
          <select
            id="filtro-disenos-supabase"
            value={filtroDisenosSupabase}
            onchange={(event) => cambiarFiltroDisenosSupabase(event.currentTarget.value)}
          >
            <option value="Todos">Todos</option>
            <option value="Borrador">Borrador</option>
            <option value="Personalizado">Personalizado</option>
            <option value="Finalizado">Finalizado</option>
          </select>
        </div>
        {#if errorFiltroDisenosSupabase}
          <p class="mensaje-error" role="alert">{errorFiltroDisenosSupabase}</p>
        {/if}

        {#if cargandoDisenosSupabase}
          <p role="status">Cargando tus diseños...</p>
        {:else if errorDisenosSupabase}
          <p class="mensaje-error" role="alert">{errorDisenosSupabase}</p>
        {:else if disenosSupabase.length === 0}
          <p role="status">Todavía no hay diseños guardados en esta cuenta.</p>
        {:else if disenosSupabaseFiltrados.length === 0}
          <p role="status">Ningún diseño coincide con el estado seleccionado.</p>
        {:else}
          <div class="tabla-scroll">
            <table>
              <caption>Tus diseños guardados y el estado de sincronización</caption>
              <thead>
                <tr>
                  <th scope="col">Diseño</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Guardado</th>
                  <th scope="col">Creado</th>
                  <th scope="col">Acción</th>
                </tr>
              </thead>
              <tbody>
                {#each disenosSupabaseFiltrados as diseno (diseno.id_diseno)}
                  <tr>
                    <td data-label="Diseño">{diseno.nombre_diseno}</td>
                    <td data-label="Estado">
                      <span class={`estado ${claseEstado(diseno.estado_diseno)}`}>{diseno.estado_diseno}</span>
                    </td>
                    <td data-label="Guardado">{estadoSincronizacionDiseno(diseno.id_diseno)}</td>
                    <td data-label="Creado">{new Date(diseno.creado_en).toLocaleString()}</td>
                    <td data-label="Acción">
                      {#if sesionCorteIdeal.rol === 'cliente' && diseno.estado_diseno !== 'Finalizado'}
                        <button
                          class="accion-seleccion"
                          type="button"
                          onclick={() => seleccionarDisenoSupabase(diseno)}
                        >
                          Editar
                        </button>
                      {/if}
                      <button
                        class="accion-seleccion"
                        type="button"
                        aria-pressed={idDisenoSeleccionado === diseno.id_diseno}
                        disabled={cargandoDetalle}
                        onclick={() => verDetalleDiseno(diseno.id_diseno)}
                      >
                        {idDisenoSeleccionado === diseno.id_diseno && cargandoDetalle
                          ? 'Cargando detalle...'
                          : 'Ver detalle'}
                      </button>
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {/if}

        {#if sesionCorteIdeal.rol === 'cliente' && operacionesOffline.length > 0}
          <section aria-labelledby="titulo-cola-offline">
            <h3 id="titulo-cola-offline">Cambios locales</h3>
            <p>
              La copia de este dispositivo se conserva hasta que los cambios se sincronicen.
              Los pagos y las acciones de barbería no se realizan sin conexión.
            </p>
            <ul>
              {#each operacionesOffline as operacion (operacion.idOperacion)}
                <li>
                  <strong>{operacion.datos.nombre_diseno}</strong> — {operacion.estado === 'conflicto'
                    ? 'Conflicto'
                    : operacion.estado === 'resuelto'
                      ? 'Conflicto resuelto; copia local conservada'
                      : operacion.estado === 'error'
                        ? 'Error de sincronización'
                        : 'Pendiente de sincronización'}
                  {#if operacion.mensajeError}
                    <p role={operacion.estado === 'conflicto' || operacion.estado === 'error' ? 'alert' : 'status'}>
                      {operacion.mensajeError}
                    </p>
                  {/if}
                  {#if operacion.estado === 'error'}
                    <button
                      class="accion-seleccion"
                      type="button"
                      disabled={sincronizandoOffline}
                      onclick={() => reintentarOperacionPendiente(operacion)}
                    >
                      Reintentar esta operación
                    </button>
                  {:else if operacion.estado === 'conflicto'}
                    {#if !operacion.disenoRemoto}
                      <button
                        class="accion-seleccion"
                        type="button"
                        onclick={() => recargarVersionRemota(operacion)}
                      >
                        Cargar versión remota
                      </button>
                    {:else if operacion.disenoRemoto.estado_diseno !== 'Finalizado'}
                      <p>
                        Versión remota: {operacion.disenoRemoto.estado_diseno},
                        actualizada {new Date(operacion.disenoRemoto.actualizado_en).toLocaleString()}.
                        Reaplicar conserva la copia anterior y crea una operación nueva condicionada a esta versión.
                      </p>
                      <button
                        class="accion-seleccion"
                        type="button"
                        onclick={() => reaplicarTrabajoLocal(operacion)}
                      >
                        Reaplicar mi copia local sobre la versión remota
                      </button>
                    {:else}
                      <p>
                        La versión remota está Finalizada. No se puede sobrescribir ni reabrir; la copia local permanece conservada.
                      </p>
                    {/if}
                  {/if}
                </li>
              {/each}
            </ul>
          </section>
        {/if}

        {#if errorDetalle}
          <p class="mensaje-error" role="alert">{errorDetalle}</p>
        {:else if cargandoDetalle}
          <p role="status">Cargando los detalles del diseño...</p>
        {:else if idDisenoSeleccionado && !detalleDiseno}
          <p role="status">El diseño seleccionado ya no está disponible para esta cuenta.</p>
        {:else if detalleDiseno}
          <article class="tarjeta" aria-labelledby="titulo-registro-relacionado">
            <p class="etiqueta">DETALLE RELACIONADO</p>
            <h2 id="titulo-registro-relacionado">{detalleDiseno.nombre_diseno}</h2>
            <p><strong>Estado:</strong> {detalleDiseno.estado_diseno}</p>
            <p><strong>Estilo base:</strong> {detalleDiseno.estilos_base?.nombre ?? 'Sin estilo relacionado'}</p>
            {#if detalleDiseno.estilos_base}
              <p><strong>Descripción del estilo:</strong> {detalleDiseno.estilos_base.descripcion}</p>
            {/if}
            <p><strong>Degradado:</strong> {detalleDiseno.tipo_degradado ?? 'No especificado'}</p>
            <p><strong>Longitud superior:</strong> {detalleDiseno.longitud_superior ?? 'No especificada'}</p>
            <p><strong>Textura:</strong> {detalleDiseno.textura ?? 'No especificada'}</p>
            <p><strong>Diseño lateral:</strong> {detalleDiseno.diseno_lateral ?? 'No especificado'}</p>
            <p><strong>Terminación de nuca:</strong> {detalleDiseno.terminacion_nuca ?? 'No especificada'}</p>
            <p><strong>Estilo de barba:</strong> {detalleDiseno.estilo_barba ?? 'No especificado'}</p>
            <p><strong>Observaciones:</strong> {detalleDiseno.observaciones ?? 'Sin observaciones'}</p>
          </article>
        {/if}
      </section>
    {/if}

    <section id="barberias" class="tarjeta" aria-labelledby="titulo-barberias" hidden={rutaActual !== 'barberias'}>
      <div class="cabecera-seccion">
        <div>
          <p class="etiqueta">BARBERÍAS</p>
          <h2 id="titulo-barberias">Barberías disponibles</h2>
        </div>
        <span class="estado-diseño">{barberiasSupabase.length} barberías</span>
      </div>
      {#if errorBarberiasSupabase}
        <p class="mensaje-error" role="alert">{errorBarberiasSupabase}</p>
      {:else if barberiasSupabase.length === 0}
        <p role="status">No hay barberías remotas disponibles para seleccionar.</p>
      {:else}
        <div class="tabla-scroll">
          <table>
            <caption>Barberías disponibles en el catálogo</caption>
            <thead>
              <tr>
                <th scope="col">Barbería</th>
                <th scope="col">Ubicación</th>
                <th scope="col">Descripción</th>
                <th scope="col">Acción</th>
              </tr>
            </thead>
            <tbody>
              {#each barberiasSupabase as barberia (barberia.id_barberia)}
                <tr>
                  <td data-label="Barbería">{barberia.nombre}</td>
                  <td data-label="Ubicación">{barberia.ubicacion}</td>
                  <td data-label="Descripción">{barberia.descripcion}</td>
                  <td data-label="Acción">
                    <button
                      class="accion-seleccion"
                      type="button"
                      aria-pressed={barberiaRemotaSeleccionada === barberia.id_barberia}
                      onclick={() => seleccionarBarberiaSupabase(barberia)}
                    >
                      {barberiaRemotaSeleccionada === barberia.id_barberia ? 'Seleccionada' : 'Seleccionar'}
                    </button>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    <section id="envio" class="tarjeta" aria-labelledby="titulo-envio" hidden={rutaActual !== 'envio'}>
      <div class="cabecera-seccion">
        <div>
          <p class="etiqueta">COMPARTIR TU DISEÑO</p>
          <h2 id="titulo-envio">Revisar y enviar</h2>
        </div>
      </div>

      {#if envioRemotoMensaje}
        <p class={envioRemotoError ? 'mensaje-error' : ''} role={envioRemotoError ? 'alert' : 'status'}>
          {envioRemotoMensaje}
        </p>
      {/if}
      {#if sesionCorteIdeal.rol === 'cliente'}
        <h3>Enviar diseño a una barbería</h3>
        <ol aria-label="Pasos para enviar un diseño">
          <li>Selecciona un diseño que esté finalizado.</li>
          <li>Elige la barbería que recibirá la solicitud.</li>
          <li>Envía el diseño y revisa aquí el estado y la respuesta.</li>
        </ol>
        <div class="campo-formulario">
          <label for="diseno-remoto-para-enviar">Diseño finalizado de tu cuenta</label>
          <select id="diseno-remoto-para-enviar" bind:value={disenoRemotoParaEnviar}>
            <option value="">Selecciona un diseño finalizado</option>
            {#each disenosSupabase.filter((diseno) => diseno.estado_diseno === 'Finalizado') as diseno (diseno.id_diseno)}
              <option value={diseno.id_diseno}>{diseno.nombre_diseno}</option>
            {/each}
          </select>
        </div>
        <div class="campo-formulario">
          <label for="barberia-remota-para-envio">Seleccionar barbería</label>
          <select id="barberia-remota-para-envio" bind:value={barberiaRemotaSeleccionada}>
            <option value="">Selecciona una barbería</option>
            {#each barberiasSupabase as barberia (barberia.id_barberia)}
              <option value={barberia.id_barberia}>{barberia.nombre} — {barberia.ubicacion}</option>
            {/each}
          </select>
        </div>
        <button
          class="accion-seleccion"
          type="button"
          disabled={procesandoEnvioRemoto}
          onclick={confirmarEnvioRemoto}
        >
          {procesandoEnvioRemoto ? 'Enviando...' : 'Enviar a barbería'}
        </button>
        <h3>Estado de tus envíos</h3>
        {#if cargandoEnviosSupabase}
          <p role="status">Cargando tus envíos...</p>
        {:else if errorEnviosSupabase}
          <p class="mensaje-error" role="alert">{errorEnviosSupabase}</p>
        {:else if enviosClienteSupabase.length === 0}
          <p role="status">Todavía no hay envíos remotos asociados a tu cuenta.</p>
        {:else}
          {#each enviosClienteSupabase as envio (envio.id_envio)}
            {@const disenoEnviado = disenosSupabase.find((diseno) => diseno.id_diseno === envio.id_diseno)}
            {@const barberiaEnviada = barberiasSupabase.find((barberia) => barberia.id_barberia === envio.id_barberia)}
            <article class="tarjeta" aria-labelledby={`envio-remoto-${envio.id_envio}`}>
              <h3 id={`envio-remoto-${envio.id_envio}`}>{disenoEnviado?.nombre_diseno ?? 'Diseño enviado'}</h3>
              <p><strong>Barbería:</strong> {barberiaEnviada?.nombre ?? 'No disponible'}</p>
              <p><strong>Estado del envío:</strong> {envio.estado_envio}</p>
              <p><strong>Respuesta:</strong> {envio.respuesta ?? 'Pendiente de respuesta'}</p>
              {#if envio.costo_servicio !== null}
                <p><strong>Costo del servicio:</strong> ${envio.costo_servicio.toFixed(2)} USD</p>
              {/if}
              <p><strong>Estado del pago:</strong> {envio.estado_pago}</p>
              {#if envio.estado_pago === 'Pagado'}
                <p><strong>Monto confirmado:</strong> ${envio.monto_pagado?.toFixed(2) ?? 'No disponible'} USD</p>
                {#if envio.cupon_aplicado}
                  <p><strong>Cupón aplicado:</strong> {envio.cupon_aplicado}</p>
                {/if}
                <p><strong>Referencia de simulación:</strong> {envio.referencia_pago ?? 'No disponible'}</p>
              {:else if envio.estado_envio === 'Aceptado' && envio.costo_servicio !== null && envio.costo_servicio > 0 && !sinConexion && navigator.onLine}
                <Pago
                  monto={envio.costo_servicio}
                  pedido={envio.id_envio}
                  cupon={cuponPromocional}
                  onVerificarConexion={() => {
                    const userId = sesionCorteIdeal.userId;
                    if (!userId) throw new Error('Inicia sesión con una cuenta cliente para pagar.');
                    return verificarConexionRemotaParaPago(userId);
                  }}
                  onPagoCompletado={(detalle) => confirmarPagoRemoto(envio, detalle)}
                  onPagoConfirmado={reflejarPagoConfirmado}
                  onPagoRechazado={(detalle) => {
                    registrarEventoEmbudo('simulated_payment_rejected', {
                      reason: detalle.motivo,
                    });
                  }}
                />
              {:else if envio.estado_envio === 'Aceptado' && envio.costo_servicio !== null && envio.costo_servicio > 0 && (sinConexion || !navigator.onLine)}
                <p role="status">Conecta a Internet y valida tu sesión para realizar el pago simulado.</p>
              {:else if envio.estado_envio === 'Aceptado' && (envio.costo_servicio === null || envio.costo_servicio <= 0)}
                <p role="status">El pago de prueba está disponible solo cuando la barbería registra un costo mayor que cero.</p>
              {/if}
            </article>
          {/each}
        {/if}
      {:else if sesionCorteIdeal.rol === null}
        <p role="status">Inicia sesión con una cuenta de cliente para realizar un envío remoto.</p>
        <ol aria-label="Pasos para enviar un diseño">
          <li>Inicia sesión desde Mi cuenta con un perfil de cliente.</li>
          <li>Selecciona un diseño finalizado y la barbería que lo recibirá.</li>
          <li>Envía el diseño y consulta aquí su estado y respuesta.</li>
        </ol>
      {:else}
        <p role="status">Inicia sesión con una cuenta de cliente para realizar un envío remoto.</p>
      {/if}

      <details
        class="demostracion-local"
        hidden={sesionCorteIdeal.autenticada || sesionCorteIdeal.cargando}
      >
        <summary>Prueba local (solo este dispositivo)</summary>
        <p>
          Usa únicamente los datos guardados en este navegador; no crea solicitudes reales.
        </p>
        <h3>Barberías de prueba</h3>
        <div class="tabla-scroll">
          <table>
            <caption>Catálogo de barberías de prueba guardado en este dispositivo</caption>
            <thead>
              <tr>
                <th scope="col">Barbería</th>
                <th scope="col">Ubicación</th>
                <th scope="col">Descripción</th>
                <th scope="col">Acción</th>
              </tr>
            </thead>
            <tbody>
              {#each barberiasRegistradas as barberia (barberia.idBarberia)}
                <tr>
                  <td data-label="Barbería">{barberia.nombre}</td>
                  <td data-label="Ubicación">{barberia.ubicacion}</td>
                  <td data-label="Descripción">{barberia.descripcion}</td>
                  <td data-label="Acción">
                    <button
                      class="accion-seleccion"
                      type="button"
                      aria-pressed={barberiaSeleccionadaId === barberia.idBarberia}
                      onclick={() => seleccionarBarberia(barberia)}
                    >
                      {barberiaSeleccionadaId === barberia.idBarberia ? 'Seleccionada' : 'Seleccionar'}
                    </button>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {#if mensajeBarberia}
          <p role="status">{mensajeBarberia}</p>
        {/if}
        <h3>Envío de prueba</h3>
        <p>Esta demostración usa solo datos de este dispositivo; no envía solicitudes a barberías reales.</p>
        <div class="campo-formulario">
          <label for="diseno-para-enviar">Diseño finalizado</label>
          <select id="diseno-para-enviar" bind:value={diseñoParaEnviarId}>
            <option value="">Selecciona un diseño finalizado</option>
            {#each diseños.filter((diseño) => diseño.estado === 'Finalizado') as diseño (diseño.id)}
              <option value={diseño.id}>{diseño.nombreDiseño} — {diseño.cliente}</option>
            {/each}
          </select>
        </div>

        {#if diseñoParaEnviarId}
          {@const diseñoRevisado = diseños.find((diseño) => diseño.id === diseñoParaEnviarId)}
          {@const barberiaRevisada = barberiasRegistradas.find(
            (barberia) => barberia.idBarberia === barberiaSeleccionadaId,
          )}
          {#if diseñoRevisado}
            <article class="tarjeta" aria-labelledby="titulo-resumen-envio">
              <p class="etiqueta">RESUMEN DEL ENVÍO</p>
              <h2 id="titulo-resumen-envio">{diseñoRevisado.nombreDiseño}</h2>
              <p><strong>Cliente:</strong> {diseñoRevisado.cliente}</p>
              <p><strong>Estilo base:</strong> {diseñoRevisado.estiloBase}</p>
              <p><strong>Tipo de degradado:</strong> {diseñoRevisado.tipoDegradado}</p>
              <p><strong>Longitud superior:</strong> {diseñoRevisado.longitudSuperior}</p>
              <p><strong>Textura:</strong> {diseñoRevisado.textura}</p>
              <p><strong>Diseño lateral:</strong> {diseñoRevisado.diseñoLateral}</p>
              <p><strong>Terminación de nuca:</strong> {diseñoRevisado.terminacionNuca}</p>
              <p><strong>Estilo de barba:</strong> {diseñoRevisado.estiloBarba}</p>
              <p><strong>Observaciones:</strong> {diseñoRevisado.observaciones || 'Sin observaciones'}</p>
              <p>
                <strong>Barbería:</strong>
                {barberiaRevisada
                  ? `${barberiaRevisada.nombre} — ${barberiaRevisada.ubicacion}`
                  : 'Selecciona una barbería en la lista anterior.'}
              </p>
            </article>
          {/if}
        {/if}

        <button class="accion-seleccion" type="button" onclick={confirmarEnvio}>Enviar diseño</button>
        {#if mensajeEnvio}
          <p class={errorEnvio ? 'mensaje-error' : ''} role={errorEnvio ? 'alert' : 'status'}>
            {mensajeEnvio}
          </p>
        {/if}
      </details>
    </section>

    <section id="panel-barberia" class="tarjeta" aria-labelledby="titulo-panel-barberia" hidden={rutaActual !== 'panel-barberia'}>
      <div class="cabecera-seccion">
        <div>
          <p class="etiqueta">DISEÑOS RECIBIDOS</p>
          <h2 id="titulo-panel-barberia">
            Panel de barbería{sesionCorteIdeal.rol === 'barberia' && sesionCorteIdeal.nombre
              ? ` — ${sesionCorteIdeal.nombre}`
              : ''}
          </h2>
        </div>
      </div>
      {#if sesionCorteIdeal.rol === 'barberia'}
        <h3>Solicitudes reales de esta barbería</h3>
        {#if errorEnviosSupabase}
          <p class="mensaje-error" role="alert">{errorEnviosSupabase}</p>
        {:else if cargandoEnviosSupabase}
          <p role="status">Cargando solicitudes...</p>
        {:else if enviosBarberiaSupabase.length === 0}
          <p role="status">Esta barbería todavía no tiene solicitudes remotas.</p>
        {:else}
          {#each enviosBarberiaSupabase as envio (envio.id_envio)}
            {@const diseno = envio.disenos_corte}
            {@const estilo = estilosBaseDisponibles.find((item) => item.id_estilo === diseno?.id_estilo)}
            <article class="tarjeta" aria-labelledby={`solicitud-remota-${envio.id_envio}`}>
              <div class="cabecera-seccion">
                <div>
                  <p class="etiqueta">SOLICITUD REMOTA</p>
                  <h3 id={`solicitud-remota-${envio.id_envio}`}>{diseno?.nombre_diseno ?? 'Diseño enviado'}</h3>
                </div>
                <span class="estado estado-personalizado">{envio.estado_envio}</span>
              </div>
              <p><strong>Cliente:</strong> {diseno?.clientes?.nombre ?? 'No disponible'}</p>
              <p><strong>Estilo base:</strong> {estilo?.nombre ?? 'Sin estilo relacionado'}</p>
              <p><strong>Degradado:</strong> {diseno?.tipo_degradado ?? 'No especificado'}</p>
              <p><strong>Longitud superior:</strong> {diseno?.longitud_superior ?? 'No especificada'}</p>
              <p><strong>Textura:</strong> {diseno?.textura ?? 'No especificada'}</p>
              <p><strong>Diseño lateral:</strong> {diseno?.diseno_lateral ?? 'No especificado'}</p>
              <p><strong>Terminación de nuca:</strong> {diseno?.terminacion_nuca ?? 'No especificada'}</p>
              <p><strong>Estilo de barba:</strong> {diseno?.estilo_barba ?? 'No especificado'}</p>
              <p><strong>Observaciones:</strong> {diseno?.observaciones ?? 'Sin observaciones'}</p>
              <p><strong>Recibido:</strong> {new Date(envio.fecha_envio).toLocaleString()}</p>
              {#if envio.costo_servicio !== null}
                <p><strong>Costo configurado:</strong> ${envio.costo_servicio.toFixed(2)} USD</p>
              {/if}
              {#if envio.estado_envio === 'Recibido'}
                <button
                  class="accion-seleccion"
                  type="button"
                  disabled={envioEnProceso !== null}
                  onclick={() => responderEnvioRemoto(envio, 'Aceptado')}
                >
                  {envioEnProceso === envio.id_envio ? 'Procesando...' : 'Aceptar solicitud'}
                </button>
                <button
                  class="accion-seleccion"
                  type="button"
                  disabled={envioEnProceso !== null}
                  onclick={() => responderEnvioRemoto(envio, 'Rechazado')}
                >
                  Rechazar solicitud
                </button>
              {:else}
                <p><strong>Respuesta:</strong> {envio.respuesta ?? 'Sin respuesta registrada'}</p>
              {/if}
            </article>
          {/each}
        {/if}
      {/if}
      <details
        class="demostracion-local"
        hidden={sesionCorteIdeal.autenticada || sesionCorteIdeal.cargando}
      >
        <summary>Panel de prueba (solo este dispositivo)</summary>
        <p>Estos registros se conservan en este navegador y no son solicitudes reales.</p>
        <div class="campo-formulario">
          <label for="barberia-panel">Barbería destinataria</label>
          <select id="barberia-panel" bind:value={barberiaPanelId}>
            {#each barberiasRegistradas as barberia (barberia.idBarberia)}
              <option value={barberia.idBarberia}>{barberia.nombre}</option>
            {/each}
          </select>
        </div>

        {#if enviosRecibidos.length === 0}
          <p>Esta barbería todavía no tiene diseños recibidos.</p>
        {:else}
          {#each enviosRecibidos as envio (envio.idEnvio)}
            {@const barberiaDestinataria = barberiasRegistradas.find(
              (barberia) => barberia.idBarberia === envio.idBarberia,
            )}
            <article class="tarjeta" aria-labelledby={`envio-${envio.idEnvio}`}>
              <div class="cabecera-seccion">
                <div>
                  <p class="etiqueta">DISEÑO RECIBIDO · {barberiaDestinataria?.nombre}</p>
                  <h2 id={`envio-${envio.idEnvio}`}>{envio.copiaDiseño.nombreDiseño}</h2>
                </div>
                <span class="estado estado-personalizado">{envio.estadoEnvio}</span>
              </div>
              <p><strong>Cliente:</strong> {envio.copiaDiseño.cliente}</p>
              <p><strong>Estilo base:</strong> {envio.copiaDiseño.estiloBase}</p>
              <p><strong>Tipo de degradado:</strong> {envio.copiaDiseño.tipoDegradado}</p>
              <p><strong>Longitud superior:</strong> {envio.copiaDiseño.longitudSuperior}</p>
              <p><strong>Textura:</strong> {envio.copiaDiseño.textura}</p>
              <p><strong>Diseño lateral:</strong> {envio.copiaDiseño.diseñoLateral}</p>
              <p><strong>Terminación de nuca:</strong> {envio.copiaDiseño.terminacionNuca}</p>
              <p><strong>Estilo de barba:</strong> {envio.copiaDiseño.estiloBarba}</p>
              <p><strong>Observaciones:</strong> {envio.copiaDiseño.observaciones || 'Sin observaciones'}</p>
              <p>
                <strong>Fecha de envío:</strong>
                {new Intl.DateTimeFormat('es-EC', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }).format(new Date(envio.fechaEnvio))}
                <span> (registro histórico; no es una cita ni una reserva)</span>
              </p>
            </article>
          {/each}
        {/if}
      </details>
    </section>

    <section id="disenos" class="tarjeta" aria-labelledby="titulo-disenos" hidden={rutaActual !== 'disenos'}>
      <div class="cabecera-seccion">
        <div>
          <p class="etiqueta">TUS FICHAS DE CORTE</p>
          <h2 id="titulo-disenos">Diseños guardados</h2>
        </div>
        <span class="estado-diseño">
          {diseños.length} {diseños.length === 1 ? 'diseño' : 'diseños'}
        </span>
      </div>

      {#if diseños.length === 0}
        <p>Aún no hay diseños guardados. Completa el formulario para crear tu primera ficha.</p>
      {:else}
        {#each diseños as diseño (diseño.id)}
          <article class="tarjeta" aria-labelledby={`titulo-${diseño.id}`}>
            <div class="cabecera-seccion">
              <div>
                <p class="etiqueta">DISEÑO DE {diseño.cliente}</p>
                <h2 id={`titulo-${diseño.id}`}>{diseño.nombreDiseño}</h2>
              </div>
              <span class={`estado ${claseEstado(diseño.estado)}`}>{diseño.estado}</span>
            </div>

            <p><strong>Estilo base:</strong> {diseño.estiloBase || 'Sin seleccionar'}</p>
            <p><strong>Tipo de degradado:</strong> {diseño.tipoDegradado || 'Sin seleccionar'}</p>
            <p><strong>Longitud superior:</strong> {diseño.longitudSuperior || 'Sin seleccionar'}</p>
            <p><strong>Textura:</strong> {diseño.textura || 'Sin seleccionar'}</p>
            <p><strong>Diseño lateral:</strong> {diseño.diseñoLateral || 'Sin seleccionar'}</p>
            <p><strong>Terminación de nuca:</strong> {diseño.terminacionNuca || 'Sin seleccionar'}</p>
            <p><strong>Estilo de barba:</strong> {diseño.estiloBarba || 'Sin seleccionar'}</p>
            <p><strong>Observaciones:</strong> {diseño.observaciones || 'Sin observaciones'}</p>

            {#if diseño.estado !== 'Finalizado'}
              <a href={`#diseno/${diseño.id}`}>Ver detalle</a>
              <a href="#formulario" onclick={() => seleccionarParaEditar(diseño)}>Editar diseño</a>
            {:else}
              <p>Este diseño está finalizado y no se puede modificar.</p>
            {/if}
          </article>
        {/each}
      {/if}

      {#if detalleLocalId}
        {@const diseñoDetalle = diseños.find((diseño) => diseño.id === detalleLocalId)}
        {#if diseñoDetalle}
          <article id="detalle-diseno-local" class="tarjeta" aria-labelledby="titulo-detalle-local">
            <p class="etiqueta">DETALLE DEL DISEÑO LOCAL</p>
            <h2 id="titulo-detalle-local">{diseñoDetalle.nombreDiseño}</h2>
            <p><strong>Cliente:</strong> {diseñoDetalle.cliente}</p>
            <p><strong>Estado:</strong> {diseñoDetalle.estado}</p>
            <p><strong>Estilo base:</strong> {diseñoDetalle.estiloBase || 'Sin seleccionar'}</p>
          </article>
        {/if}
      {/if}
    </section>
  </main>

  <footer class="pie" hidden={rutaActual !== 'aviso-privacidad'}>
    <section id="aviso-privacidad" class="aviso-privacidad" aria-labelledby="titulo-aviso-privacidad">
      <h2 id="titulo-aviso-privacidad">Aviso de privacidad</h2>
      <div class="apartados-privacidad">
        <section aria-labelledby="privacidad-datos">
          <h3 id="privacidad-datos">Qué datos pedimos</h3>
          <p>
            Para crear una cuenta solicitamos nombre, correo y contraseña; Supabase Auth gestiona las
            credenciales. Guardamos los campos, estados y fechas de los diseños y envíos que solicites,
            además del estado y referencia del pago simulado. Los diseños locales pueden permanecer en
            este dispositivo mediante almacenamiento del navegador. La autorización opcional de contacto
            y su fecha se guardan en los metadatos de la cuenta. Para medir el embudo, Supabase también
            guarda una categoría de origen, una fecha de llegada disponible, la fecha de registro y la
            primera fecha de pago confirmado con BIENVENIDA10; no conserva el valor libre del parámetro
            <code>ref</code>.
          </p>
        </section>
        <section aria-labelledby="privacidad-finalidad">
          <h3 id="privacidad-finalidad">Para qué los usamos</h3>
          <p>
            Para autenticarte, guardar y sincronizar diseños, enviarlos a una barbería que elijas y
            registrar el resultado de la simulación de pago. Los datos del embudo permiten medir el origen,
            llegada, registro y la operación principal confirmada. Si lo solicitas, una descripción,
            fotografía o audio se procesa para proponer campos de personalización. No introduzcas datos
            sensibles.
          </p>
        </section>
        <section aria-labelledby="privacidad-acceso">
          <h3 id="privacidad-acceso">Quién los ve</h3>
          <p>
            Supabase recibe los datos de cuenta, los que guardas en sus servicios y los campos de atribución
            del embudo. Una barbería recibe los detalles de un diseño cuando eliges enviárselo. Las
            solicitudes al asistente se transmiten a Google Gemini; los eventos de analítica externa solo
            se envían a Google Analytics si lo habilitas aquí y el servicio está configurado. Consulta los
            avisos y términos actuales de cada proveedor.
          </p>
        </section>
        <section aria-labelledby="privacidad-analitica">
          <h3 id="privacidad-analitica">Analítica</h3>
          <p>
            Google Analytics es opcional y su script no se carga hasta que lo autorices. Si está
            configurado, enviamos eventos generales del embudo, su fecha y la ruta sin parámetros; no
            enviamos correo, texto libre, nombres ni identificadores de diseños. Independientemente de
            este consentimiento, Supabase guarda los campos mínimos de atribución y conversión descritos
            arriba para las cuentas registradas. El origen enviado a Google Analytics se limita a categorías
            normalizadas y solo se transmite con consentimiento. Google puede procesar datos técnicos del
            navegador junto con los eventos; consulta su aviso y la configuración de la propiedad. Puedes
            retirar tu autorización desmarcando la casilla. Si falta el identificador de medición, no se
            envían eventos.
          </p>
          <label class="control-privacidad" for="consentimiento-analitica">
            <input
              id="consentimiento-analitica"
              type="checkbox"
              checked={consentimientoAnalitica}
              onchange={cambiarConsentimientoAnalitica}
            />
            Acepto el uso opcional de Google Analytics.
          </label>
          {#if mensajePrivacidad}
            <p role="status">{mensajePrivacidad}</p>
          {/if}
        </section>
        <section aria-labelledby="privacidad-ia">
          <h3 id="privacidad-ia">Inteligencia artificial</h3>
          <p>
            Si solicitas una propuesta, tu descripción o el archivo elegido (fotografía o audio) y los nombres
            de estilos disponibles se envían a Google Gemini a través de una Supabase Edge Function para
            sugerir campos de personalización. La aplicación no adjunta a Gemini tu nombre, el identificador
            de cuenta/diseño, el nombre del archivo ni credenciales; cualquier dato que incluyas en el texto,
            la imagen o el audio sí se transmite. Corte Ideal no guarda los archivos en su base de datos ni en
            almacenamiento; se procesan temporalmente en memoria. La solicitud a Gemini pide modo sin estado
            (<code>store: false</code>), lo que no determina por sí solo todos los tratamientos o plazos del proveedor.
          </p>
          <p>
            El uso gratuito de Gemini API puede permitir que Google use entradas y respuestas para mejorar
            sus productos y que revisores humanos las procesen; el uso de pago tiene condiciones distintas.
            Consulta los
            <a href="https://aistudio.google.com/docs/terms" target="_blank" rel="noreferrer">
              términos vigentes de Gemini API
            </a>
            y verifica el nivel del proyecto antes de enviar información. No incluyas datos sensibles ni
            fotografías o audios de otras personas sin autorización. La propuesta es orientativa: revísala,
            modifícala o descártala; solo se guarda cuando usas explícitamente los controles existentes.
          </p>
        </section>
        <section aria-labelledby="privacidad-contacto">
          <h3 id="privacidad-contacto">Contacto</h3>
          {#if correoContactoPrivacidad}
            <p>Para consultas de privacidad o retirar el permiso de contacto, escribe a <a href={`mailto:${correoContactoPrivacidad}`}>{correoContactoPrivacidad}</a>.</p>
          {:else}
            <p>
              El correo de contacto para privacidad aún no está configurado. Antes de publicar o invitar
              participantes, el equipo responsable debe establecer <code>VITE_PRIVACY_CONTACT_EMAIL</code>.
              Si ya autorizaste el contacto, puedes retirarlo desde tu cuenta.
            </p>
          {/if}
        </section>
      </div>
    </section>
    <p>Corte Ideal · Diseña tu propio estilo</p>
    <p>Tu estilo, descrito con tus propias preferencias.</p>
  </footer>
</div>
