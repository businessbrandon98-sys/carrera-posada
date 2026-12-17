# La Carrera de la Posada

Juego navideño multijugador en vivo. Cada persona juega desde su celular y su corredor avanza en la pantalla del anfitrión. Nadie necesita cuenta: solo un apodo.

## Enlaces

- **Pantalla del anfitrión (la que proyectas):** https://carrera-posada.onrender.com/anfitrion
- **Enlace para participantes:** https://carrera-posada.onrender.com/jugar — la pantalla del anfitrión lo muestra junto con un QR que ya incluye el código.

## Conexión

El juego usa WebSocket para ir en vivo. Si la red de alguien lo bloquea (algunas VPN, proxies o redes corporativas), cambia solo a consultas HTTP normales y sigue funcionando.

## Cambios futuros

Pídeselos a Claude: sube el cambio a este repositorio y lanza la publicación en Render (servicio `carrera-posada`). El servicio no se publica solo al subir cambios, porque Render no recibe avisos de este repositorio; hay que lanzar el despliegue desde Render o pedírselo a Claude.

## Configurar (sin tocar código)

En la sala de espera presiona **Configurar**. Ahí puedes:

- **Tiempo por ronda:** uno general y, si quieres, uno distinto en cada ronda.
- **Puntos:** puntos por acertar y bono máximo por rapidez.
- **Movimiento de la carrera:** en vivo (avanzan en cuanto ganan puntos) o al revelar (avanzan todos juntos).
- **Rondas:** agregar, editar, duplicar, borrar y cambiar el orden.
- **Restaurar originales, Exportar e Importar** la configuración como archivo de respaldo.

La configuración se guarda en el navegador de la computadora del anfitrión y se manda al servidor en cada partida nueva. Solo se puede cambiar antes de iniciar o después de **Reiniciar**.

## Tipos de ronda

| Tipo | Cómo se juega | Puntos |
| --- | --- | --- |
| Pregunta | Opción múltiple, 2 a 4 opciones | Puntos por acertar + bono por rapidez |
| Votación | Opinión del grupo | No da ni quita puntos |
| Elige la imagen | Las opciones son imágenes | Igual que pregunta |
| ¿Qué es esto? | Imagen muy de cerca en la pantalla grande; se elige en el celular | Igual que pregunta |
| Tap tap | Tocar lo más rápido posible | Hasta un tope; límite de 15 toques por segundo contra trampas |
| Reflejos | Tocar en cuanto aparezca ¡YA! | Más puntos entre más rápido; tocar antes resta un poco |
| Ordena | Acomodar 4 elementos | Puntos parciales por cada uno en su lugar |
| Más cerca gana | Escribir un número | Más puntos entre más cerca del valor real |
| Reto grupal | Todos tocan para encender el árbol | Si llegan a la meta, cada participante gana los mismos puntos |

Para las imágenes puedes usar las ilustraciones incluidas o subir tus propias fotos. Las fotos se reducen solas antes de guardarse.

## El día del evento

1. **Unos 5 minutos antes**, abre la pantalla del anfitrión. El plan gratuito de Render apaga el servidor tras 15 minutos sin uso y tarda alrededor de un minuto en despertar.
2. Comparte pantalla en Zoom. Los participantes escanean el QR o abren el enlace y escriben un apodo.
3. Presiona **Iniciar partida**. En cada ronda usa **Revelar respuesta** y luego **Siguiente ronda**. La barra espaciadora presiona el botón amarillo.
4. **Pausar** congela el reloj. **Terminar** lleva al podio en cualquier momento. **Reiniciar** pone a todos en 0 con las mismas personas. **Partida nueva** crea otro código.

## Reglas que el servidor hace cumplir

- Una sola respuesta por persona en cada ronda.
- Responder mal o no responder nunca saca a nadie ni le quita lo ganado (solo los reflejos restan un poco a quien toca antes).
- Solo el anfitrión, con su clave, puede controlar el juego.
- Si alguien recarga la página, vuelve con su apodo y sus puntos.

## Avisos

- El plan gratuito de Render puede reiniciar el servidor en cualquier momento; si pasa durante el juego, se pierde la partida en curso (la configuración no, porque está en tu navegador). El plan Starter de Render evita que se apague.

## Archivos

- `server.js`: servidor de tiempo real (Node.js + WebSocket).
- `public/rondas.js`: tipos de ronda, partida por defecto y validación.
- `public/imagenes.js`: ilustraciones originales.
- `public/anfitrion.html`, `public/jugar.html`, `public/index.html`: las pantallas.

## Probarlo en tu computadora

Con Node.js 18 o superior: `npm install` y luego `npm start`. Abre `http://localhost:3000/anfitrion`.
