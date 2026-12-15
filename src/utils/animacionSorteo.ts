import type { ParticipanteSorteo, ResultadoEleccionGanador } from './sorteos.ts';

export type ModoAnimacionSorteo = 'ruleta' | 'carrera' | 'tombola';

export interface OpcionModoAnimacion {
    id: ModoAnimacionSorteo;
    nombre: string;
    icono: string;
    descripcion: string;
}

export const MODOS_ANIMACION_SORTEO: readonly OpcionModoAnimacion[] = [
    {
        id: 'ruleta',
        nombre: 'Ruleta',
        icono: 'fa-chart-pie',
        descripcion: 'Sectores proporcionales a las acciones de cada cliente.'
    },
    {
        id: 'carrera',
        nombre: 'Carrera',
        icono: 'fa-flag-checkered',
        descripcion: 'Competencia en pista hasta cruzar la meta.'
    },
    {
        id: 'tombola',
        nombre: 'Tómbola',
        icono: 'fa-ticket-alt',
        descripcion: 'Giro de acciones numeradas hasta detenerse en la ganadora.'
    }
];

// Paleta sobria alineada con la identidad visual de MASUCRI.
const PALETA_RULETA = [
    '#123f58',
    '#e97722',
    '#167682',
    '#198754',
    '#ba701c',
    '#3d5a73',
    '#c85a17',
    '#2a8c82'
] as const;

export interface SegmentoRuleta {
    clave: string;
    cliente: string;
    etiquetaCorta: string;
    acciones: number;
    porcentaje: number;
    anguloInicio: number;
    anguloFin: number;
    anguloMedio: number;
    boletoPoolInicio: number;
    boletoPoolFin: number;
    color: string;
}

function recortarEtiqueta(nombre: string, max = 14): string {
    const limpio = String(nombre ?? '').trim();
    if (limpio.length <= max) return limpio;
    return `${limpio.slice(0, max - 1).trimEnd()}…`;
}

/**
 * Construye los sectores circulares (0° a 360°) de la ruleta de forma
 * estrictamente proporcional a las acciones de cada candidato elegible.
 */
export function construirSegmentosRuleta(candidatos: readonly ParticipanteSorteo[]): SegmentoRuleta[] {
    const validos = candidatos.filter((c) => c.acciones > 0);
    const totalAcciones = validos.reduce((sum, c) => sum + c.acciones, 0);
    if (totalAcciones <= 0) return [];

    let cursorAcciones = 0;
    return validos.map((candidato, idx) => {
        const inicioAccion = cursorAcciones;
        const finAccion = cursorAcciones + candidato.acciones;
        cursorAcciones = finAccion;

        const anguloInicio = (inicioAccion / totalAcciones) * 360;
        const anguloFin = (finAccion / totalAcciones) * 360;
        let color = PALETA_RULETA[idx % PALETA_RULETA.length];
        // Evitar que el último sector comparta exactamente el mismo color que el primero.
        if (idx === validos.length - 1 && validos.length > 1 && color === PALETA_RULETA[0]) {
            color = PALETA_RULETA[2];
        }

        return {
            clave: candidato.clave,
            cliente: candidato.cliente,
            etiquetaCorta: recortarEtiqueta(candidato.cliente, validos.length > 10 ? 10 : 14),
            acciones: candidato.acciones,
            porcentaje: Number(((candidato.acciones / totalAcciones) * 100).toFixed(1)),
            anguloInicio,
            anguloFin,
            anguloMedio: (anguloInicio + anguloFin) / 2,
            boletoPoolInicio: inicioAccion + 1,
            boletoPoolFin: finAccion,
            color
        };
    });
}

/**
 * Calcula la rotación final en grados para que el puntero superior (0° / 12 en punto)
 * quede apuntando exactamente dentro del sector del ganador elegido.
 */
export function calcularRotacionFinalRuleta(
    segmentos: readonly SegmentoRuleta[],
    claveGanador: string,
    rotacionBaseActual = 0,
    vueltasCompletas = 6,
    fraccionInterna = 0.5
): number {
    const segmento = segmentos.find((s) => s.clave === claveGanador);
    if (!segmento) return rotacionBaseActual + vueltasCompletas * 360;

    // Margen del 18% a cada borde del sector para que la aguja nunca quede dudosa en una línea divisoria.
    const t = Math.min(0.82, Math.max(0.18, Number.isFinite(fraccionInterna) ? fraccionInterna : 0.5));
    const anguloObjetivoEnRueda = segmento.anguloInicio + (segmento.anguloFin - segmento.anguloInicio) * t;

    // Si la rueda gira +R grados en sentido horario, el ángulo de la rueda bajo el puntero superior (0°) es (360 - (R % 360)) % 360.
    const destinoModulo = (360 - (anguloObjetivoEnRueda % 360)) % 360;
    const moduloActual = ((rotacionBaseActual % 360) + 360) % 360;
    const deltaHorario = (destinoModulo - moduloActual + 360) % 360;

    return rotacionBaseActual + Math.max(3, vueltasCompletas) * 360 + deltaHorario;
}

/** Determina qué segmento está bajo la aguja superior para un ángulo de rotación dado. */
export function obtenerSegmentoEnAguja(
    segmentos: readonly SegmentoRuleta[],
    rotacionGrados: number
): SegmentoRuleta | null {
    if (segmentos.length === 0) return null;
    const modulo = ((rotacionGrados % 360) + 360) % 360;
    const anguloBajoAguja = (360 - modulo) % 360;

    return (
        segmentos.find((s) => anguloBajoAguja >= s.anguloInicio && anguloBajoAguja < s.anguloFin)
        ?? segmentos[segmentos.length - 1]
    );
}

export interface CarrilCarrera {
    clave: string;
    cliente: string;
    acciones: number;
    esGanador: boolean;
    color: string;
    faseOnda: number;
    amplitudOnda: number;
    metaFinalPct: number;
}

/**
 * Selecciona los carriles visibles para la animación de carrera (siempre incluye
 * al ganador real ponderado más los principales contendientes, hasta `maxCarriles`
 * para mantener legibilidad en pantallas móviles y escritorio).
 */
export function construirCarrilesCarrera(
    candidatos: readonly ParticipanteSorteo[],
    claveGanador: string,
    maxCarriles = 6
): CarrilCarrera[] {
    const validos = candidatos.filter((c) => c.acciones > 0);
    const ganador = validos.find((c) => c.clave === claveGanador);
    if (!ganador) return [];

    const otros = validos.filter((c) => c.clave !== claveGanador);
    const limiteOtros = Math.max(0, maxCarriles - 1);
    const seleccionados = [ganador, ...otros.slice(0, limiteOtros)];

    // Ordenar alfabéticamente los carriles para que la pista del ganador no sea siempre la primera fila.
    const ordenadosEnPista = [...seleccionados].sort((a, b) => a.cliente.localeCompare(b.cliente, 'es-CR'));

    return ordenadosEnPista.map((participante, idx) => {
        const esGanador = participante.clave === claveGanador;
        // Meta final de los no ganadores entre 78% y 93% para que el cierre sea emocionante y claro.
        const metaSecundaria = 93 - ((idx * 5) % 16);
        return {
            clave: participante.clave,
            cliente: participante.cliente,
            acciones: participante.acciones,
            esGanador,
            color: PALETA_RULETA[idx % PALETA_RULETA.length],
            faseOnda: idx * 1.35 + 0.5,
            amplitudOnda: esGanador ? 0.065 : 0.085,
            metaFinalPct: esGanador ? 100 : metaSecundaria
        };
    });
}

/** Calcula el porcentaje de avance (0 a 100) de un carril en el instante normalizado t en [0, 1]. */
export function calcularAvanceCarril(carril: CarrilCarrera, progreso: number): number {
    const t = Math.min(1, Math.max(0, progreso));
    if (t <= 0) return 0;
    if (t >= 1) return carril.metaFinalPct;

    // Curva base suave con aceleración intermedia y ráfagas senoidales que se anulan en t=0 y t=1.
    const base = carril.esGanador
        ? Math.pow(t, 0.92)
        : Math.pow(t, 0.85) * (carril.metaFinalPct / 100);
    const envolvente = Math.sin(Math.PI * t);
    const oscilacion = Math.sin(t * Math.PI * 3 + carril.faseOnda) * carril.amplitudOnda * envolvente;

    // En el tramo final (t > 0.82), asegurar que ningún otro competidor rebase el 96% ni supere la meta.
    const tope = carril.esGanador ? 99.5 : Math.min(95, carril.metaFinalPct);
    const porcentaje = Math.max(2 * t, Math.min(tope, (base + oscilacion) * 100));
    return Number(porcentaje.toFixed(2));
}

export interface BoletoTombola {
    cliente: string;
    numeroBoleto: number;
    accionesCliente: number;
}

/**
 * Construye una secuencia de boletos reales que desfilan por la tómbola antes
 * de detenerse exactamente en la acción ganadora.
 */
export function construirSecuenciaTombola(
    candidatos: readonly ParticipanteSorteo[],
    eleccion: Pick<ResultadoEleccionGanador, 'ganador' | 'numeroBoleto'>,
    longitud = 24
): BoletoTombola[] {
    const validos = candidatos.filter((c) => c.acciones > 0);
    if (validos.length === 0) return [];

    const totalPasos = Math.max(4, longitud);
    const secuencia: BoletoTombola[] = [];

    for (let i = 0; i < totalPasos - 1; i++) {
        const p = validos[i % validos.length];
        const baseBoleto = p.boletoInicio ?? 1;
        const offset = i % Math.max(1, p.acciones);
        secuencia.push({
            cliente: p.cliente,
            numeroBoleto: baseBoleto + offset,
            accionesCliente: p.acciones
        });
    }

    secuencia.push({
        cliente: eleccion.ganador.cliente,
        numeroBoleto: eleccion.numeroBoleto,
        accionesCliente: eleccion.ganador.acciones
    });

    return secuencia;
}
