<script lang="ts">
  import { solicitarPropuestaAsistente } from './lib/asistente';
  import {
    validarPropuestaAsistente,
    type PropuestaAsistente,
  } from './lib/asistenteContrato';
  import type { EstiloBase } from './tipos';

  let {
    puedeUsarAsistente,
    conConexion,
    estilosBaseDisponibles,
    onAplicar,
  }: {
    puedeUsarAsistente: boolean;
    conConexion: boolean;
    estilosBaseDisponibles: EstiloBase[];
    onAplicar: (propuesta: PropuestaAsistente) => void;
  } = $props();

  let modalidad = $state<'texto' | 'fotografia' | 'audio'>('texto');
  let texto = $state('');
  let archivo = $state<File | null>(null);
  let aceptaAviso = $state(false);
  let cargando = $state(false);
  let mensaje = $state('');
  let error = $state(false);
  let propuesta = $state<PropuestaAsistente | null>(null);

  const etiquetas: Record<keyof PropuestaAsistente, string> = {
    estiloBase: 'Estilo base',
    tipoDegradado: 'Tipo de degradado',
    longitudSuperior: 'Longitud superior',
    textura: 'Textura del cabello',
    disenoLateral: 'Diseño lateral',
    terminacionNuca: 'Terminación de nuca',
    estiloBarba: 'Estilo de barba',
    observaciones: 'Observaciones',
  };

  const puedeGenerar = $derived(
    puedeUsarAsistente &&
      conConexion &&
      aceptaAviso &&
      !cargando &&
      (modalidad === 'texto' ? texto.trim().length > 0 : archivo !== null),
  );

  $effect(() => {
    if (!puedeUsarAsistente) {
      texto = '';
      archivo = null;
      aceptaAviso = false;
      propuesta = null;
    }
  });

  function cambiarModalidad(nueva: 'texto' | 'fotografia' | 'audio'): void {
    modalidad = nueva;
    texto = '';
    archivo = null;
    aceptaAviso = false;
    propuesta = null;
    mensaje = '';
    error = false;
  }

  function seleccionarArchivo(evento: Event): void {
    const input = evento.currentTarget;
    if (!(input instanceof HTMLInputElement)) return;
    const seleccionado = input.files?.[0] ?? null;
    input.value = '';
    archivo = seleccionado;
    aceptaAviso = false;
    propuesta = null;
    mensaje = '';
    error = false;

    if (!seleccionado) return;
    const maximo = modalidad === 'fotografia' ? 5 * 1024 * 1024 : 8 * 1024 * 1024;
    if (seleccionado.size > maximo) {
      archivo = null;
      mensaje = 'El archivo supera el tamaño máximo permitido.';
      error = true;
      return;
    }
    if (modalidad === 'fotografia' && !['image/jpeg', 'image/png', 'image/webp'].includes(seleccionado.type)) {
      archivo = null;
      mensaje = 'Selecciona una imagen JPEG, PNG o WebP.';
      error = true;
      return;
    }
    if (
      modalidad === 'audio' &&
      !['audio/mp3', 'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/flac', 'audio/aac'].includes(seleccionado.type)
    ) {
      archivo = null;
      mensaje = 'Selecciona audio MP3, WAV, OGG, FLAC o AAC.';
      error = true;
    }
  }

  async function convertirBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string') {
          reject(new Error('No se pudo leer el archivo seleccionado.'));
          return;
        }
        const separador = reader.result.indexOf(',');
        if (separador < 0) {
          reject(new Error('No se pudo codificar el archivo seleccionado.'));
          return;
        }
        resolve(reader.result.slice(separador + 1));
      };
      reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer el archivo seleccionado.'));
      reader.onabort = () => reject(new Error('Se interrumpió la lectura del archivo seleccionado.'));
      reader.readAsDataURL(file);
    });
  }

  async function generarPropuesta(): Promise<void> {
    if (!puedeGenerar) return;
    cargando = true;
    propuesta = null;
    mensaje = '';
    error = false;
    try {
      const solicitud = modalidad === 'texto'
        ? { modalidad, texto: texto.trim() }
        : {
          modalidad,
          texto: texto.trim(),
          archivo: {
            mimeType: archivo!.type,
            dataBase64: await convertirBase64(archivo!),
          },
        };
      const respuesta = await solicitarPropuestaAsistente(solicitud);
      const estilos = estilosBaseDisponibles.map((estilo) => estilo.nombre);
      const validada = validarPropuestaAsistente(respuesta, estilos);
      if (!validada) {
        throw new Error('La propuesta contiene opciones que ya no están disponibles.');
      }
      propuesta = validada;
      mensaje = 'Revisa la propuesta. Aún no se ha aplicado ni guardado en el diseño.';
      texto = '';
      archivo = null;
    } catch {
      mensaje = 'No se pudo generar la propuesta. Puedes completar y guardar el formulario manualmente.';
      error = true;
      archivo = null;
    } finally {
      cargando = false;
    }
  }

  function aplicar(): void {
    if (!propuesta) return;
    onAplicar(propuesta);
    propuesta = null;
    mensaje = 'Propuesta aplicada a los campos editables. Revisa los valores y guarda con los controles del formulario.';
    error = false;
  }

  function descartar(): void {
    propuesta = null;
    mensaje = 'Propuesta descartada. El formulario no se modificó.';
    error = false;
  }
</script>

<section class="asistente-ia" aria-labelledby="titulo-asistente-ia">
  <h3 id="titulo-asistente-ia">Asistente con IA</h3>
  <p>Obtén sugerencias para el corte. Tú decides si aplicarlas y guardarlas.</p>

  {#if !puedeUsarAsistente}
    <p role="status">Inicia sesión con una cuenta de cliente para usar el asistente. El formulario manual sigue disponible.</p>
  {:else if !conConexion}
    <p role="status">El asistente requiere conexión y una sesión validada. Puedes completar el formulario manualmente.</p>
  {:else}
    <fieldset class="modalidades-asistente" disabled={cargando}>
      <legend>Modalidad de entrada</legend>
      <label>
        <input
          type="radio"
          name="modalidad-asistente"
          value="texto"
          checked={modalidad === 'texto'}
          onchange={() => cambiarModalidad('texto')}
        />
        Texto libre
      </label>
      <label>
        <input
          type="radio"
          name="modalidad-asistente"
          value="fotografia"
          checked={modalidad === 'fotografia'}
          onchange={() => cambiarModalidad('fotografia')}
        />
        Fotografía
      </label>
      <label>
        <input
          type="radio"
          name="modalidad-asistente"
          value="audio"
          checked={modalidad === 'audio'}
          onchange={() => cambiarModalidad('audio')}
        />
        Audio
      </label>
    </fieldset>

    {#if modalidad === 'texto'}
      <div class="campo-asistente">
        <label for="descripcion-asistente">Describe el corte que deseas</label>
        <textarea
          id="descripcion-asistente"
          rows="3"
          maxlength="2000"
          bind:value={texto}
          oninput={() => {
            aceptaAviso = false;
            propuesta = null;
            mensaje = '';
          }}
          aria-describedby="ayuda-texto-asistente"
          disabled={cargando}
        ></textarea>
        <small id="ayuda-texto-asistente">{texto.length}/2000 caracteres.</small>
      </div>
    {:else}
      <div class="campo-asistente">
        <label for="contexto-asistente">Detalle adicional (opcional)</label>
        <textarea
          id="contexto-asistente"
          rows="2"
          maxlength="500"
          bind:value={texto}
          oninput={() => {
            aceptaAviso = false;
            propuesta = null;
            mensaje = '';
          }}
          disabled={cargando}
        ></textarea>
        <label for="archivo-asistente">
          {modalidad === 'fotografia' ? 'Fotografía de referencia' : 'Audio describiendo el corte'}
        </label>
        <input
          id="archivo-asistente"
          type="file"
          accept={modalidad === 'fotografia'
            ? 'image/jpeg,image/png,image/webp'
            : 'audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/flac,audio/aac'}
          onchange={seleccionarArchivo}
          disabled={cargando}
        />
        <small>
          {modalidad === 'fotografia'
            ? 'JPEG, PNG o WebP; máximo 5 MiB.'
            : 'MP3, WAV, OGG, FLAC o AAC; máximo 8 MiB.'}
        </small>
        {#if archivo}
          <p>Archivo seleccionado: {archivo.name} ({Math.ceil(archivo.size / 1024)} KiB)</p>
        {/if}
      </div>
    {/if}

    <label class="consentimiento-asistente">
      <input type="checkbox" bind:checked={aceptaAviso} disabled={cargando} />
      <span>
        Confirmo que puedo compartir este contenido y que no incluye información sensible.
        He leído el apartado <a href="#aviso-privacidad-ia">Inteligencia artificial</a>.
      </span>
    </label>

    <button type="button" class="boton-asistente" onclick={generarPropuesta} disabled={!puedeGenerar}>
      {cargando ? 'Generando propuesta…' : 'Generar propuesta'}
    </button>
  {/if}

  {#if mensaje}
    <p class={error ? 'mensaje-asistente error-asistente' : 'mensaje-asistente'} role={error ? 'alert' : 'status'}>
      {mensaje}
    </p>
  {/if}

  {#if propuesta}
    <section class="revision-propuesta" aria-labelledby="titulo-revision-propuesta">
      <h4 id="titulo-revision-propuesta">Revisa la propuesta</h4>
      <dl>
        {#each Object.entries(propuesta) as [campo, valor]}
          {#if valor}
            <div>
              <dt>{etiquetas[campo as keyof PropuestaAsistente]}</dt>
              <dd>{valor}</dd>
            </div>
          {/if}
        {/each}
      </dl>
      <p>Al aplicarla, podrás modificar cada campo antes de guardar el diseño.</p>
      <div class="acciones-propuesta">
        <button type="button" class="boton-asistente" onclick={aplicar}>Aplicar a los campos</button>
        <button type="button" class="boton-secundario-asistente" onclick={descartar}>Descartar</button>
      </div>
    </section>
  {/if}
</section>

<style>
  .asistente-ia {
    display: grid;
    gap: 0.75rem;
    margin: 0.5rem 0 1rem;
    padding: 1rem;
    border: 1px solid var(--borde);
    border-inline-start: 4px solid var(--verde-azulejo);
    border-radius: 6px;
    background: var(--menta);
  }

  .asistente-ia h3,
  .asistente-ia h4,
  .asistente-ia p {
    margin: 0;
  }

  .modalidades-asistente {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem 1rem;
    padding: 0.65rem;
    border: 1px solid var(--borde);
  }

  .modalidades-asistente label,
  .consentimiento-asistente {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
  }

  .campo-asistente {
    display: grid;
    gap: 0.35rem;
  }

  .campo-asistente textarea,
  .campo-asistente input[type='file'] {
    width: 100%;
    min-height: 44px;
    padding: 0.55rem;
    border: 1px solid var(--borde);
    border-radius: 4px;
    background: var(--papel);
    font: inherit;
  }

  .campo-asistente textarea {
    resize: vertical;
  }

  .consentimiento-asistente {
    font-size: 0.9rem;
  }

  .consentimiento-asistente input,
  .modalidades-asistente input {
    min-width: 1.15rem;
    min-height: 1.15rem;
    accent-color: var(--verde-azulejo);
  }

  .boton-asistente,
  .boton-secundario-asistente {
    min-height: 44px;
    justify-self: start;
    padding: 0.6rem 0.9rem;
    border: 0;
    border-radius: 4px;
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }

  .boton-asistente {
    background: var(--verde-azulejo);
    color: var(--papel);
  }

  .boton-secundario-asistente {
    background: var(--papel);
    color: var(--verde-hondo);
    outline: 1px solid var(--borde);
  }

  .boton-asistente:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }

  .acciones-propuesta {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }

  .revision-propuesta {
    display: grid;
    gap: 0.6rem;
    padding-top: 0.75rem;
    border-top: 1px solid var(--borde);
  }

  .revision-propuesta dl {
    display: grid;
    gap: 0.4rem;
    margin: 0;
  }

  .revision-propuesta dl div {
    display: grid;
    grid-template-columns: minmax(8rem, 0.8fr) minmax(0, 1fr);
    gap: 0.5rem;
  }

  .revision-propuesta dt {
    font-weight: 700;
  }

  .revision-propuesta dd {
    margin: 0;
  }

  .error-asistente {
    color: var(--verde-hondo);
    font-weight: 700;
  }

  @media (max-width: 480px) {
    .revision-propuesta dl div {
      grid-template-columns: 1fr;
      gap: 0.1rem;
    }
  }
</style>
