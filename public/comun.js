// Conexión WebSocket con reconexión automática
window.Conexion = function (alAbrir, alMensaje, alEstado) {
  let ws, intentos = 0, cerrado = false;
  function abrir() {
    const proto = location.protocol === "https:" ? "wss" : "ws";
    ws = new WebSocket(`${proto}://${location.host}/ws`);
    alEstado && alEstado("conectando");
    ws.onopen = () => { intentos = 0; alEstado && alEstado("ok"); alAbrir(); };
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } alMensaje(m); };
    ws.onclose = () => { if (cerrado) return; alEstado && alEstado("caida"); setTimeout(abrir, Math.min(5000, 600 * ++intentos)); };
    ws.onerror = () => { try { ws.close(); } catch (x) {} };
  }
  abrir();
  // Latido cada 4 minutos para que el hosting gratuito no apague el servidor mientras se juega
  setInterval(() => { if (ws && ws.readyState === 1) ws.send('{"t":"latido"}'); }, 240000);
  return {
    enviar(m) { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(m)); return true; } return false; },
    cerrar() { cerrado = true; try { ws.close(); } catch (x) {} }
  };
};
window.esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
window.guardar = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
window.leer = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
window.LETRAS = "ABCD";
