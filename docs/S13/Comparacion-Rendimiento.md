# Comparación de rendimiento de Corte Ideal

Para comprobar el rendimiento de nuestra aplicación realizamos dos visitas utilizando las herramientas de desarrollador de Chrome con una conexión simulada 3G.

| Indicador | Primera visita | Segunda visita |
| --- | ---: | ---: |
| Solicitudes | 15 | 10 |
| Datos transferidos | 3,2 kB | 1,8 kB |
| Tamaño de recursos | 329 kB | 324 kB |
| Tiempo total | 14,18 segundos | 10,29 segundos |

En la segunda visita nuestra aplicación tardó 3,89 segundos menos en cargar. Esto representa una reducción del 27,43 % en el tiempo total y del 43,75 % en los datos transferidos.

Estos resultados muestran una mejora al reutilizar los recursos almacenados. En la primera visita también se observaron respuestas HTTP 304, por lo que la caché HTTP del navegador seguía interviniendo en la medición.
