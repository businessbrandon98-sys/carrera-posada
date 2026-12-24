# La Carrera de la Posada

Juego navideño multijugador en vivo. Cada persona juega desde su celular y su corredor avanza en la pantalla del anfitrión. Nadie necesita cuenta: solo un apodo.

## Enlaces

- **Pantalla del anfitrión (la que proyectas):** https://carrera-posada.onrender.com/anfitrion
- **Enlace para participantes:** https://carrera-posada.onrender.com/jugar — la pantalla del anfitrión lo muestra junto con un QR que ya incluye el código.

## Venta (códigos de acceso)

- **Página para Instagram:** `/comprar`. Precio, botones de Instagram, WhatsApp y Mercado Pago, demo gratis y preguntas frecuentes.
- **Panel de ventas:** `/admin`. Entras con `ADMIN_CLAVE`, escribes el nombre del cliente y das clic en "Crear código". Te da un mensaje listo para pegar en el chat.
- **Cada código** dura 30 días, sirve para todas las partidas que el cliente quiera y deja entrar hasta 25 personas por partida (pensado para posadas familiares de 10 a 20). Va firmado con `LICENCIA_SECRETO`, así que no se puede inventar ni editar. No necesita base de datos.
- **Demo gratis:** el código `DEMO` crea partidas de hasta 5 personas y 3 rondas, sin la carrera ni el cierre (repetición, podio, premios y árbol). Al terminar, o si se llena, la pantalla ofrece comprar el juego completo.
- **Tu propio uso:** pega `ADMIN_CLAVE` como código de acceso y no tienes límite de fecha.
- **Ediciones:** en Configurar se elige "Edición Posada (original)" o "Edición Rosca de Reyes".
- **Tarjeta de regalo:** en el panel, "Descargar tarjeta de regalo" crea una imagen con el QR del acceso.
- **Guía para el cliente:** `/guia`. **Aviso de privacidad:** `/privacidad`.

Variables en Render (Environment):

| Variable | Para qué |
|---|---|
| `LICENCIA_SECRETO` | Firma los códigos. Si la cambias, todos los códigos anteriores dejan de servir. |
| `ADMIN_CLAVE` | Clave del panel `/admin` (mínimo 12 caracteres). |
| `VENTA_INSTAGRAM` | Usuario de Instagram para los botones (sin @). Por defecto `braandon_espinoza`. |
| `VENTA_WHATSAPP` | Número con lada de país, por ejemplo `5215512345678`. Si está vacío, no sale el botón. |
| `VENTA_PAGO_LINK` | Link de pago de Mercado Pago (empieza con https://). Si está vacío, no sale el botón. |
| `VENTA_PRECIO` / `VENTA_PRECIO_ANTES` | Precio actual (por defecto $250) y precio regular tachado (por defecto vacío, sin descuento). |
| `VENTA_PROMO_HASTA` | Texto de fecha límite de la promoción, por ejemplo `31 de enero`. |

Sin `LICENCIA_SECRETO` (por ejemplo, en tu computadora), cualquiera puede crear partidas.

## Conexión

El juego usa WebSocket para ir en vivo. Si la red de alguien lo bloquea (algunas VPN, proxies o redes corporativas), cambia solo a consultas HTTP normales y sigue funcionando.

## Cambios futuros

Pídeselos a Claude: sube el cambio a este repositorio y lanza la publicación en Render (servicio `carrera-posada`). El servicio no se publica solo al subir cambios, porque Render no recibe avisos de este repositorio; hay que lanzar el despliegue desde Render o pedírselo a Claude.

## Configurar (sin tocar código)

En la sala de espera presiona **Configurar**. Ahí puedes:

- **Tiempo por ronda:** uno general (10 s por defecto) y, si quieres, uno distinto en cada ronda. Por defecto: árbol 20 s, rompecabezas 30 s, selfie 45 s y votación de selfies 15 s.
- **Puntos dobles:** se activan ronda por ronda (la última ronda los trae activados).
- **Bonificaciones del podio:** el texto que aparece para el 1.º, 2.º y 3.er lugar ($1,500, $1,000 y $500 por defecto).
- **Mensaje final:** el texto de agradecimiento que aparece al cerrar, en la pantalla grande y en los celulares.
- **Puntos:** puntos por acertar y bono máximo por rapidez.
- **Movimiento de la carrera:** en vivo (avanzan en cuanto ganan puntos) o al revelar (avanzan todos juntos).
- **Cuenta antes de cada ronda:** sin cuenta, 3 o 5 segundos (5 por defecto) para leer la pregunta antes de que se abran las opciones.
- **Racha:** +10 puntos desde la 3.ª respuesta correcta seguida (se puede apagar).
- **Importar preguntas de Kahoot (Excel):** sube el .xlsx de la plantilla oficial de Kahoot (Question, Answer 1–4, Time limit, Correct answer). Se agregan al final como preguntas; las que no tienen respuesta correcta válida se omiten con aviso. Si una pregunta de Kahoot tiene varias correctas, se toma la primera.
- **Rondas:** agregar, editar, duplicar, borrar y cambiar el orden.
- **Restaurar originales, Exportar e Importar** la configuración como archivo de respaldo.

Si tenías guardada una configuración de una versión anterior, la pantalla del anfitrión la reemplaza sola por la partida nueva de 20 rondas. La configuración se guarda en el navegador de la computadora del anfitrión y se manda al servidor en cada partida nueva. Solo se puede cambiar antes de iniciar o después de **Reiniciar**.

## Tipos de ronda

| Tipo | Cómo se juega | Puntos |
| --- | --- | --- |
| Pregunta | Opción múltiple, 2 a 4 opciones | Puntos por acertar + bono por rapidez |
| Adivina el villancico | La pantalla grande toca la melodía de un villancico de dominio público (Jingle Bells o Noche de paz), generada por el propio juego. Hay que activar el sonido y compartir el audio en Zoom | Igual que pregunta: entre antes adivinen, más puntos |
| Votación | Opinión del grupo | No da ni quita puntos |
| Elige la imagen | Las opciones son imágenes | Igual que pregunta |
| ¿Qué es esto? | Imagen muy de cerca en la pantalla grande; se elige en el celular | Igual que pregunta |
| Rompe la piñata | Tocar lo más rápido posible; la piñata de la pantalla se agrieta con los toques de todos | Hasta un tope; límite de 15 toques por segundo contra trampas |
| Reflejos | Tocar en cuanto aparezca ¡YA! | Más puntos entre más rápido; tocar antes resta un poco |
| Ordena | Acomodar 4 elementos (se pueden leer durante la cuenta) | Puntos parciales por cada uno en su lugar |
| Más cerca gana | Escribir un número | Más puntos entre más cerca del valor real |
| Rompecabezas | Imagen revuelta de 3×3 o 4×4; se tocan dos piezas para cambiarlas | Completo: puntos + bono por rapidez. A medias: puntos por pieza en su lugar. El servidor revisa cada movimiento |
| Selfie navideña | Cada quien se toma una selfie con el celular | Puntos por participar. La foto se vuelve su corredor y sale en el collage |
| Vota la mejor selfie | Cada celular ve 4 selfies al azar y vota | Puntos por votar + puntos por cada voto que recibe tu foto |
| Piensa como la mayoría | Sin respuesta correcta: hay que adivinar qué elegirá el grupo | Ganan quienes eligen lo mismo que la mayoría |
| La apuesta | Primero se ve solo el tema y se apuesta 0, 50, 100 o 200 (nunca más de lo que tienes); luego aparece la pregunta | Si aciertas ganas lo apostado además de los puntos; si fallas o no contestas, lo pierdes |
| Enciende el árbol | Todos tocan juntos; si dejan de tocar se apaga | Tres niveles: luces (30%), esferas (60%) y estrella (100% de los puntos) |

Para las imágenes puedes usar las ilustraciones incluidas o subir tus propias fotos. Las fotos se reducen solas antes de guardarse.

## El día del evento

1. **Unos 5 minutos antes**, abre la pantalla del anfitrión. El plan gratuito de Render apaga el servidor tras 15 minutos sin uso y tarda alrededor de un minuto en despertar.
2. Comparte pantalla en Zoom. Los participantes escanean el QR o abren el enlace y escriben un apodo.
3. Toca **Activar sonido** (los navegadores no dejan sonar nada hasta que se toca algo) y comparte el sonido de la computadora en Zoom. Presiona **Iniciar partida**. En cada ronda usa **Revelar respuesta** y luego **Siguiente ronda**. La barra espaciadora presiona el botón rojo.
4. Durante la partida, cada celular muestra a quién tiene justo arriba ("Estás a 23 pts de rebasar a Beto") y, al revelar, la carrera marca con flechas quién subió y quién bajó.
5. Al final, el cierre va en cinco pasos que el anfitrión avanza con el botón rojo:
   - **Repetición de la carrera** (unos 30 s): se reproduce todo el juego en el orden en que fueron contestando, con los rebases, los cambios de líder y la mayor remontada.
   - **Podio con tambores**: redoble y platillo para el 3.º y el 2.º, redoble largo para el 1.º, con sus bonificaciones y confeti. Después aparece la tabla completa con **Descargar resultados** (archivo .csv que abre en Excel). Mientras tanto, los celulares no muestran el lugar para no adelantar el resultado.
   - **Premios especiales**: Dedo más rápido, Racha imparable, Mejor selfie, Mayor remontada, Sin miedo (la apuesta más grande), Manos de piñata y Maestro del rompecabezas. Cada ganador también lo ve en su celular.
   - **El árbol de la posada**: las selfies se cuelgan una por una como esferas (del último lugar al primero), se encienden las luces y salen fuegos artificiales. El árbol se acomoda solo para 3, 50 u 80 personas. Al terminar, cada celular muestra el árbol con su lugar marcado y un botón para descargarlo.
   - **Mensaje final** de agradecimiento, también en los celulares, con el botón para descargar el árbol.
6. **Pausar** congela el reloj. **Terminar** salta al cierre (repetición y podio) en cualquier momento. **Reiniciar** pone a todos en 0 con las mismas personas. **Partida nueva** crea otro código.

## Reglas que el servidor hace cumplir

- Una sola respuesta por persona en cada ronda.
- Responder mal o no responder nunca saca a nadie ni le quita lo ganado (solo los reflejos restan un poco a quien toca antes).
- Solo el anfitrión, con su clave, puede controlar el juego.
- El anfitrión puede ocultar cualquier selfie con un toque (en la ronda de selfies).
- Si alguien recarga la página, vuelve con su apodo y sus puntos.

## Avisos

- **Selfies:** son opcionales y solo se usan dentro del juego. Se guardan en el servidor del juego mientras dura la partida y se borran solas (a más tardar 12 horas después).
- **Guardado:** el servidor guarda las partidas cada 3 segundos en un Key Value de Render (`REDIS_URL`). Si Render reinicia el servidor a media partida, al volver la partida sigue con los mismos puntos y la ronda en pausa; el anfitrión presiona **Reanudar**. Los jugadores se reconectan solos.
- El plan gratuito de Render apaga el servidor tras 15 minutos sin uso; el plan Starter lo evita.
- Música y efectos son originales, generados en el navegador; no usan canciones con derechos.

## Archivos

- `server.js`: servidor de tiempo real (Node.js + WebSocket).
- `public/rondas.js`: tipos de ronda, partida por defecto y validación.
- `public/imagenes.js`: ilustraciones originales (también son los personajes).
- `public/sonido.js`: música y efectos originales.
- `public/excel.js`: lector de Excel para importar de Kahoot, sin librerías externas.
- `public/anfitrion.html`, `public/jugar.html`, `public/index.html`: las pantallas.

## Probarlo en tu computadora

Con Node.js 18 o superior: `npm install` y luego `npm start`. Abre `http://localhost:3000/anfitrion`. Sin `REDIS_URL` funciona igual, solo sin guardado.
