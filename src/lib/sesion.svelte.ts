export const sesionCorteIdeal = $state({
  autenticada: false,
  cargando: true,
  correo: '',
  userId: null as string | null,
  nombre: '',
  idCliente: null as string | null,
  idBarberia: null as string | null,
  rol: null as 'cliente' | 'barberia' | null,
  cargandoPerfil: false,
  errorPerfil: '',
});
