import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Badge, Button, Form, Modal } from 'react-bootstrap';
import {
    MODOS_ANIMACION_SORTEO,
    calcularAvanceCarril,
    calcularRotacionFinalRuleta,
    construirCarrilesCarrera,
    construirSecuenciaTombola,
    construirSegmentosRuleta,
    obtenerSegmentoEnAguja
} from '../utils/animacionSorteo.ts';
import {
    elegirGanadorSorteo,
    normalizarCupoYPremiosSorteo,
    obtenerPremioPorPosicion,
    obtenerSiguientePosicionDisponible
} from '../utils/sorteos.ts';
import { formatoNumero } from '../utils/formato';
import { mensajeParaUsuario } from '../utils/mensajesUsuario';

const CX = 150;
const CY = 150;
const RADIO = 132;

function puntoEnCirculo(anguloGrados, radio = RADIO) {
    const rad = (anguloGrados * Math.PI) / 180;
    return {
        x: CX + radio * Math.sin(rad),
        y: CY - radio * Math.cos(rad)
    };
}

function crearPathSector(anguloInicio, anguloFin) {
    const p1 = puntoEnCirculo(anguloInicio, RADIO);
    const p2 = puntoEnCirculo(anguloFin, RADIO);
    const arcoGrande = anguloFin - anguloInicio > 180 ? 1 : 0;
    return `M ${CX} ${CY} L ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${RADIO} ${RADIO} 0 ${arcoGrande} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)} Z`;
}

function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
}

function calcularPremioInicial(sorteo, ganadorReemplazo) {
    if (ganadorReemplazo?.premio) return ganadorReemplazo.premio;
    const { cantidad_ganadores } = normalizarCupoYPremiosSorteo(sorteo);
    const lista = Array.isArray(sorteo?.ganadores) ? sorteo.ganadores : [];
    const posicion = ganadorReemplazo?.posicion
        || obtenerSiguientePosicionDisponible(lista, cantidad_ganadores)
        || 1;
    return obtenerPremioPorPosicion(sorteo, posicion);
}

export default function ModalAnimacionSorteo({
    show,
    onHide,
    sorteo,
    resumen,
    ganadorAReemplazar = null,
    onGuardarResultado,
    onWhatsAppGanador,
    onGenerarImagenGanador,
    duracionMs = 3600
}) {
    const [modo, setModo] = useState('ruleta');
    const [premioTirada, setPremioTirada] = useState(() => calcularPremioInicial(sorteo, ganadorAReemplazar));
    const [fase, setFase] = useState('listo'); // 'listo' | 'animando' | 'guardando' | 'resultado'
    const [progreso, setProgreso] = useState(0);
    const [rotacionBase, setRotacionBase] = useState(0);
    const [rotacionObjetivo, setRotacionObjetivo] = useState(0);
    const [eleccionActiva, setEleccionActiva] = useState(null);
    const [ganadorPersistido, setGanadorPersistido] = useState(null);
    const [objetivoReemplazoActual, setObjetivoReemplazoActual] = useState(() => ganadorAReemplazar || null);
    const [errorTirada, setErrorTirada] = useState('');

    const rafRef = useRef(null);
    const finalizandoRef = useRef(false);

    const detenerRaf = useCallback(() => {
        if (rafRef.current != null) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
        }
    }, []);

    useEffect(() => {
        return () => detenerRaf();
    }, [detenerRaf]);

    const reiniciarEstadoModal = useCallback(() => {
        detenerRaf();
        setObjetivoReemplazoActual(ganadorAReemplazar || null);
        setPremioTirada(calcularPremioInicial(sorteo, ganadorAReemplazar));
        setFase('listo');
        setProgreso(0);
        setRotacionBase(0);
        setRotacionObjetivo(0);
        setEleccionActiva(null);
        setGanadorPersistido(null);
        setErrorTirada('');
        finalizandoRef.current = false;
    }, [detenerRaf, ganadorAReemplazar, sorteo]);

    const { cantidad_ganadores: cupoConfigurado } = useMemo(
        () => normalizarCupoYPremiosSorteo(sorteo),
        [sorteo]
    );

    const ganadoresExcluidos = useMemo(() => {
        const lista = Array.isArray(sorteo?.ganadores) ? sorteo.ganadores : [];
        if (!objetivoReemplazoActual) return lista;
        return lista.filter((g) => g?.id !== objetivoReemplazoActual.id);
    }, [sorteo, objetivoReemplazoActual]);

    const candidatos = useMemo(() => {
        if (!resumen) return [];
        const clavesExcluidas = new Set(
            ganadoresExcluidos.map((g) => String(g?.claveCliente ?? '').toLocaleLowerCase('es-CR')).filter(Boolean)
        );
        return resumen.elegibles.filter((p) => !clavesExcluidas.has(p.clave));
    }, [resumen, ganadoresExcluidos]);

    const totalAccionesPool = useMemo(
        () => candidatos.reduce((acc, c) => acc + c.acciones, 0),
        [candidatos]
    );

    const siguientePosicionLibre = useMemo(
        () => obtenerSiguientePosicionDisponible(ganadoresExcluidos, cupoConfigurado),
        [ganadoresExcluidos, cupoConfigurado]
    );

    const posicionEnJuego = objetivoReemplazoActual?.posicion || siguientePosicionLibre || 1;
    const etiquetaPuesto = cupoConfigurado === 1 ? 'ganador único' : `${posicionEnJuego}° lugar`;

    const segmentosRuleta = useMemo(() => construirSegmentosRuleta(candidatos), [candidatos]);

    const claveGanadorPreview = eleccionActiva?.ganador?.clave || candidatos[0]?.clave || '';
    const carrilesCarrera = useMemo(
        () => construirCarrilesCarrera(candidatos, claveGanadorPreview, 6),
        [candidatos, claveGanadorPreview]
    );

    const secuenciaTombola = useMemo(() => {
        if (!eleccionActiva) return [];
        return construirSecuenciaTombola(candidatos, eleccionActiva, 26);
    }, [candidatos, eleccionActiva]);

    const finalizarYGuardar = useCallback(async (eleccion, anguloFinal) => {
        if (finalizandoRef.current) return;
        finalizandoRef.current = true;
        detenerRaf();
        setProgreso(1);
        setRotacionBase(anguloFinal);
        setRotacionObjetivo(anguloFinal);
        setFase('guardando');

        try {
            const guardado = await onGuardarResultado({
                eleccion,
                premio: premioTirada.trim(),
                ganadorIdReemplazar: objetivoReemplazoActual?.id || null
            });
            setGanadorPersistido(guardado);
            setObjetivoReemplazoActual(guardado);
            setFase('resultado');
        } catch (err) {
            setErrorTirada(mensajeParaUsuario(err, 'No se pudo guardar el resultado del sorteo. Inténtalo de nuevo.'));
            setFase('listo');
        } finally {
            finalizandoRef.current = false;
        }
    }, [detenerRaf, objetivoReemplazoActual, onGuardarResultado, premioTirada]);

    const iniciarAnimacion = () => {
        if (!resumen) return;
        const premioLimpio = premioTirada.trim();
        if (!premioLimpio) {
            setErrorTirada(
                cupoConfigurado === 1
                    ? 'Indica qué premio ganará la persona favorecida antes de iniciar el sorteo.'
                    : `Indica qué premio ganará el ${posicionEnJuego}° lugar antes de iniciar el sorteo.`
            );
            return;
        }

        setErrorTirada('');
        finalizandoRef.current = false;

        let eleccion;
        try {
            eleccion = elegirGanadorSorteo(resumen, ganadoresExcluidos, undefined, {
                cantidadGanadores: cupoConfigurado,
                posicionForzada: objetivoReemplazoActual ? posicionEnJuego : null
            });
        } catch (err) {
            setErrorTirada(err?.message || 'No hay participantes disponibles para sortear.');
            return;
        }

        const fraccionAleatoria = 0.25 + Math.random() * 0.5;
        const anguloFinal = calcularRotacionFinalRuleta(
            segmentosRuleta,
            eleccion.ganador.clave,
            rotacionBase,
            6,
            fraccionAleatoria
        );

        setEleccionActiva(eleccion);
        setGanadorPersistido(null);
        setRotacionObjetivo(anguloFinal);
        setProgreso(0);
        setFase('animando');

        if (duracionMs <= 0) {
            void finalizarYGuardar(eleccion, anguloFinal);
            return;
        }

        const inicio = performance.now();
        const tick = (ahora) => {
            const transcurrido = ahora - inicio;
            const t = Math.min(1, Math.max(0, transcurrido / duracionMs));
            setProgreso(t);
            if (t < 1) {
                rafRef.current = requestAnimationFrame(tick);
            } else {
                void finalizarYGuardar(eleccion, anguloFinal);
            }
        };

        rafRef.current = requestAnimationFrame(tick);
    };

    const saltarAnimacion = () => {
        if (fase !== 'animando' || !eleccionActiva) return;
        void finalizarYGuardar(eleccionActiva, rotacionObjetivo);
    };

    const prepararRepeticion = () => {
        if (!ganadorPersistido && !objetivoReemplazoActual) return;
        setGanadorPersistido(null);
        setEleccionActiva(null);
        setProgreso(0);
        setErrorTirada('');
        setFase('listo');
    };

    const bloqueado = fase === 'animando' || fase === 'guardando';
    const cupoSinLugarNuevo = !objetivoReemplazoActual && siguientePosicionLibre == null;

    const progresoSuavizado = easeOutCubic(progreso);
    const rotacionActual = fase === 'animando'
        ? rotacionBase + (rotacionObjetivo - rotacionBase) * progresoSuavizado
        : rotacionBase;

    const segmentoBajoAguja = useMemo(
        () => obtenerSegmentoEnAguja(segmentosRuleta, rotacionActual),
        [segmentosRuleta, rotacionActual]
    );

    const boletoActualTombola = useMemo(() => {
        if (secuenciaTombola.length === 0) {
            const primero = candidatos[0];
            return primero
                ? { cliente: primero.cliente, numeroBoleto: primero.boletoInicio ?? 1, accionesCliente: primero.acciones }
                : null;
        }
        const idx = Math.min(
            secuenciaTombola.length - 1,
            Math.floor(progresoSuavizado * (secuenciaTombola.length - 1))
        );
        return secuenciaTombola[idx];
    }, [secuenciaTombola, candidatos, progresoSuavizado]);

    const avancesCarrera = useMemo(() => {
        return carrilesCarrera.map((carril) => ({
            ...carril,
            avance: fase === 'listo' ? 0 : calcularAvanceCarril(carril, progreso)
        }));
    }, [carrilesCarrera, fase, progreso]);

    const maximoAvanceCarrera = useMemo(
        () => avancesCarrera.reduce((max, c) => Math.max(max, c.avance), 0),
        [avancesCarrera]
    );

    return (
        <Modal
            show={show}
            onHide={bloqueado ? undefined : onHide}
            onEnter={reiniciarEstadoModal}
            onExited={detenerRaf}
            centered
            size="lg"
        >
            <Modal.Header closeButton={!bloqueado}>
                <Modal.Title className="h5 fw-bold">
                    <i className="fas fa-dice text-warning me-2" aria-hidden="true"></i>
                    {objetivoReemplazoActual && fase === 'listo'
                        ? `Repetir ${etiquetaPuesto} · ${sorteo?.nombre || ''}`
                        : `Sortear ${etiquetaPuesto} · ${sorteo?.nombre || ''}`}
                </Modal.Title>
            </Modal.Header>

            <Modal.Body>
                {objetivoReemplazoActual && fase === 'listo' && (
                    <Alert variant="warning" className="py-2 px-3 small mb-3">
                        <i className="fas fa-redo me-1" aria-hidden="true"></i>
                        <strong>Repetición de sorteo:</strong> se volverá a sortear el{' '}
                        <strong>{etiquetaPuesto}</strong> (actualmente asignado a{' '}
                        <strong>{objetivoReemplazoActual.cliente}</strong>) y se reemplazará por el nuevo resultado.
                    </Alert>
                )}

                {errorTirada && (
                    <Alert variant="danger" className="py-2 px-3 small mb-3">
                        {errorTirada}
                    </Alert>
                )}

                {/* SELECTOR DE ESTILO DE ANIMACIÓN */}
                <div className="mb-3">
                    <div className="d-flex justify-content-between align-items-baseline flex-wrap gap-2 mb-2">
                        <span className="fw-semibold small">Elige la animación del sorteo</span>
                        <small className="text-muted">
                            {candidatos.length} {candidatos.length === 1 ? 'cliente elegible' : 'clientes elegibles'} ·{' '}
                            {formatoNumero(totalAccionesPool)} {totalAccionesPool === 1 ? 'acción' : 'acciones'} en juego
                        </small>
                    </div>
                    <div className="sorteo-mode-grid" role="radiogroup" aria-label="Tipo de animación del sorteo">
                        {MODOS_ANIMACION_SORTEO.map((opcion) => {
                            const activo = modo === opcion.id;
                            return (
                                <button
                                    key={opcion.id}
                                    type="button"
                                    role="radio"
                                    aria-checked={activo}
                                    disabled={bloqueado}
                                    className={`sorteo-mode-option ${activo ? 'is-selected' : ''}`}
                                    onClick={() => setModo(opcion.id)}
                                >
                                    <span className="sorteo-mode-option-icon" aria-hidden="true">
                                        <i className={`fas ${opcion.icono}`}></i>
                                    </span>
                                    <div>
                                        <div className="fw-bold small">{opcion.nombre}</div>
                                        <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                                            {opcion.descripcion}
                                        </div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* PREMIO DEL PUESTO EN JUEGO (OBLIGATORIO) */}
                {fase !== 'resultado' && (
                    <Form.Group className="mb-3" controlId="modal-animacion-premio">
                        <Form.Label className="fw-semibold small mb-1">
                            {cupoConfigurado === 1
                                ? 'Premio que gana (obligatorio)'
                                : `Premio para el ${posicionEnJuego}° lugar (obligatorio)`}
                        </Form.Label>
                        <Form.Control
                            type="text"
                            size="sm"
                            placeholder="Ej. Pijama personalizada + taza"
                            maxLength={160}
                            required
                            disabled={bloqueado}
                            value={premioTirada}
                            onChange={(e) => setPremioTirada(e.target.value)}
                        />
                    </Form.Group>
                )}

                {/* ESCENARIO VISUAL */}
                <div className="sorteo-stage-box">
                    {modo === 'ruleta' && (
                        <div className="text-center">
                            <div className="sorteo-wheel-wrap">
                                <div className="sorteo-wheel-pointer" aria-hidden="true"></div>
                                <svg
                                    viewBox="0 0 300 300"
                                    className="sorteo-wheel-svg"
                                    role="img"
                                    aria-label="Ruleta proporcional de clientes y acciones"
                                >
                                    <g transform={`rotate(${rotacionActual.toFixed(2)} ${CX} ${CY})`}>
                                        {segmentosRuleta.length === 1 ? (
                                            <>
                                                <circle
                                                    cx={CX}
                                                    cy={CY}
                                                    r={RADIO}
                                                    fill={segmentosRuleta[0].color}
                                                    stroke="#ffffff"
                                                    strokeWidth="3"
                                                />
                                                <line x1={CX} y1={CY - RADIO} x2={CX} y2={CY + RADIO} stroke="rgba(255,255,255,0.28)" strokeWidth="2" />
                                                <line x1={CX - RADIO} y1={CY} x2={CX + RADIO} y2={CY} stroke="rgba(255,255,255,0.28)" strokeWidth="2" />
                                                <text
                                                    x={CX}
                                                    y={CY - 58}
                                                    fill="#ffffff"
                                                    fontSize="13"
                                                    fontWeight="700"
                                                    textAnchor="middle"
                                                >
                                                    {segmentosRuleta[0].etiquetaCorta}
                                                </text>
                                            </>
                                        ) : (
                                            segmentosRuleta.map((seg) => {
                                                const amplitud = seg.anguloFin - seg.anguloInicio;
                                                const posTexto = puntoEnCirculo(seg.anguloMedio, RADIO * 0.63);
                                                return (
                                                    <g key={seg.clave}>
                                                        <path
                                                            d={crearPathSector(seg.anguloInicio, seg.anguloFin)}
                                                            fill={seg.color}
                                                            stroke="#ffffff"
                                                            strokeWidth={segmentosRuleta.length > 16 ? '1.2' : '2'}
                                                        />
                                                        {amplitud >= 16 && (
                                                            <text
                                                                x={posTexto.x}
                                                                y={posTexto.y}
                                                                fill="#ffffff"
                                                                fontSize={amplitud >= 32 ? '10.5' : '8.8'}
                                                                fontWeight="700"
                                                                textAnchor="middle"
                                                                dominantBaseline="middle"
                                                                transform={`rotate(${seg.anguloMedio - 90} ${posTexto.x} ${posTexto.y})`}
                                                            >
                                                                {seg.etiquetaCorta}
                                                            </text>
                                                        )}
                                                    </g>
                                                );
                                            })
                                        )}
                                    </g>
                                    <circle cx={CX} cy={CY} r="24" fill="#ffffff" stroke="#123f58" strokeWidth="3" />
                                    <circle cx={CX} cy={CY} r="8" fill="#e97722" />
                                </svg>
                            </div>

                            {segmentoBajoAguja && (
                                <div className="mt-2">
                                    <span className="sorteo-wheel-live-pill">
                                        <i className="fas fa-caret-up text-warning" aria-hidden="true"></i>
                                        <span>
                                            Aguja en: <strong>{segmentoBajoAguja.cliente}</strong> ({segmentoBajoAguja.acciones}{' '}
                                            {segmentoBajoAguja.acciones === 1 ? 'acción' : 'acciones'})
                                        </span>
                                    </span>
                                </div>
                            )}
                        </div>
                    )}

                    {modo === 'carrera' && (
                        <div>
                            <div className="d-flex justify-content-between align-items-center small text-muted mb-2">
                                <span><i className="fas fa-play me-1" aria-hidden="true"></i>Salida</span>
                                {candidatos.length > avancesCarrera.length && (
                                    <span>Pista final con {avancesCarrera.length} de {candidatos.length} participantes</span>
                                )}
                                <span className="fw-bold text-dark">
                                    <i className="fas fa-flag-checkered me-1" aria-hidden="true"></i>Meta
                                </span>
                            </div>
                            <div className="sorteo-race-board" role="region" aria-label="Pista de carrera de clientes">
                                {avancesCarrera.map((carril) => {
                                    const esLider = fase !== 'listo' && maximoAvanceCarrera > 0 && carril.avance === maximoAvanceCarrera;
                                    return (
                                        <div
                                            key={carril.clave}
                                            className={`sorteo-race-lane ${esLider ? 'is-leading' : ''}`}
                                        >
                                            <div className="d-flex justify-content-between align-items-center small">
                                                <span className="fw-bold text-truncate me-2">
                                                    {esLider && (
                                                        <i className="fas fa-crown text-warning me-1" aria-hidden="true"></i>
                                                    )}
                                                    {carril.cliente}
                                                </span>
                                                <Badge bg="light" className="text-dark border sorteo-ticket-badge">
                                                    {carril.acciones} acc.
                                                </Badge>
                                            </div>
                                            <div className="sorteo-race-track">
                                                <div className="sorteo-race-finish-line" aria-hidden="true"></div>
                                                <div
                                                    className="sorteo-race-fill"
                                                    style={{
                                                        width: `${Math.max(8, carril.avance)}%`,
                                                        backgroundColor: carril.color
                                                    }}
                                                >
                                                    <i className="fas fa-running" aria-hidden="true"></i>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {modo === 'tombola' && (
                        <div className="sorteo-tombola-drum">
                            <div className="small text-muted mb-2">
                                {fase === 'animando'
                                    ? 'Mezclando acciones en la tómbola...'
                                    : fase === 'resultado'
                                        ? '¡Acción seleccionada!'
                                        : 'Tómbola lista para girar'}
                            </div>
                            {boletoActualTombola ? (
                                <>
                                    <div className="mb-2">
                                        <span className="sorteo-tombola-ticket-number">
                                            Acción #{boletoActualTombola.numeroBoleto}
                                        </span>
                                    </div>
                                    <div className="sorteo-tombola-roulette-name">
                                        {boletoActualTombola.cliente}
                                    </div>
                                    <div className="small text-muted mt-1">
                                        Participa con {boletoActualTombola.accionesCliente}{' '}
                                        {boletoActualTombola.accionesCliente === 1 ? 'acción completa' : 'acciones completas'}
                                    </div>
                                </>
                            ) : (
                                <div className="text-muted small">Sin acciones disponibles</div>
                            )}
                        </div>
                    )}

                    {/* CARTEL DE GANADOR CONFIRMADO */}
                    {fase === 'resultado' && ganadorPersistido && (
                        <div className="sorteo-winner-result-banner mt-3" role="status" aria-live="polite">
                            <Badge bg="warning" className="text-dark mb-1">
                                <i className="fas fa-trophy me-1" aria-hidden="true"></i>
                                {cupoConfigurado === 1
                                    ? '¡Ganador Oficial del Sorteo!'
                                    : `¡Ganador del ${ganadorPersistido.posicion}° Lugar!`}
                            </Badge>
                            <h5 className="fw-bold mb-1">{ganadorPersistido.cliente}</h5>
                            <div className="small text-muted">
                                Salió con la <strong>Acción #{ganadorPersistido.numeroBoleto}</strong> ({ganadorPersistido.accionesAlSortear} de{' '}
                                {ganadorPersistido.totalAccionesPool} acciones · {formatoNumero(ganadorPersistido.probabilidadPct, 1)}%)
                                {ganadorPersistido.premio ? <> · Premio: <strong>{ganadorPersistido.premio}</strong></> : null}
                            </div>
                        </div>
                    )}
                </div>
            </Modal.Body>

            <Modal.Footer className="d-flex justify-content-between flex-wrap gap-2">
                {fase === 'listo' && (
                    <>
                        <Button variant="outline-secondary" onClick={onHide}>
                            Cancelar
                        </Button>
                        <Button
                            variant="warning"
                            className="fw-bold text-dark d-inline-flex align-items-center gap-2"
                            disabled={candidatos.length === 0 || cupoSinLugarNuevo}
                            onClick={iniciarAnimacion}
                        >
                            <i className="fas fa-play" aria-hidden="true"></i>
                            <span>{objetivoReemplazoActual ? '¡Girar de nuevo y reemplazar!' : '¡Iniciar sorteo!'}</span>
                        </Button>
                    </>
                )}

                {(fase === 'animando' || fase === 'guardando') && (
                    <>
                        <span className="small text-muted">
                            {fase === 'guardando' ? 'Guardando ganador...' : 'Sorteando ganador al azar...'}
                        </span>
                        <Button
                            variant="outline-primary"
                            size="sm"
                            disabled={fase === 'guardando'}
                            onClick={saltarAnimacion}
                        >
                            Saltar animación
                        </Button>
                    </>
                )}

                {fase === 'resultado' && ganadorPersistido && (
                    <>
                        <Button
                            variant="outline-warning"
                            className="text-dark fw-semibold d-inline-flex align-items-center gap-1"
                            onClick={prepararRepeticion}
                        >
                            <i className="fas fa-redo" aria-hidden="true"></i>
                            <span>Repetir sorteo</span>
                        </Button>

                        <div className="d-flex flex-wrap gap-2 ms-auto">
                            {onGenerarImagenGanador && (
                                <Button
                                    variant="outline-primary"
                                    className="fw-semibold d-inline-flex align-items-center gap-1"
                                    onClick={() => onGenerarImagenGanador(ganadorPersistido)}
                                >
                                    <i className="fas fa-image" aria-hidden="true"></i>
                                    <span>Imagen de ganador</span>
                                </Button>
                            )}
                            {ganadorPersistido.telefono && (
                                <Button
                                    variant="success"
                                    className="d-inline-flex align-items-center gap-1"
                                    onClick={() => onWhatsAppGanador(ganadorPersistido)}
                                >
                                    <i className="fab fa-whatsapp" aria-hidden="true"></i>
                                    <span>Felicitar por WhatsApp</span>
                                </Button>
                            )}
                            <Button variant="primary" className="fw-bold" onClick={onHide}>
                                Listo
                            </Button>
                        </div>
                    </>
                )}
            </Modal.Footer>
        </Modal>
    );
}
