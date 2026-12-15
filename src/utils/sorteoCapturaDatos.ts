import { formatoColones } from './formato.js';
import { formatoFechaLegible, obtenerFechaLocal } from './fecha.js';
import {
    normalizarCupoYPremiosSorteo,
    obtenerPremioPorPosicion,
    type GanadorSorteo
} from './sorteos.ts';

export interface DatosCapturaGanador {
    encabezadoPuesto: string;
    nombreSorteo: string;
    periodoTexto: string;
    cliente: string;
    premio: string;
    accionGanadora: string;
    detalleAcciones: string;
    fechaSorteoTexto: string;
    nombreArchivo: string;
}

const limpiarTexto = (valor: unknown): string =>
    String(valor ?? '').trim().replace(/\s+/g, ' ');

function formatearFechaCortaSorteo(fechaISO?: string | null): string {
    if (!fechaISO) return formatoFechaLegible(obtenerFechaLocal());
    if (/^\d{4}-\d{2}-\d{2}$/.test(fechaISO)) return formatoFechaLegible(fechaISO);
    const fecha = new Date(fechaISO);
    if (Number.isNaN(fecha.getTime())) return formatoFechaLegible(obtenerFechaLocal());
    return formatoFechaLegible(obtenerFechaLocal(fecha));
}

/**
 * Valida y estructura todos los textos que se pintan en la imagen/captura PNG
 * del ganador de un sorteo, exigiendo que se haya indicado qué premio ganó.
 */
export function prepararDatosCapturaGanador(
    sorteo: {
        nombre?: unknown;
        fecha_inicio?: unknown;
        fecha_fin?: unknown;
        monto_accion?: unknown;
        cantidad_ganadores?: unknown;
        premios?: unknown;
        premio?: unknown;
        ganadores?: readonly unknown[] | null;
    } | null | undefined,
    ganador: Partial<GanadorSorteo> | null | undefined,
    premioConfirmado?: unknown
): DatosCapturaGanador {
    if (!sorteo || !ganador) {
        throw new Error('Faltan los datos del sorteo o del ganador para crear la imagen.');
    }

    const cliente = limpiarTexto(ganador.cliente);
    if (!cliente) {
        throw new Error('El ganador no tiene un nombre válido.');
    }

    const posicion = Math.max(1, Math.trunc(Number(ganador.posicion) || 1));
    const { cantidad_ganadores } = normalizarCupoYPremiosSorteo(sorteo);
    const premioResuelto = limpiarTexto(
        premioConfirmado !== undefined
            ? premioConfirmado
            : (ganador.premio || obtenerPremioPorPosicion(sorteo, posicion))
    );

    if (!premioResuelto) {
        throw new Error('Indica qué premio ganó antes de generar la imagen.');
    }
    if (premioResuelto.length > 160) {
        throw new Error('La descripción del premio no debe superar los 160 caracteres.');
    }

    const nombreSorteo = limpiarTexto(sorteo.nombre) || 'Sorteo MASUCRI';
    const inicio = formatoFechaLegible(String(sorteo.fecha_inicio ?? '').trim());
    const fin = formatoFechaLegible(String(sorteo.fecha_fin ?? '').trim());
    const periodoTexto = inicio && fin ? `Vigencia: ${inicio} al ${fin}` : 'Sorteo de clientes MASUCRI';

    const encabezadoPuesto = cantidad_ganadores === 1
        ? 'GANADOR OFICIAL DEL SORTEO'
        : `GANADOR OFICIAL · ${posicion}.° LUGAR`;

    const boleto = Math.max(1, Math.trunc(Number(ganador.numeroBoleto) || 1));
    const accionesCliente = Math.max(1, Math.trunc(Number(ganador.accionesAlSortear) || 1));
    const montoAccion = Number(sorteo.monto_accion) > 0 ? formatoColones(Number(sorteo.monto_accion)) : '';
    const textoAcciones = accionesCliente === 1 ? '1 acción acumulada' : `${accionesCliente} acciones acumuladas`;
    const detalleAcciones = montoAccion ? `${textoAcciones} (${montoAccion} c/u)` : textoAcciones;

    const slugCliente = cliente
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60) || 'ganador';

    return {
        encabezadoPuesto,
        nombreSorteo,
        periodoTexto,
        cliente,
        premio: premioResuelto,
        accionGanadora: `Acción #${boleto}`,
        detalleAcciones,
        fechaSorteoTexto: formatearFechaCortaSorteo(ganador.fechaSorteo),
        nombreArchivo: `Ganador_Sorteo_MASUCRI_${posicion}L_${slugCliente}.png`
    };
}
