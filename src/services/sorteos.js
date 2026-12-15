import { addDoc, collection, deleteDoc, doc, runTransaction } from 'firebase/firestore';
import {
    normalizarCupoYPremiosSorteo,
    obtenerPremioPorPosicion,
    obtenerSiguientePosicionDisponible,
    validarConfiguracionSorteo
} from '../utils/sorteos.ts';

/** Crea un nuevo sorteo validado en la colección `sorteos`. */
export async function crearSorteo(db, entrada, usuario = 'Administrador') {
    const config = validarConfiguracionSorteo(entrada);
    const ahora = new Date();
    const referencia = await addDoc(collection(db, 'sorteos'), {
        ...config,
        ganadores: [],
        creado_en: ahora,
        actualizado_en: ahora,
        creado_por: usuario,
        actualizado_por: usuario
    });
    return referencia.id;
}

/**
 * Actualiza nombre, fechas, monto por acción, cantidad de ganadores (1..3)
 * y premios, verificando en transacción que el cupo no sea menor a los ganadores ya registrados.
 */
export async function actualizarSorteo(db, sorteoId, entrada, usuario = 'Administrador') {
    if (!sorteoId) throw new Error('No se encontró el sorteo a actualizar.');
    const sorteoRef = doc(db, 'sorteos', sorteoId);
    const ahora = new Date();

    await runTransaction(db, async (transaccion) => {
        const snap = await transaccion.get(sorteoRef);
        if (!snap.exists()) {
            throw new Error('El sorteo que intentas editar ya no existe.');
        }
        const datosActuales = snap.data();
        const ganadoresActuales = Array.isArray(datosActuales.ganadores) ? datosActuales.ganadores : [];
        const config = validarConfiguracionSorteo(entrada, {
            ganadoresActualesCount: ganadoresActuales.length
        });

        // Si se corrigió el texto del premio de un puesto y el ganador aún tenía el premio anterior o vacío, mantenerlo sincronizado.
        const premiosPrevios = normalizarCupoYPremiosSorteo(datosActuales).premios;
        const ganadoresSincronizados = ganadoresActuales.map((g) => {
            const idx = Math.max(0, Number(g?.posicion || 1) - 1);
            const premioAnteriorPuesto = premiosPrevios[idx] || '';
            const premioNuevoPuesto = config.premios[idx] || config.premio;
            if (!g?.premio || g.premio === premioAnteriorPuesto) {
                return { ...g, premio: premioNuevoPuesto };
            }
            return g;
        });

        transaccion.update(sorteoRef, {
            ...config,
            ganadores: ganadoresSincronizados,
            actualizado_en: ahora,
            actualizado_por: usuario
        });
    });
}

/** Registra un nuevo ganador respetando el cupo (1, 2 o 3) y el premio del puesto. */
export async function registrarGanadorSorteo(db, sorteoId, resultadoEleccion, premioOtorgado = '', usuario = 'Administrador') {
    if (!sorteoId) throw new Error('Selecciona un sorteo válido.');
    const sorteoRef = doc(db, 'sorteos', sorteoId);
    const ahora = new Date();

    let ganadorGuardado = null;
    await runTransaction(db, async (transaccion) => {
        const snap = await transaccion.get(sorteoRef);
        if (!snap.exists()) {
            throw new Error('El sorteo ya no existe.');
        }
        const datos = snap.data();
        const actuales = Array.isArray(datos.ganadores) ? datos.ganadores : [];
        const { cantidad_ganadores } = normalizarCupoYPremiosSorteo(datos);

        const posicion = obtenerSiguientePosicionDisponible(actuales, cantidad_ganadores);
        if (posicion == null) {
            throw new Error(
                cantidad_ganadores === 1
                    ? 'Este sorteo ya tiene su ganador registrado. Usa "Repetir" si deseas volver a sortearlo.'
                    : `Ya se completaron los ${cantidad_ganadores} ganadores configurados para este sorteo.`
            );
        }

        const claveGanador = resultadoEleccion.ganador.clave;
        if (actuales.some((g) => String(g?.claveCliente ?? '').toLocaleLowerCase('es-CR') === claveGanador)) {
            throw new Error('Este cliente ya está registrado como ganador en otro puesto de este sorteo.');
        }

        const premioFinal = String(premioOtorgado || obtenerPremioPorPosicion(datos, posicion) || '').trim();
        if (!premioFinal) {
            throw new Error(`Indica qué premio ganó el ${posicion}° lugar antes de guardar el resultado.`);
        }

        const nuevoGanador = {
            id: `${ahora.getTime()}-${posicion}`,
            posicion,
            cliente: resultadoEleccion.ganador.cliente,
            claveCliente: resultadoEleccion.ganador.clave,
            telefono: resultadoEleccion.ganador.telefono || '',
            accionesAlSortear: resultadoEleccion.ganador.acciones,
            totalAccionesPool: resultadoEleccion.totalAccionesPool,
            numeroBoleto: resultadoEleccion.numeroBoleto,
            probabilidadPct: resultadoEleccion.probabilidadPct,
            premio: premioFinal.slice(0, 160),
            fechaSorteo: ahora.toISOString(),
            registrado_por: usuario
        };

        const ordenados = [...actuales, nuevoGanador].sort((a, b) => Number(a.posicion) - Number(b.posicion));
        ganadorGuardado = nuevoGanador;
        transaccion.update(sorteoRef, {
            ganadores: ordenados,
            actualizado_en: ahora,
            actualizado_por: usuario
        });
    });

    return ganadorGuardado;
}

/**
 * Reemplaza un ganador existente (al repetir un sorteo por error) en una sola
 * transacción, conservando su posición (1°, 2° o 3° lugar) sin importar si
 * resulta elegido otro cliente distinto o el mismo.
 */
export async function reemplazarGanadorSorteo(
    db,
    sorteoId,
    ganadorIdReemplazar,
    resultadoEleccion,
    premioOtorgado = '',
    usuario = 'Administrador'
) {
    if (!sorteoId || !ganadorIdReemplazar) {
        throw new Error('Selecciona el ganador que deseas volver a sortear.');
    }
    const sorteoRef = doc(db, 'sorteos', sorteoId);
    const ahora = new Date();

    let ganadorActualizado = null;
    await runTransaction(db, async (transaccion) => {
        const snap = await transaccion.get(sorteoRef);
        if (!snap.exists()) {
            throw new Error('El sorteo ya no existe.');
        }
        const datos = snap.data();
        const actuales = Array.isArray(datos.ganadores) ? datos.ganadores : [];
        const indice = actuales.findIndex((g) => g?.id === ganadorIdReemplazar);
        if (indice < 0) {
            throw new Error('El ganador que intentas repetir ya fue eliminado. Inicia un sorteo nuevo.');
        }

        const claveNuevo = resultadoEleccion.ganador.clave;
        const duplicadoEnOtroPuesto = actuales.some(
            (g, idx) => idx !== indice && String(g?.claveCliente ?? '').toLocaleLowerCase('es-CR') === claveNuevo
        );
        if (duplicadoEnOtroPuesto) {
            throw new Error('Este cliente ya ocupa otro lugar premiado en este sorteo.');
        }

        const anterior = actuales[indice];
        const posicion = anterior.posicion || indice + 1;
        const premioFinal = String(
            premioOtorgado || anterior.premio || obtenerPremioPorPosicion(datos, posicion) || ''
        ).trim();
        if (!premioFinal) {
            throw new Error(`Indica qué premio ganó el ${posicion}° lugar antes de guardar el resultado.`);
        }

        const reemplazo = {
            id: `${ahora.getTime()}-${posicion}`,
            posicion,
            cliente: resultadoEleccion.ganador.cliente,
            claveCliente: resultadoEleccion.ganador.clave,
            telefono: resultadoEleccion.ganador.telefono || '',
            accionesAlSortear: resultadoEleccion.ganador.acciones,
            totalAccionesPool: resultadoEleccion.totalAccionesPool,
            numeroBoleto: resultadoEleccion.numeroBoleto,
            probabilidadPct: resultadoEleccion.probabilidadPct,
            premio: premioFinal.slice(0, 160),
            fechaSorteo: ahora.toISOString(),
            registrado_por: usuario,
            repetido: true
        };

        const nuevosGanadores = actuales
            .map((g, idx) => (idx === indice ? reemplazo : g))
            .sort((a, b) => Number(a.posicion) - Number(b.posicion));
        ganadorActualizado = reemplazo;

        transaccion.update(sorteoRef, {
            ganadores: nuevosGanadores,
            actualizado_en: ahora,
            actualizado_por: usuario
        });
    });

    return ganadorActualizado;
}

/** Actualiza la descripción de lo que ganó un ganador específico (p. ej. al preparar la imagen). */
export async function actualizarPremioGanadorSorteo(db, sorteoId, ganadorId, premio, usuario = 'Administrador') {
    const premioLimpio = String(premio ?? '').trim().replace(/\s+/g, ' ');
    if (!sorteoId || !ganadorId) throw new Error('No se encontró el ganador a actualizar.');
    if (!premioLimpio) throw new Error('Indica qué premio ganó.');
    if (premioLimpio.length > 160) throw new Error('El premio no debe superar los 160 caracteres.');

    const sorteoRef = doc(db, 'sorteos', sorteoId);
    const ahora = new Date();

    await runTransaction(db, async (transaccion) => {
        const snap = await transaccion.get(sorteoRef);
        if (!snap.exists()) return;
        const actuales = Array.isArray(snap.data().ganadores) ? snap.data().ganadores : [];
        const actualizados = actuales.map((g) => (g?.id === ganadorId ? { ...g, premio: premioLimpio } : g));
        transaccion.update(sorteoRef, {
            ganadores: actualizados,
            actualizado_en: ahora,
            actualizado_por: usuario
        });
    });
}

/** Elimina un ganador registrado dejando libre su puesto para poder sortearlo nuevamente. */
export async function quitarGanadorSorteo(db, sorteoId, ganadorId, usuario = 'Administrador') {
    if (!sorteoId || !ganadorId) throw new Error('Faltan datos para quitar el ganador.');
    const sorteoRef = doc(db, 'sorteos', sorteoId);
    const ahora = new Date();

    await runTransaction(db, async (transaccion) => {
        const snap = await transaccion.get(sorteoRef);
        if (!snap.exists()) throw new Error('El sorteo ya no existe.');
        const actuales = Array.isArray(snap.data().ganadores) ? snap.data().ganadores : [];
        const restantes = actuales.filter((g) => g?.id !== ganadorId);

        transaccion.update(sorteoRef, {
            ganadores: restantes,
            actualizado_en: ahora,
            actualizado_por: usuario
        });
    });
}

/** Elimina por completo un sorteo de Firestore. */
export async function eliminarSorteo(db, sorteoId) {
    if (!sorteoId) throw new Error('No se encontró el sorteo a eliminar.');
    await deleteDoc(doc(db, 'sorteos', sorteoId));
}
