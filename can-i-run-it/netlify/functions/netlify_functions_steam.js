// Función intermediaria de Netlify para Can I Run It (V1).
// Ruta: netlify/functions/steam.js
// Uso desde la página (mismo sitio, sin CORS):
//   /.netlify/functions/steam?term=cuphead   -> Steam storesearch
//   /.netlify/functions/steam?appid=268910   -> Steam appdetails
// Reglas de la spec: sin claves, sin guardar historial (no hay console.log
// del texto buscado ni base de datos), solo nombre/appid hacia Steam.

const TIEMPO_LIMITE_MS = 5000;
const LARGO_MAXIMO_TERMINO = 100;

// Responde siempre JSON y evita que el navegador guarde la respuesta.
function responder(codigo, datos) {
  return {
    statusCode: codigo,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    body: JSON.stringify(datos)
  };
}

// Consulta a Steam con límite de 5 segundos.
async function consultarSteam(url) {
  const controlador = new AbortController();
  const temporizador = setTimeout(() => controlador.abort(), TIEMPO_LIMITE_MS);
  try {
    return await fetch(url, { signal: controlador.signal });
  } finally {
    clearTimeout(temporizador);
  }
}

exports.handler = async (evento) => {
  if (evento.httpMethod !== 'GET') return responder(405, { error: 'Método no permitido' });

  const parametros = evento.queryStringParameters || {};
  let urlSteam;

  if (parametros.term) {
    // Búsqueda por nombre: solo se reenvía el texto, recortado.
    const termino = String(parametros.term).trim().slice(0, LARGO_MAXIMO_TERMINO);
    if (!termino) return responder(400, { error: 'Falta el nombre del juego' });
    urlSteam = 'https://store.steampowered.com/api/storesearch/?term=' +
      encodeURIComponent(termino) + '&l=spanish&cc=cl';
  } else if (parametros.appid) {
    // Detalles por appid: solo se aceptan dígitos (evita consultas raras).
    if (!/^\d{1,10}$/.test(String(parametros.appid))) return responder(400, { error: 'appid inválido' });
    urlSteam = 'https://store.steampowered.com/api/appdetails?appids=' +
      parametros.appid + '&l=spanish';
  } else {
    return responder(400, { error: 'Usa term o appid' });
  }

  try {
    const respuesta = await consultarSteam(urlSteam);
    if (!respuesta.ok) return responder(502, { error: 'Steam no respondió correctamente' });
    const datos = await respuesta.json();
    return responder(200, datos);
  } catch (error) {
    // Timeout o falla de red: el front-end pasa al respaldo local.
    return responder(504, { error: 'No se pudo conectar con Steam' });
  }
};
