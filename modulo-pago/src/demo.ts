import './modulo-pago';

const elementoPago = document.querySelector<HTMLElement>('#pago-demo');
const selectorCupon = document.querySelector<HTMLSelectElement>('#cupon-demo');
const salidaEventos = document.querySelector<HTMLElement>('#eventos');

if (!elementoPago || !selectorCupon || !salidaEventos) {
  throw new Error('No se pudo preparar la demostración independiente del módulo.');
}

selectorCupon.addEventListener('change', () => {
  elementoPago.setAttribute('cupon', selectorCupon.value);
});

for (const nombreEvento of ['pago-completado', 'pago-rechazado'] as const) {
  elementoPago.addEventListener(nombreEvento, (evento: Event) => {
    const detalle = (evento as CustomEvent<unknown>).detail;
    salidaEventos.textContent = JSON.stringify(
      { evento: nombreEvento, detail: detalle },
      null,
      2,
    );
  });
}
