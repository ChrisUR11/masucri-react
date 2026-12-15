import { aCentavos, deCentavos, tieneMaximoDosDecimales } from './dinero.ts';
import { esFechaISOValida, formatoFechaLegible, obtenerFechaLocal } from './fecha.js';

export type EstadoTemporalSorteo = 'programado' | 'activo' | 'finalizado';
export type CantidadGanadoresSorteo = 1 | 2 | 3;

export const MAX_GANADORES_SORTEO = 3;

export interface PagoHistorialFuente {
    fecha?: string | null;
    monto?: unknown;
    metodo?: string | null;
    movimiento_id?: string | null;
    anulado?: boolean | null;
}

export interface PedidoSorteoFuente {
    id?: string | null;
    cliente?: string | null;
    telefono?: string | null;
    producto?: string | null;
    estado?: string | null;
    monto_pagado?: unknown;
    fecha_solicitud?: string | null;
    fecha_cierre?: string | null;
    historial_pagos?: readonly PagoHistorialFuente[] | null;
}

export interface MovimientoSorteoFuente {
    id?: string | null;
    pedido_id?: string | null;
    tipo?: string | null;
    fecha?: string | null;
    monto?: unknown;
    metodo_pago?: string | null;
    entidad?: string | null;
    descripcion?: string | null;
    anulado?: boolean | null;
}

export interface GanadorSorteo {
    id: string;
    posicion: number;
    cliente: string;
    claveCliente: string;
    telefono: string;
    accionesAlSortear: number;
    totalAccionesPool: number;
    numeroBoleto: number;
    probabilidadPct: number;
    premio: string;
    fechaSorteo: string;
}

export interface ConfiguracionSorteoInput {
    nombre?: unknown;
    cantidad_ganadores?: unknown;
    premios?: unknown;
    premio?: unknown;
    fecha_inicio?: unknown;
    fecha_fin?: unknown;
    monto_accion?: unknown;
}

export interface ConfiguracionSorteoValidada {
    nombre: string;
    cantidad_ganadores: CantidadGanadoresSorteo;
    premios: string[];
    premio: string;
    fecha_inicio: string;
    fecha_fin: string;
    monto_accion: number;
}

export interface SorteoDocumento extends ConfiguracionSorteoValidada {
    id?: string;
    ganadores?: readonly GanadorSorteo[] | null;
}

export interface DetallePagoSorteo {
    pedidoId: string;
    producto: string;
    fecha: string;
    monto: number;
    metodo: string;
}

export interface ParticipanteSorteo {
    clave: string;
    cliente: string;
    telefono: string;
    esAnonimo: boolean;
    cantidadPagos: number;
    totalPagado: number;
    acciones: number;
    fondo: number;
    faltanteSiguiente: number;
    progresoSiguientePct: number;
    boletoInicio: number | null;
    boletoFin: number | null;
    probabilidadPct: number;
    ultimaFechaPago: string;
    pagos: DetallePagoSorteo[];
}

export interface ResumenParticipacionSorteo {
    montoAccion: number;
    fechaInicio: string;
    fechaFin: string;
    participantes: ParticipanteSorteo[];
    elegibles: ParticipanteSorteo[];
    conFondoSinAccion: ParticipanteSorteo[];
    totalParticipantesConPagos: number;
    totalClientesConAcciones: number;
    totalAcciones: number;
    totalRecaudadoPeriodo: number;
    totalFondoAcumulado: number;
}

export interface ResultadoEleccionGanador {
    ganador: ParticipanteSorteo;
    numeroBoleto: number;
    totalAccionesPool: number;
    probabilidadPct: number;
    posicion: number;
}

const normalizarTexto = (valor: unknown): string =>
    String(valor ?? '').trim().replace(/\s+/g, ' ');

const claveClienteNormalizada = (nombre: string): string =>
    (nombre || 'Anónimo').toLocaleLowerCase('es-CR');

const dentroDeRango = (fecha: string, inicio: string, fin: string): boolean =>
    Boolean(fecha) && esFechaISOValida(fecha) && fecha >= inicio && fecha <= fin;

/** Normaliza el cupo (1 a 3) y la lista de premios incluso en sorteos anteriores. */
export function normalizarCupoYPremiosSorteo(sorteo?: {
    cantidad_ganadores?: unknown;
    premios?: unknown;
    premio?: unknown;
    ganadores?: readonly unknown[] | null;
} | null): { cantidad_ganadores: CantidadGanadoresSorteo; premios: string[] } {
    const ganadoresCount = Array.isArray(sorteo?.ganadores) ? sorteo.ganadores.length : 0;
    const bruto = Number(sorteo?.cantidad_ganadores);
    const base = Number.isInteger(bruto) && bruto >= 1 && bruto <= MAX_GANADORES_SORTEO
        ? bruto
        : Math.min(MAX_GANADORES_SORTEO, Math.max(1, ganadoresCount || 1));
    const cantidad_ganadores = base as CantidadGanadoresSorteo;

    const listaOrigen = Array.isArray(sorteo?.premios) ? sorteo.premios : [];
    const premioPrincipal = normalizarTexto(sorteo?.premio);
    const premios = Array.from({ length: cantidad_ganadores }, (_, idx) => {
        const desdeLista = normalizarTexto(listaOrigen[idx]);
        if (desdeLista) return desdeLista;
        return idx === 0 ? premioPrincipal : '';
    });

    return { cantidad_ganadores, premios };
}

/** Obtiene el premio configurado para una posición específica (1°, 2° o 3° lugar). */
export function obtenerPremioPorPosicion(
    sorteo: { cantidad_ganadores?: unknown; premios?: unknown; premio?: unknown } | null | undefined,
    posicion: number
): string {
    const { premios } = normalizarCupoYPremiosSorteo(sorteo);
    const idx = Math.max(0, Number(posicion || 1) - 1);
    return premios[idx] || premios[0] || normalizarTexto(sorteo?.premio);
}

/** Determina el siguiente lugar libre (1..cantidad_ganadores) o null si el cupo ya se completó. */
export function obtenerSiguientePosicionDisponible(
    ganadoresPrevios: readonly Pick<GanadorSorteo, 'posicion'>[] = [],
    cantidadGanadores: number = 1
): number | null {
    const limite = Math.min(MAX_GANADORES_SORTEO, Math.max(1, Math.trunc(Number(cantidadGanadores) || 1)));
    if (ganadoresPrevios.length >= limite) return null;

    const ocupadas = new Set(
        ganadoresPrevios.map((g) => Number(g?.posicion)).filter((n) => Number.isInteger(n) && n >= 1)
    );
    for (let pos = 1; pos <= limite; pos++) {
        if (!ocupadas.has(pos)) return pos;
    }
    return null;
}

/** Valida los campos editables de un sorteo antes de guardarlos en Firestore. */
export function validarConfiguracionSorteo(
    entrada: ConfiguracionSorteoInput,
    opciones: { ganadoresActualesCount?: number } = {}
): ConfiguracionSorteoValidada {
    const nombre = normalizarTexto(entrada?.nombre);
    const fecha_inicio = String(entrada?.fecha_inicio ?? '').trim();
    const fecha_fin = String(entrada?.fecha_fin ?? '').trim();
    const montoBruto = entrada?.monto_accion;

    const cantidadBruta = entrada?.cantidad_ganadores === undefined || entrada?.cantidad_ganadores === ''
        ? 1
        : Number(entrada.cantidad_ganadores);

    if (!nombre) {
        throw new Error('Ingresa un nombre para identificar el sorteo.');
    }
    if (nombre.length > 100) {
        throw new Error('El nombre del sorteo no debe superar los 100 caracteres.');
    }
    if (!Number.isInteger(cantidadBruta) || cantidadBruta < 1 || cantidadBruta > MAX_GANADORES_SORTEO) {
        throw new Error('La cantidad de ganadores debe ser 1, 2 o 3.');
    }
    const cantidad_ganadores = cantidadBruta as CantidadGanadoresSorteo;

    const ganadoresActualesCount = Math.max(0, Math.trunc(Number(opciones.ganadoresActualesCount) || 0));
    if (ganadoresActualesCount > cantidad_ganadores) {
        throw new Error(
            `Este sorteo ya tiene ${ganadoresActualesCount} ganadores registrados. Quita los ganadores adicionales antes de reducir el cupo a ${cantidad_ganadores}.`
        );
    }

    const fuentePremios = Array.isArray(entrada?.premios) ? entrada.premios : [entrada?.premio];
    const premios: string[] = [];
    for (let i = 0; i < cantidad_ganadores; i++) {
        const textoPremio = normalizarTexto(fuentePremios[i]);
        if (!textoPremio) {
            throw new Error(
                cantidad_ganadores === 1
                    ? 'Ingresa qué premio ganará la persona favorecida.'
                    : `Ingresa qué premio ganará el ${i + 1}° lugar.`
            );
        }
        if (textoPremio.length > 160) {
            throw new Error(
                cantidad_ganadores === 1
                    ? 'La descripción del premio no debe superar los 160 caracteres.'
                    : `El premio del ${i + 1}° lugar no debe superar los 160 caracteres.`
            );
        }
        premios.push(textoPremio);
    }

    if (!esFechaISOValida(fecha_inicio)) {
        throw new Error('Ingresa una fecha de inicio válida.');
    }
    if (!esFechaISOValida(fecha_fin)) {
        throw new Error('Ingresa una fecha final válida.');
    }
    if (fecha_fin < fecha_inicio) {
        throw new Error('La fecha final no puede ser anterior a la fecha de inicio.');
    }

    if (montoBruto === '' || montoBruto == null) {
        throw new Error('Ingresa el monto por acción en colones.');
    }
    const montoNumero = Number(montoBruto);
    const montoCentavos = aCentavos(montoNumero);
    if (!tieneMaximoDosDecimales(montoNumero) || montoCentavos <= 0) {
        throw new Error('El monto por acción debe ser mayor a cero y tener máximo dos decimales.');
    }

    return {
        nombre,
        cantidad_ganadores,
        premios,
        premio: premios[0],
        fecha_inicio,
        fecha_fin,
        monto_accion: deCentavos(montoCentavos)
    };
}

/** Clasifica si un sorteo está programado, activo hoy o ya finalizó por fechas. */
export function obtenerEstadoTemporalSorteo(
    sorteo: Pick<ConfiguracionSorteoValidada, 'fecha_inicio' | 'fecha_fin'>,
    hoy: string = obtenerFechaLocal()
): EstadoTemporalSorteo {
    if (hoy < sorteo.fecha_inicio) return 'programado';
    if (hoy > sorteo.fecha_fin) return 'finalizado';
    return 'activo';
}

interface PagoExtraidoCentavos {
    fecha: string;
    montoCentavos: number;
    metodo: string;
}

/**
 * Extrae los pagos vigentes de un pedido no cancelado sin duplicar entre
 * `historial_pagos` y `movimientos`, manteniendo compatibilidad con pedidos antiguos.
 */
export function extraerPagosVigentesPedido(
    pedido: PedidoSorteoFuente,
    movimientosPedido: readonly MovimientoSorteoFuente[] = []
): PagoExtraidoCentavos[] {
    if (!pedido || pedido.estado === 'Cancelado') return [];

    const resultado: PagoExtraidoCentavos[] = [];
    const movimientosPorId = new Map<string, MovimientoSorteoFuente>();
    movimientosPedido.forEach((mov) => {
        if (mov?.id) movimientosPorId.set(mov.id, mov);
    });

    const movimientosUsados = new Set<number>();
    const historial = Array.isArray(pedido.historial_pagos) ? pedido.historial_pagos : [];
    let sumaRegistradaCentavos = 0;

    for (const pago of historial) {
        if (!pago || pago.anulado) continue;
        if (pago.movimiento_id) {
            const movAsociado = movimientosPorId.get(pago.movimiento_id);
            if (movAsociado?.anulado) continue;
            const idx = movimientosPedido.findIndex((m) => m?.id === pago.movimiento_id);
            if (idx >= 0) movimientosUsados.add(idx);
        }

        const montoCentavos = aCentavos(pago.monto);
        const fecha = String(pago.fecha ?? '').trim();
        if (!tieneMaximoDosDecimales(pago.monto) || montoCentavos <= 0 || !esFechaISOValida(fecha)) {
            continue;
        }

        if (!pago.movimiento_id) {
            const idxCoincidente = movimientosPedido.findIndex((m, idx) =>
                !movimientosUsados.has(idx)
                && !m?.anulado
                && m?.tipo === 'entrada'
                && m?.fecha === fecha
                && tieneMaximoDosDecimales(m?.monto)
                && aCentavos(m?.monto) === montoCentavos
            );
            if (idxCoincidente >= 0) movimientosUsados.add(idxCoincidente);
        }

        sumaRegistradaCentavos += montoCentavos;
        resultado.push({
            fecha,
            montoCentavos,
            metodo: normalizarTexto(pago.metodo) || 'Registrado'
        });
    }

    // Movimientos vinculados al pedido que no estaban listados en historial_pagos (datos de transición).
    movimientosPedido.forEach((mov, idx) => {
        if (movimientosUsados.has(idx)) return;
        if (!mov || mov.anulado || mov.tipo !== 'entrada') return;
        const montoCentavos = aCentavos(mov.monto);
        const fecha = String(mov.fecha ?? '').trim();
        if (!tieneMaximoDosDecimales(mov.monto) || montoCentavos <= 0 || !esFechaISOValida(fecha)) {
            return;
        }
        sumaRegistradaCentavos += montoCentavos;
        resultado.push({
            fecha,
            montoCentavos,
            metodo: normalizarTexto(mov.metodo_pago) || 'Registrado'
        });
    });

    // Respaldo para pedidos históricos anteriores a `historial_pagos` y `pedido_id`.
    const totalPagadoPedidoCentavos = tieneMaximoDosDecimales(pedido.monto_pagado)
        ? Math.max(0, aCentavos(pedido.monto_pagado))
        : 0;
    const remanenteHistorico = totalPagadoPedidoCentavos - sumaRegistradaCentavos;
    if (remanenteHistorico > 0) {
        const fechaRespaldo = String(pedido.fecha_cierre || pedido.fecha_solicitud || '').trim();
        if (esFechaISOValida(fechaRespaldo)) {
            resultado.push({
                fecha: fechaRespaldo,
                montoCentavos: remanenteHistorico,
                metodo: 'Pago histórico'
            });
        }
    }

    return resultado;
}

/**
 * Calcula acciones completas y saldo a fondo en centavos por cliente para un sorteo.
 * Ejemplo: monto_accion = 2000 y pagos acumulados = 11000 -> 5 acciones y 1000 a fondo.
 */
export function calcularParticipacionSorteo(
    pedidos: readonly PedidoSorteoFuente[] = [],
    movimientos: readonly MovimientoSorteoFuente[] = [],
    sorteo: Pick<ConfiguracionSorteoValidada, 'fecha_inicio' | 'fecha_fin' | 'monto_accion'>
): ResumenParticipacionSorteo {
    const fechaInicio = String(sorteo?.fecha_inicio ?? '').trim();
    const fechaFin = String(sorteo?.fecha_fin ?? '').trim();
    const montoAccionCentavos = aCentavos(sorteo?.monto_accion);

    if (
        !esFechaISOValida(fechaInicio)
        || !esFechaISOValida(fechaFin)
        || fechaFin < fechaInicio
        || !tieneMaximoDosDecimales(sorteo?.monto_accion)
        || montoAccionCentavos <= 0
    ) {
        return {
            montoAccion: 0,
            fechaInicio,
            fechaFin,
            participantes: [],
            elegibles: [],
            conFondoSinAccion: [],
            totalParticipantesConPagos: 0,
            totalClientesConAcciones: 0,
            totalAcciones: 0,
            totalRecaudadoPeriodo: 0,
            totalFondoAcumulado: 0
        };
    }

    const movimientosPorPedido = new Map<string, MovimientoSorteoFuente[]>();
    movimientos.forEach((mov) => {
        const pedidoId = String(mov?.pedido_id ?? '').trim();
        if (!pedidoId) return;
        const lista = movimientosPorPedido.get(pedidoId);
        if (lista) lista.push(mov);
        else movimientosPorPedido.set(pedidoId, [mov]);
    });

    interface AcumuladorCliente {
        clave: string;
        cliente: string;
        telefono: string;
        fechaTelefono: string;
        esAnonimo: boolean;
        totalPagadoCentavos: number;
        ultimaFechaPago: string;
        pagos: DetallePagoSorteo[];
    }

    const porCliente = new Map<string, AcumuladorCliente>();

    pedidos.forEach((pedido) => {
        if (!pedido || pedido.estado === 'Cancelado') return;

        const pedidoId = String(pedido.id ?? '').trim();
        const movsVinculados = pedidoId ? (movimientosPorPedido.get(pedidoId) ?? []) : [];
        const pagosVigentes = extraerPagosVigentesPedido(pedido, movsVinculados)
            .filter((pago) => dentroDeRango(pago.fecha, fechaInicio, fechaFin));

        if (pagosVigentes.length === 0) return;

        const nombreLimpio = normalizarTexto(pedido.cliente);
        const clave = claveClienteNormalizada(nombreLimpio);
        if (!nombreLimpio || clave === 'anónimo' || clave === 'anonimo') return;

        const clienteMostrar = nombreLimpio;
        const esAnonimo = false;
        const telefonoPedido = normalizarTexto(pedido.telefono);
        const productoPedido = normalizarTexto(pedido.producto) || 'Pedido MASUCRI';

        if (!porCliente.has(clave)) {
            porCliente.set(clave, {
                clave,
                cliente: clienteMostrar,
                telefono: '',
                fechaTelefono: '',
                esAnonimo,
                totalPagadoCentavos: 0,
                ultimaFechaPago: '',
                pagos: []
            });
        }

        const acum = porCliente.get(clave)!;
        pagosVigentes.forEach((pago) => {
            acum.totalPagadoCentavos += pago.montoCentavos;
            if (!acum.ultimaFechaPago || pago.fecha > acum.ultimaFechaPago) {
                acum.ultimaFechaPago = pago.fecha;
            }
            if (telefonoPedido && (!acum.telefono || pago.fecha >= acum.fechaTelefono)) {
                acum.telefono = telefonoPedido;
                acum.fechaTelefono = pago.fecha;
            }
            acum.pagos.push({
                pedidoId,
                producto: productoPedido,
                fecha: pago.fecha,
                monto: deCentavos(pago.montoCentavos),
                metodo: pago.metodo
            });
        });
    });

    const preliminares = [...porCliente.values()]
        .filter((item) => item.totalPagadoCentavos > 0)
        .map((item) => {
            const acciones = Math.floor(item.totalPagadoCentavos / montoAccionCentavos);
            const fondoCentavos = item.totalPagadoCentavos % montoAccionCentavos;
            const faltanteCentavos = montoAccionCentavos - fondoCentavos;
            const progresoSiguientePct = Math.floor((fondoCentavos * 100) / montoAccionCentavos);
            const pagosOrdenados = [...item.pagos].sort((a, b) => b.fecha.localeCompare(a.fecha));

            return {
                clave: item.clave,
                cliente: item.cliente,
                telefono: item.telefono,
                esAnonimo: item.esAnonimo,
                cantidadPagos: pagosOrdenados.length,
                totalPagadoCentavos: item.totalPagadoCentavos,
                totalPagado: deCentavos(item.totalPagadoCentavos),
                acciones,
                fondoCentavos,
                fondo: deCentavos(fondoCentavos),
                faltanteSiguiente: deCentavos(faltanteCentavos),
                progresoSiguientePct,
                ultimaFechaPago: item.ultimaFechaPago,
                pagos: pagosOrdenados
            };
        })
        .sort((a, b) =>
            Number(a.esAnonimo) - Number(b.esAnonimo)
            || b.acciones - a.acciones
            || b.fondoCentavos - a.fondoCentavos
            || b.totalPagadoCentavos - a.totalPagadoCentavos
            || a.cliente.localeCompare(b.cliente, 'es-CR')
        );

    let totalAcciones = 0;
    let totalRecaudadoCentavos = 0;
    let totalFondoCentavos = 0;

    preliminares.forEach((p) => {
        totalRecaudadoCentavos += p.totalPagadoCentavos;
        totalFondoCentavos += p.fondoCentavos;
        if (!p.esAnonimo) {
            totalAcciones += p.acciones;
        }
    });

    let cursorBoleto = 1;
    const participantes: ParticipanteSorteo[] = preliminares.map((p) => {
        const participaEnTombola = !p.esAnonimo && p.acciones > 0;
        const boletoInicio = participaEnTombola ? cursorBoleto : null;
        const boletoFin = participaEnTombola ? cursorBoleto + p.acciones - 1 : null;
        if (participaEnTombola) {
            cursorBoleto += p.acciones;
        }
        const probabilidadPct = participaEnTombola && totalAcciones > 0
            ? Number(((p.acciones / totalAcciones) * 100).toFixed(2))
            : 0;

        return {
            clave: p.clave,
            cliente: p.cliente,
            telefono: p.telefono,
            esAnonimo: p.esAnonimo,
            cantidadPagos: p.cantidadPagos,
            totalPagado: p.totalPagado,
            acciones: p.esAnonimo ? 0 : p.acciones,
            fondo: p.esAnonimo ? p.totalPagado : p.fondo,
            faltanteSiguiente: p.faltanteSiguiente,
            progresoSiguientePct: p.progresoSiguientePct,
            boletoInicio,
            boletoFin,
            probabilidadPct,
            ultimaFechaPago: p.ultimaFechaPago,
            pagos: p.pagos
        };
    });

    const elegibles = participantes.filter((p) => !p.esAnonimo && p.acciones > 0);
    const conFondoSinAccion = participantes.filter((p) => !p.esAnonimo && p.acciones === 0 && p.fondo > 0);

    return {
        montoAccion: deCentavos(montoAccionCentavos),
        fechaInicio,
        fechaFin,
        participantes,
        elegibles,
        conFondoSinAccion,
        totalParticipantesConPagos: participantes.filter((p) => !p.esAnonimo).length,
        totalClientesConAcciones: elegibles.length,
        totalAcciones,
        totalRecaudadoPeriodo: deCentavos(totalRecaudadoCentavos),
        totalFondoAcumulado: deCentavos(totalFondoCentavos)
    };
}

/** Genera un entero uniforme en [0, maximoExclusivo) sin sesgo de módulo. */
function enteroAleatorioSeguro(maximoExclusivo: number, randomFn?: () => number): number {
    if (typeof randomFn === 'function') {
        const valor = randomFn();
        const acotado = Number.isFinite(valor) ? Math.min(0.999999999999, Math.max(0, valor)) : 0;
        return Math.floor(acotado * maximoExclusivo);
    }

    if (typeof globalThis.crypto?.getRandomValues === 'function') {
        const rangoMax = 0x100000000;
        const limiteSinSesgo = rangoMax - (rangoMax % maximoExclusivo);
        const arreglo = new Uint32Array(1);
        let candidato = 0;
        do {
            globalThis.crypto.getRandomValues(arreglo);
            candidato = arreglo[0];
        } while (candidato >= limiteSinSesgo);
        return candidato % maximoExclusivo;
    }

    return Math.floor(Math.random() * maximoExclusivo);
}

export interface OpcionesEleccionGanador {
    cantidadGanadores?: number;
    posicionForzada?: number | null;
}

/**
 * Elige al azar un ganador ponderado por sus acciones completas, respetando el
 * cupo configurado (1, 2 o 3 ganadores) y excluyendo ganadores previos.
 */
export function elegirGanadorSorteo(
    resumen: Pick<ResumenParticipacionSorteo, 'elegibles'>,
    ganadoresPrevios: readonly Pick<GanadorSorteo, 'claveCliente' | 'posicion'>[] = [],
    randomFn?: () => number,
    opciones: OpcionesEleccionGanador = {}
): ResultadoEleccionGanador {
    const cupoConfigurado = opciones.cantidadGanadores == null
        ? MAX_GANADORES_SORTEO
        : Number(opciones.cantidadGanadores);

    if (!Number.isInteger(cupoConfigurado) || cupoConfigurado < 1 || cupoConfigurado > MAX_GANADORES_SORTEO) {
        throw new Error('La cantidad de ganadores configurada debe estar entre 1 y 3.');
    }

    let posicionObjetivo: number;
    if (opciones.posicionForzada != null) {
        const pos = Number(opciones.posicionForzada);
        if (!Number.isInteger(pos) || pos < 1 || pos > cupoConfigurado) {
            throw new Error(`El puesto a sortear debe estar entre 1 y ${cupoConfigurado}.`);
        }
        posicionObjetivo = pos;
    } else {
        const siguiente = obtenerSiguientePosicionDisponible(ganadoresPrevios, cupoConfigurado);
        if (siguiente == null) {
            throw new Error(
                cupoConfigurado === 1
                    ? 'Este sorteo está configurado para 1 único ganador y ya fue sorteado. Usa "Repetir" si necesitas volver a sortearlo.'
                    : `Ya se completó el cupo configurado de ${cupoConfigurado} ganadores para este sorteo.`
            );
        }
        posicionObjetivo = siguiente;
    }

    const clavesYaGanadoras = new Set(
        ganadoresPrevios.map((g) => String(g?.claveCliente ?? '').toLocaleLowerCase('es-CR')).filter(Boolean)
    );
    const elegiblesTotales = (resumen?.elegibles ?? []).filter((p) => !p.esAnonimo && p.acciones > 0);
    const candidatos = elegiblesTotales.filter((p) => !clavesYaGanadoras.has(p.clave));

    if (candidatos.length === 0) {
        if (elegiblesTotales.length === 0) {
            throw new Error('Todavía no hay clientes con acciones completas para realizar el sorteo.');
        }
        throw new Error(
            ganadoresPrevios.length > 0
                ? `No quedan suficientes clientes distintos con acciones completas para sortear el ${posicionObjetivo}° lugar (todos los clientes elegibles ya fueron sorteados).`
                : 'Todavía no hay clientes con acciones completas para realizar el sorteo.'
        );
    }

    const totalAccionesPool = candidatos.reduce((acc, c) => acc + c.acciones, 0);
    const indiceSorteado = enteroAleatorioSeguro(totalAccionesPool, randomFn); // 0..totalAccionesPool-1

    let acumulado = 0;
    let ganadorSeleccionado = candidatos[candidatos.length - 1];
    for (const candidato of candidatos) {
        acumulado += candidato.acciones;
        if (indiceSorteado < acumulado) {
            ganadorSeleccionado = candidato;
            break;
        }
    }

    const desplazamientoEnCandidato = indiceSorteado - (acumulado - ganadorSeleccionado.acciones);
    const numeroBoleto = ganadorSeleccionado.boletoInicio != null
        ? ganadorSeleccionado.boletoInicio + desplazamientoEnCandidato
        : indiceSorteado + 1;

    return {
        ganador: ganadorSeleccionado,
        numeroBoleto,
        totalAccionesPool,
        probabilidadPct: Number(((ganadorSeleccionado.acciones / totalAccionesPool) * 100).toFixed(2)),
        posicion: posicionObjetivo
    };
}

/** Construye un mensaje claro de estado de acciones y fondo para enviar por WhatsApp. */
export function mensajeWhatsAppParticipanteSorteo(
    sorteo: Pick<ConfiguracionSorteoValidada, 'nombre' | 'fecha_inicio' | 'fecha_fin' | 'monto_accion'>,
    participante: Pick<ParticipanteSorteo, 'cliente' | 'acciones' | 'fondo' | 'faltanteSiguiente'>,
    formatearMoneda: (monto: number) => string
): string {
    const periodo = `${formatoFechaLegible(sorteo.fecha_inicio)} al ${formatoFechaLegible(sorteo.fecha_fin)}`;
    const textoAcciones = participante.acciones === 1 ? '1 acción completa' : `${participante.acciones} acciones completas`;
    let mensaje = `Hola ${participante.cliente}, somos *MASUCRI*. En nuestro sorteo *${sorteo.nombre}* (${periodo}, 1 acción por cada ${formatearMoneda(sorteo.monto_accion)} pagados) llevas *${textoAcciones}*`;
    if (participante.fondo > 0) {
        mensaje += ` y *${formatearMoneda(participante.fondo)}* a fondo (te faltan ${formatearMoneda(participante.faltanteSiguiente)} para completar otra acción).`;
    } else {
        mensaje += '. ¡Mucha suerte!';
    }
    return mensaje;
}

/** Construye un mensaje de felicitación por WhatsApp para quien gane el sorteo. */
export function mensajeWhatsAppGanadorSorteo(
    sorteo: { nombre: string; cantidad_ganadores?: unknown; premios?: unknown; premio?: unknown },
    ganador: Pick<GanadorSorteo, 'cliente' | 'posicion' | 'numeroBoleto'>,
    premioPersonalizado?: string
): string {
    const { cantidad_ganadores } = normalizarCupoYPremiosSorteo(sorteo);
    const premioTexto = normalizarTexto(premioPersonalizado || obtenerPremioPorPosicion(sorteo, ganador.posicion));
    const mencionLugar = cantidad_ganadores === 1 ? 'nuestro sorteo' : `el *${ganador.posicion}° lugar* en nuestro sorteo`;
    let mensaje = `¡Felicidades ${ganador.cliente}! Somos *MASUCRI* y te contamos que ganaste ${mencionLugar} *${sorteo.nombre}* con la acción *#${ganador.numeroBoleto}*.`;
    if (premioTexto) {
        mensaje += ` Premio: *${premioTexto}*.`;
    }
    mensaje += ' ¡Escríbenos para coordinar la entrega!';
    return mensaje;
}
