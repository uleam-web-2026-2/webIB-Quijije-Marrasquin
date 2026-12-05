<script lang="ts">
  import { onMount } from 'svelte';
  import type { Session } from '@supabase/supabase-js';
  import Formulario from './Formulario.svelte';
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
  } from './tipos';
  import {
    enviarDisenoABarberia,
    obtenerBarberiasDisponibles,
    obtenerEnviosBarberia,
    obtenerEnviosCliente,
    obtenerMiBarberia,
    obtenerPerfilCliente,
    responderEnvioBarberia,
    type EnvioBarberia,
  } from './lib/negocioSupabase';
  import { supabase } from './lib/supabase';
  import { sesionCorteIdeal } from './lib/sesion.svelte';
  import Inicio from './views/Inicio.svelte';

  type FiltroEstadoDiseno = 'Todos' | EstadoDiseno;
  const claveFiltroDisenosSupabase = 'corte-ideal-filtro-disenos-supabase-v1';

  let diseños = $state<DiseñoCorte[]>([]);
  let estilosBaseDisponibles = $state<EstiloBase[]>([]);
  let cargandoEstilos = $state(true);
  let errorEstilos = $state('');
  let disenosSupabase = $state<DisenoCorteSupabase[]>([]);
  let disenoSupabaseSeleccionado = $state<DisenoCorteSupabase | null>(null);
  let cargandoDisenosSupabase = $state(false);
  let errorDisenosSupabase = $state('');
  let actualizandoEstadoDisenoId = $state<string | null>(null);
  let mensajeActualizacionEstado = $state('');
  let errorActualizacionEstado = $state(false);
  let requiereRecargaDisenos = $state(false);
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
  let rutaActual = $state('');
  let creandoDisenoSupabase = false;
  let correoAcceso = $state('');
  let contrasenaAcceso = $state('');
  let correoRegistro = $state('');
  let nombreRegistro = $state('');
  let contrasenaRegistro = $state('');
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
  let envioEnProceso = $state<string | null>(null);
  let procesandoAutenticacion = $state(false);
  let mensajeAutenticacion = $state('');
  let errorAutenticacion = $state(false);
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

  async function cargarEstilosSupabase(): Promise<void> {
    try {
      const resultado = await obtenerEstilosBase();
      if (resultado.estilos.length > 0) {
        estilosBaseDisponibles = resultado.estilos;
        avisoDatosAlmacenados = resultado.desdeCache
          ? crearAvisoDatosAlmacenados(resultado.actualizadoEn)
          : '';
        errorEstilos = '';
      } else {
        const copia = await obtenerEstilosBaseAlmacenados();
        estilosBaseDisponibles = copia?.estilos ?? [];
        avisoDatosAlmacenados = copia
          ? crearAvisoDatosAlmacenados(copia.actualizadoEn)
          : '';
        errorEstilos = '';
      }
    } catch (error) {
      try {
        const copia = await obtenerEstilosBaseAlmacenados();
        if (copia) {
          estilosBaseDisponibles = copia.estilos;
          errorEstilos = '';
          avisoDatosAlmacenados = crearAvisoDatosAlmacenados(copia.actualizadoEn);
        } else {
          throw error;
        }
      } catch (errorCopia) {
        const detalleOriginal = error instanceof Error
          ? error.message
          : 'Error desconocido';
        const detalleCopia = errorCopia instanceof Error &&
          errorCopia !== error
          ? ` No se pudo leer la copia almacenada: ${errorCopia.message}`
          : '';
        errorEstilos = `No se pudieron cargar los estilos desde Supabase: ${detalleOriginal}.${detalleCopia}`;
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
        disenosSupabase = resultados;
      }
    } catch (error) {
      if (userId === sesionCorteIdeal.userId) {
        errorDisenosSupabase = error instanceof Error
          ? `No se pudieron cargar los diseños autorizados desde Supabase: ${error.message}`
          : 'No se pudieron cargar los diseños autorizados desde Supabase.';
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
      errorBarberiasSupabase = '';
    } catch (error) {
      errorBarberiasSupabase = error instanceof Error
        ? `No se pudieron cargar las barberías desde Supabase: ${error.message}`
        : 'No se pudieron cargar las barberías desde Supabase.';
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
    } catch (error) {
      if (sesionCorteIdeal.userId === userId) {
        errorEnviosSupabase = error instanceof Error
          ? `No se pudieron cargar los envíos desde Supabase: ${error.message}`
          : 'No se pudieron cargar los envíos desde Supabase.';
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

      await Promise.all([
        cargarDisenosSupabase(userId),
        cargarEnviosSupabase(userId, rol),
      ]);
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

  async function guardarDisenoSupabase(
    datos: CaracteristicasDiseño,
    disenoActual: DisenoCorteSupabase | null,
    finalizar: boolean,
  ): Promise<{ diseno?: DisenoCorteSupabase; error?: string }> {
    if (creandoDisenoSupabase) {
      return { error: 'Ya se está procesando el guardado en Supabase.' };
    }

    creandoDisenoSupabase = true;
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData.session) {
        return { error: 'Inicia sesión con una cuenta autorizada para guardar en Supabase.' };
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

      if (sesionCorteIdeal.rol !== 'cliente' || !sesionCorteIdeal.idCliente) {
        return { error: 'Solo una cuenta cliente puede guardar o finalizar sus diseños.' };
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
      let diseno: DisenoCorteSupabase;

      if (finalizar) {
        if (
          !disenoActual ||
          disenoActual.estado_diseno !== 'Personalizado' ||
          !puedeFinalizarDiseno(disenoActual)
        ) {
          return { error: 'Solo se puede finalizar un diseño Personalizado y completo.' };
        }
        const actualizado = await actualizarEstadoDisenoCorte(
          disenoActual.id_diseno,
          'Personalizado',
          disenoActual.actualizado_en,
          'Finalizado',
        );
        diseno = {
          ...disenoActual,
          estado_diseno: actualizado.estado_diseno,
          actualizado_en: actualizado.actualizado_en,
        };
      } else if (disenoActual) {
        if (disenoActual.estado_diseno === 'Finalizado') {
          return { error: 'Los diseños finalizados no se pueden modificar.' };
        }
        const nuevoEstado: 'Borrador' | 'Personalizado' =
          disenoActual.estado_diseno === 'Borrador' && estaCompleto(datos)
            ? 'Personalizado'
            : disenoActual.estado_diseno;
        diseno = await actualizarDisenoCorte(
          disenoActual.id_diseno,
          disenoActual.estado_diseno,
          disenoActual.actualizado_en,
          campos,
          nuevoEstado,
        );
      } else {
        if (finalizar) {
          return { error: 'Guarda primero el diseño antes de finalizarlo.' };
        }
        diseno = await crearDisenoCorte({
          id_cliente: sesionCorteIdeal.idCliente,
          ...campos,
          estado_diseno: 'Borrador',
        });
      }
      await cargarDisenosSupabase(userData.user.id);
      disenoSupabaseSeleccionado = diseno;
      return { diseno };
    } catch (error) {
      return {
        error: error instanceof Error
          ? `No se pudo guardar el diseño en Supabase: ${error.message}`
          : 'No se pudo guardar el diseño en Supabase. Revisa tu conexión e inténtalo nuevamente.',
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
        errorDetalle = error instanceof Error
          ? `No se pudo cargar el detalle relacionado desde Supabase: ${error.message}`
          : 'No se pudo cargar el detalle relacionado desde Supabase.';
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

  function puedeFinalizarDiseno(diseno: DisenoCorteSupabase): boolean {
    return Boolean(
      diseno.id_estilo &&
      diseno.tipo_degradado?.trim() &&
      diseno.longitud_superior?.trim() &&
      diseno.textura?.trim() &&
      diseno.diseno_lateral?.trim() &&
      diseno.terminacion_nuca?.trim() &&
      diseno.estilo_barba?.trim(),
    );
  }

  async function finalizarDisenoSupabase(diseno: DisenoCorteSupabase): Promise<void> {
    if (actualizandoEstadoDisenoId) return;

    if (diseno.estado_diseno !== 'Personalizado') {
      mensajeActualizacionEstado = 'Solo se pueden finalizar diseños Personalizados.';
      errorActualizacionEstado = true;
      return;
    }
    if (!puedeFinalizarDiseno(diseno)) {
      mensajeActualizacionEstado =
        'Completa el estilo base y todas las características obligatorias antes de finalizar.';
      errorActualizacionEstado = true;
      return;
    }

    actualizandoEstadoDisenoId = diseno.id_diseno;
    mensajeActualizacionEstado = '';
    errorActualizacionEstado = false;

    try {
      const resultado = await actualizarEstadoDisenoCorte(
        diseno.id_diseno,
        'Personalizado',
        diseno.actualizado_en,
        'Finalizado',
      );
      disenosSupabase = disenosSupabase.map((item) =>
        item.id_diseno === resultado.id_diseno
          ? {
              ...item,
              estado_diseno: resultado.estado_diseno,
              actualizado_en: resultado.actualizado_en,
            }
          : item,
      );
      if (detalleDiseno?.id_diseno === resultado.id_diseno) {
        detalleDiseno = {
          ...detalleDiseno,
          estado_diseno: resultado.estado_diseno,
          actualizado_en: resultado.actualizado_en,
        };
      }
      mensajeActualizacionEstado = `Estado actualizado a ${resultado.estado_diseno}.`;
      requiereRecargaDisenos = false;
    } catch (error) {
      mensajeActualizacionEstado = error instanceof Error
        ? `No se pudo confirmar la actualización: ${error.message}`
        : 'No se pudo confirmar la actualización del diseño. Inténtalo nuevamente.';
      errorActualizacionEstado = true;
      requiereRecargaDisenos = error instanceof EstadoDisenoConcurrentementeModificadoError;
    } finally {
      actualizandoEstadoDisenoId = null;
    }
  }

  async function recargarDisenosTrasConflicto(): Promise<void> {
    if (!sesionCorteIdeal.userId || cargandoDisenosSupabase) return;
    requiereRecargaDisenos = false;
    mensajeActualizacionEstado = '';
    errorActualizacionEstado = false;
    await cargarDisenosSupabase(sesionCorteIdeal.userId);
  }

  function actualizarSesion(session: Session | null): void {
    const nuevoUserId = session?.user.id ?? null;
    const userIdAnterior = sesionCorteIdeal.userId;
    sesionCorteIdeal.autenticada = nuevoUserId !== null;
    sesionCorteIdeal.correo = session?.user.email ?? '';
    sesionCorteIdeal.userId = nuevoUserId;

    if (nuevoUserId === userIdAnterior) return;

    if (nuevoUserId) {
      disenosSupabase = [];
      disenoSupabaseSeleccionado = null;
      enviosClienteSupabase = [];
      enviosBarberiaSupabase = [];
      errorEnviosSupabase = '';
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
        actualizarSesion(null);
        throw userError;
      }

      if (!userData.user || userData.user.id !== data.session.user.id) {
        await limpiarSesionRechazada();
        return;
      }

      actualizarSesion(data.session);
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

  function explicarErrorAutenticacion(error: Error): string {
    const mensaje = error.message.toLowerCase();
    if (mensaje.includes('invalid login credentials')) {
      return 'El correo o la contraseña no son correctos.';
    }
    if (mensaje.includes('email not confirmed')) {
      return 'Confirma tu correo antes de iniciar sesión.';
    }
    return `No se pudo completar la autenticación: ${error.message}`;
  }

  async function iniciarSesion(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    procesandoAutenticacion = true;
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
      mensajeAutenticacion = 'Sesión iniciada correctamente.';
    } catch (error) {
      errorAutenticacion = true;
      mensajeAutenticacion = error instanceof Error
        ? explicarErrorAutenticacion(error)
        : 'No se pudo iniciar sesión. Revisa tus credenciales e inténtalo nuevamente.';
    } finally {
      procesandoAutenticacion = false;
    }
  }

  async function crearCuenta(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    procesandoAutenticacion = true;
    mensajeAutenticacion = '';
    errorAutenticacion = false;

    try {
      const { data, error } = await supabase.auth.signUp({
        email: correoRegistro.trim(),
        password: contrasenaRegistro,
        options: {
          data: { nombre: nombreRegistro.trim() },
          emailRedirectTo: new URL('/', window.location.origin).toString(),
        },
      });
      if (error) throw error;

      contrasenaRegistro = '';
      if (data.session) {
        actualizarSesion(data.session);
        mensajeAutenticacion = 'Cuenta creada correctamente.';
      } else {
        mensajeAutenticacion =
          'Solicitud de registro enviada. Revisa tu correo y confirma la cuenta si Supabase lo solicita.';
      }
    } catch (error) {
      errorAutenticacion = true;
      mensajeAutenticacion = error instanceof Error
        ? explicarErrorAutenticacion(error)
        : 'No se pudo crear la cuenta. Revisa los datos e inténtalo nuevamente.';
    } finally {
      procesandoAutenticacion = false;
    }
  }

  async function recuperarContrasena(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    procesandoAutenticacion = true;
    mensajeAutenticacion = '';
    errorAutenticacion = false;

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        correoRecuperacion.trim(),
        { redirectTo: new URL('/', window.location.origin).toString() },
      );
      if (error) throw error;
      mensajeAutenticacion =
        'Si el correo está registrado y la recuperación está habilitada, recibirás instrucciones.';
    } catch (error) {
      errorAutenticacion = true;
      mensajeAutenticacion = error instanceof Error
        ? `No se pudo solicitar la recuperación: ${error.message}`
        : 'No se pudo solicitar la recuperación de contraseña.';
    } finally {
      procesandoAutenticacion = false;
    }
  }

  async function actualizarContrasena(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    procesandoAutenticacion = true;
    mensajeAutenticacion = '';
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
    mensajeAutenticacion = '';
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

  onMount(() => {
    const actualizarRuta = (): void => {
      const fragmento = window.location.hash.slice(1);
      rutaActual = fragmento.split('/')[0];
      const coincidenciaDiseno = fragmento.match(/^diseno\/(.+)$/);
      detalleLocalId = coincidenciaDiseno?.[1] ?? null;
      if (fragmento.startsWith('diseno/')) {
        requestAnimationFrame(() => document.getElementById('detalle-diseno-local')?.scrollIntoView());
      }
    };
    actualizarRuta();
    window.addEventListener('hashchange', actualizarRuta);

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
      errorAlmacenamiento = '';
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
      document.getElementById('formulario')?.scrollIntoView({ behavior: 'smooth' });
    }
  }

  function seleccionarDisenoSupabase(diseno: DisenoCorteSupabase): void {
    if (sesionCorteIdeal.rol === 'cliente' && diseno.estado_diseno !== 'Finalizado') {
      diseñoSeleccionado = null;
      disenoSupabaseSeleccionado = diseno;
      document.getElementById('formulario')?.scrollIntoView({ behavior: 'smooth' });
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
      envioRemotoMensaje = 'Selecciona un diseño de Supabase que esté Finalizado.';
      return;
    }
    if (!barberiasSupabase.some(
      (barberia) => barberia.id_barberia === barberiaRemotaSeleccionada,
    )) {
      envioRemotoError = true;
      envioRemotoMensaje = 'Selecciona una barbería disponible en el catálogo remoto.';
      return;
    }

    procesandoEnvioRemoto = true;
    try {
      const envio = await enviarDisenoABarberia(
        diseno.id_diseno,
        barberiaRemotaSeleccionada,
      );
      enviosClienteSupabase = await obtenerEnviosCliente();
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
      if (sesionCorteIdeal.userId) {
        enviosBarberiaSupabase = await obtenerEnviosBarberia();
      }
    } catch (error) {
      errorEnviosSupabase = error instanceof Error
        ? `No se pudo responder el envío: ${error.message}`
        : 'No se pudo responder el envío.';
    } finally {
      envioEnProceso = null;
    }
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
        <li><a href="#disenos" aria-current={rutaActual === 'disenos' ? 'page' : undefined}>Mis diseños</a></li>
        <li><a href="#formulario" aria-current={rutaActual === 'formulario' ? 'page' : undefined}>Personalizar corte</a></li>
        <li><a href="#barberias" aria-current={rutaActual === 'barberias' ? 'page' : undefined}>Barberías</a></li>
        <li><a href="#envio" aria-current={rutaActual === 'envio' ? 'page' : undefined}>Enviar diseño</a></li>
        <li><a href="#panel-barberia" aria-current={rutaActual === 'panel-barberia' ? 'page' : undefined}>Panel de barbería</a></li>
      </ul>
    </nav>

    <a class="accion-principal" href="#formulario" onclick={crearNuevoDiseño}>Crear diseño</a>
  </header>

  <main class="contenido">
    <Inicio />

    {#if avisoDatosAlmacenados}
      <p class="mensaje-error" role="status">{avisoDatosAlmacenados}</p>
    {/if}

    {#if errorAlmacenamiento}
      <p class="mensaje-error" role="alert">{errorAlmacenamiento}</p>
    {/if}

    <Formulario
      diseñoSeleccionado={diseñoSeleccionado}
      disenoSupabaseSeleccionado={disenoSupabaseSeleccionado}
      nombreClienteAutenticado={sesionCorteIdeal.nombre}
      puedeGuardarSupabase={sesionCorteIdeal.rol === 'cliente' && !sesionCorteIdeal.cargandoPerfil}
      versionFormulario={versionFormulario}
      estilosBaseDisponibles={estilosBaseDisponibles}
      cargandoEstilos={cargandoEstilos}
      errorEstilos={errorEstilos}
      onGuardar={guardarDiseño}
      onGuardarSupabase={guardarDisenoSupabase}
    />

    <section id="acceso" class="tarjeta formulario-diseno" aria-labelledby="titulo-acceso">
      <p class="etiqueta">CUENTA</p>
      <h2 id="titulo-acceso">{sesionCorteIdeal.autenticada ? 'Sesión activa' : 'Acceso de cliente o barbería'}</h2>
      {#if sesionCorteIdeal.cargando}
        <p role="status">Comprobando sesión...</p>
      {:else if sesionCorteIdeal.autenticada}
        <p>Sesión iniciada como {sesionCorteIdeal.correo}.</p>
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

        <h3>Crear cuenta de cliente</h3>
        <p>Las cuentas de barbería se asignan por administración; el registro no concede ese rol.</p>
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
          <button type="submit" disabled={procesandoAutenticacion}>
            {procesandoAutenticacion ? 'Creando cuenta...' : 'Crear cuenta'}
          </button>
        </form>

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
      {/if}
      {#if mensajeAutenticacion}
        <p class={errorAutenticacion ? 'mensaje-error' : ''} role={errorAutenticacion ? 'alert' : 'status'}>
          {mensajeAutenticacion}
        </p>
      {/if}
    </section>

    {#if !sesionCorteIdeal.cargando && sesionCorteIdeal.autenticada}
      <section id="disenos-supabase" class="tarjeta" aria-labelledby="titulo-disenos-supabase">
        <div class="cabecera-seccion">
          <div>
            <p class="etiqueta">DATOS AUTORIZADOS POR SUPABASE</p>
            <h2 id="titulo-disenos-supabase">
              {sesionCorteIdeal.rol === 'barberia' ? 'Diseños enviados a la barbería' : 'Diseños de Supabase'}
            </h2>
          </div>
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
          <p role="status">Cargando diseños desde Supabase...</p>
        {:else if errorDisenosSupabase}
          <p class="mensaje-error" role="alert">{errorDisenosSupabase}</p>
        {:else if disenosSupabase.length === 0}
          <p role="status">No hay diseños autorizados disponibles para esta cuenta.</p>
        {:else if disenosSupabaseFiltrados.length === 0}
          <p role="status">Hay diseños remotos, pero ninguno coincide con el estado seleccionado.</p>
        {:else}
          {#if mensajeActualizacionEstado}
            <p class={errorActualizacionEstado ? 'mensaje-error' : ''} role={errorActualizacionEstado ? 'alert' : 'status'}>
              {mensajeActualizacionEstado}
            </p>
          {/if}
          {#if requiereRecargaDisenos}
            <button
              class="accion-seleccion"
              type="button"
              disabled={cargandoDisenosSupabase || actualizandoEstadoDisenoId !== null}
              onclick={recargarDisenosTrasConflicto}
            >
              Recargar diseños
            </button>
          {/if}
          <div class="tabla-scroll">
            <table>
              <caption>Diseños obtenidos de Supabase y visibles según las políticas RLS</caption>
              <thead>
                <tr>
                  <th scope="col">Diseño</th>
                  <th scope="col">Estado</th>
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
                      {#if sesionCorteIdeal.rol === 'cliente' && diseno.estado_diseno === 'Personalizado'}
                        <button
                          class="accion-seleccion"
                          type="button"
                          disabled={actualizandoEstadoDisenoId !== null || !puedeFinalizarDiseno(diseno)}
                          onclick={() => finalizarDisenoSupabase(diseno)}
                        >
                          {actualizandoEstadoDisenoId === diseno.id_diseno ? 'Finalizando...' : 'Finalizar diseño'}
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

        {#if errorDetalle}
          <p class="mensaje-error" role="alert">{errorDetalle}</p>
        {:else if cargandoDetalle}
          <p role="status">Cargando detalle relacionado desde Supabase...</p>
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

    <section id="barberias" class="tarjeta" aria-labelledby="titulo-barberias">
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
            <caption>Barberías leídas del catálogo de Supabase</caption>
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
                      onclick={() => {
                        barberiaRemotaSeleccionada = barberia.id_barberia;
                        mensajeBarberia = `Barbería seleccionada: ${barberia.nombre}.`;
                      }}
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
      {#if mensajeBarberia}
        <p role="status">{mensajeBarberia}</p>
      {/if}
      <h3>Catálogo local del flujo de demostración existente</h3>
      <p>Estos registros solo permiten probar el flujo local en este navegador; no son barberías conectadas a Supabase.</p>
      <div class="tabla-scroll">
        <table>
          <caption>Barberías disponibles para compartir un diseño</caption>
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
    </section>

    <section id="envio" class="tarjeta" aria-labelledby="titulo-envio">
      <div class="cabecera-seccion">
        <div>
          <p class="etiqueta">COMPARTIR TU DISEÑO</p>
          <h2 id="titulo-envio">Revisar y enviar</h2>
        </div>
      </div>

      {#if sesionCorteIdeal.rol === 'cliente'}
        <h3>Enviar diseño de Supabase a una barbería</h3>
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
          <label for="barberia-remota-para-envio">Barbería registrada en Supabase</label>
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
        {#if envioRemotoMensaje}
          <p class={envioRemotoError ? 'mensaje-error' : ''} role={envioRemotoError ? 'alert' : 'status'}>
            {envioRemotoMensaje}
          </p>
        {/if}
        <h3>Estado de tus envíos remotos</h3>
        {#if cargandoEnviosSupabase}
          <p role="status">Cargando envíos desde Supabase...</p>
        {:else if errorEnviosSupabase}
          <p class="mensaje-error" role="alert">{errorEnviosSupabase}</p>
        {:else if enviosClienteSupabase.length === 0}
          <p role="status">Todavía no hay envíos remotos asociados a tu cuenta.</p>
        {:else}
          {#each enviosClienteSupabase as envio (envio.id_envio)}
            {@const disenoEnviado = disenosSupabase.find((diseno) => diseno.id_diseno === envio.id_diseno)}
            {@const barberiaEnviada = barberiasSupabase.find((barberia) => barberia.id_barberia === envio.id_barberia)}
            <article class="tarjeta" aria-labelledby={`envio-remoto-${envio.id_envio}`}>
              <h4 id={`envio-remoto-${envio.id_envio}`}>{disenoEnviado?.nombre_diseno ?? 'Diseño enviado'}</h4>
              <p><strong>Barbería:</strong> {barberiaEnviada?.nombre ?? 'No disponible'}</p>
              <p><strong>Estado del envío:</strong> {envio.estado_envio}</p>
              <p><strong>Respuesta:</strong> {envio.respuesta ?? 'Pendiente de respuesta'}</p>
              {#if envio.costo_servicio !== null}
                <p><strong>Costo del servicio:</strong> ${envio.costo_servicio.toFixed(2)} USD</p>
              {/if}
              <p><strong>Estado del pago:</strong> {envio.estado_pago}</p>
            </article>
          {/each}
        {/if}
      {/if}

      <h3>Envío local de demostración</h3>
      <p>Este flujo heredado conserva los registros solo en este navegador; no se envían a una barbería por Internet.</p>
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
    </section>

    <section id="panel-barberia" class="tarjeta" aria-labelledby="titulo-panel-barberia">
      <div class="cabecera-seccion">
        <div>
          <p class="etiqueta">DISEÑOS RECIBIDOS</p>
          <h2 id="titulo-panel-barberia">Panel de barbería</h2>
        </div>
      </div>
      {#if sesionCorteIdeal.rol === 'barberia'}
        <h3>Solicitudes reales de esta barbería</h3>
        {#if errorEnviosSupabase}
          <p class="mensaje-error" role="alert">{errorEnviosSupabase}</p>
        {:else if cargandoEnviosSupabase}
          <p role="status">Cargando solicitudes desde Supabase...</p>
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
      <h3>Panel local de demostración heredado</h3>
      <p>Los siguientes envíos se guardan en este navegador y no son solicitudes reales de barberías.</p>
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
    </section>

    <section id="disenos" class="tarjeta" aria-labelledby="titulo-disenos">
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

  <footer class="pie">
    <p>Corte Ideal · Diseña tu propio estilo</p>
    <p>Tu estilo, descrito con tus propias preferencias.</p>
  </footer>
</div>
