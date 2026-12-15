// Convierte errores internos (Firebase, red, navegador) en textos que una persona
// sin conocimientos técnicos pueda entender. Los mensajes escritos por la propia
// aplicación (validaciones) se conservan tal cual.

const MENSAJES_POR_CODIGO = {
    unavailable: 'No hay conexión en este momento. Revisa tu internet e inténtalo de nuevo.',
    'deadline-exceeded': 'La operación tardó demasiado. Revisa tu internet e inténtalo de nuevo.',
    'permission-denied': 'No tienes permiso para realizar esta acción. Cierra sesión y vuelve a entrar.',
    unauthenticated: 'Tu sesión terminó. Inicia sesión de nuevo.',
    'resource-exhausted': 'Hay demasiadas solicitudes en este momento. Espera un momento e inténtalo de nuevo.',
    aborted: 'Los datos cambiaron mientras guardabas. Vuelve a intentarlo.',
    'failed-precondition': 'No se pudo completar la acción en este momento. Vuelve a intentarlo.',
    'not-found': 'No se encontró la información. Puede que ya no exista.'
};

const PATRON_TECNICO = /firebase|firestore|missing or insufficient|permission|fetch|network|quota|indexeddb|serviceworker|service worker|\bundefined\b|\bnull\b|\bjson\b|\bapi\b|\btoken\b|https?:\/\//i;

function codigoLimpio(error) {
    return String(error?.code || '').replace(/^(firestore|auth|functions)\//, '');
}

/**
 * Devuelve un texto apto para mostrar a una persona usuaria.
 * @param {unknown} error - el error capturado.
 * @param {string} respaldo - texto a mostrar si el error es técnico o desconocido.
 */
export function mensajeParaUsuario(error, respaldo = 'No se pudo completar la acción. Inténtalo de nuevo.') {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return 'No hay conexión a internet. Conéctate e inténtalo de nuevo.';
    }
    const codigo = codigoLimpio(error);
    if (MENSAJES_POR_CODIGO[codigo]) return MENSAJES_POR_CODIGO[codigo];

    const texto = String(error?.message || '').trim();
    if (!texto || PATRON_TECNICO.test(texto) || error?.name === 'FirebaseError') return respaldo;
    return texto;
}
