import { useMemo, useState } from 'react';
import { Badge, Button, Card, Col, Container, Form, InputGroup, Modal, Row } from 'react-bootstrap';
import { Link, useSearchParams } from 'react-router-dom';
import { collection, query } from 'firebase/firestore';
import Swal from 'sweetalert2';
import { auth, db } from '../config/firebase';
import { useFirestoreCollection } from '../hooks/useFirestoreCollection';
import EstadoCarga, { EstadoError } from '../components/EstadoCarga';
import TableroSorteoDetalle from '../components/TableroSorteoDetalle';
import ModalAnimacionSorteo from '../components/ModalAnimacionSorteo';
import {
    actualizarPremioGanadorSorteo,
    actualizarSorteo,
    crearSorteo,
    eliminarSorteo,
    quitarGanadorSorteo,
    reemplazarGanadorSorteo,
    registrarGanadorSorteo
} from '../services/sorteos';
import {
    calcularParticipacionSorteo,
    mensajeWhatsAppGanadorSorteo,
    mensajeWhatsAppParticipanteSorteo,
    normalizarCupoYPremiosSorteo,
    obtenerEstadoTemporalSorteo
} from '../utils/sorteos.ts';
import { compartirCapturaGanador } from '../utils/sorteoImagen';
import { formatoColones } from '../utils/formato';
import { formatoFechaLegible, obtenerFechaLocal, primerDiaMes, ultimoDiaMes } from '../utils/fecha';
import { abrirWhatsApp } from '../utils/whatsapp';
import { mensajeParaUsuario } from '../utils/mensajesUsuario';
import './Sorteos.css';

function crearFormularioInicial() {
    return {
        nombre: '',
        cantidad_ganadores: 1,
        premios: ['', '', ''],
        fecha_inicio: primerDiaMes(),
        fecha_fin: ultimoDiaMes(),
        monto_accion: '2000'
    };
}

export default function Sorteos() {
    const { datos: sorteosCrudos, cargando: cargandoSorteos, error: errorSorteos } = useFirestoreCollection(
        () => query(collection(db, 'sorteos')),
        []
    );
    const { datos: pedidos, cargando: cargandoPedidos, error: errorPedidos } = useFirestoreCollection(
        () => query(collection(db, 'pedidos')),
        []
    );
    const { datos: movimientos, cargando: cargandoMovs, error: errorMovs } = useFirestoreCollection(
        () => query(collection(db, 'movimientos')),
        []
    );

    const [searchParams, setSearchParams] = useSearchParams();
    const [mostrarModalConfig, setMostrarModalConfig] = useState(false);
    const [sorteoEditando, setSorteoEditando] = useState(null);
    const [formConfig, setFormConfig] = useState(crearFormularioInicial);
    const [guardandoConfig, setGuardandoConfig] = useState(false);

    const [mostrarModalTombola, setMostrarModalTombola] = useState(false);
    const [ganadorAReemplazar, setGanadorAReemplazar] = useState(null);

    const hoy = obtenerFechaLocal();
    const usuarioActual = auth.currentUser?.displayName || auth.currentUser?.email || 'Administrador';

    const sorteos = useMemo(() => {
        return [...sorteosCrudos].sort((a, b) => {
            const estadoA = obtenerEstadoTemporalSorteo(a, hoy) === 'activo' ? 0 : 1;
            const estadoB = obtenerEstadoTemporalSorteo(b, hoy) === 'activo' ? 0 : 1;
            if (estadoA !== estadoB) return estadoA - estadoB;
            return String(b.fecha_inicio || '').localeCompare(String(a.fecha_inicio || ''))
                || String(b.fecha_fin || '').localeCompare(String(a.fecha_fin || ''))
                || String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es-CR');
        });
    }, [sorteosCrudos, hoy]);

    const idParam = searchParams.get('sorteo') || '';
    const sorteoSeleccionado = useMemo(() => {
        if (sorteos.length === 0) return null;
        if (idParam) {
            const encontrado = sorteos.find((s) => s.id === idParam);
            if (encontrado) return encontrado;
        }
        return sorteos[0];
    }, [sorteos, idParam]);

    const seleccionarSorteo = (id) => {
        setSearchParams(id ? { sorteo: id } : {}, { replace: true });
    };

    const resumenSeleccionado = useMemo(() => {
        if (!sorteoSeleccionado) return null;
        return calcularParticipacionSorteo(pedidos, movimientos, sorteoSeleccionado);
    }, [pedidos, movimientos, sorteoSeleccionado]);

    const abrirNuevoSorteo = () => {
        setSorteoEditando(null);
        setFormConfig(crearFormularioInicial());
        setMostrarModalConfig(true);
    };

    const abrirEditarSorteo = (sorteo) => {
        const { cantidad_ganadores, premios } = normalizarCupoYPremiosSorteo(sorteo);
        setSorteoEditando(sorteo);
        setFormConfig({
            nombre: sorteo.nombre || '',
            cantidad_ganadores,
            premios: [premios[0] || '', premios[1] || '', premios[2] || ''],
            fecha_inicio: sorteo.fecha_inicio || primerDiaMes(),
            fecha_fin: sorteo.fecha_fin || ultimoDiaMes(),
            monto_accion: String(sorteo.monto_accion ?? 2000)
        });
        setMostrarModalConfig(true);
    };

    const cerrarModalConfig = () => {
        if (guardandoConfig) return;
        setMostrarModalConfig(false);
        setSorteoEditando(null);
    };

    const actualizarPremioEnFormulario = (indice, valor) => {
        setFormConfig((prev) => {
            const copia = [...prev.premios];
            copia[indice] = valor;
            return { ...prev, premios: copia };
        });
    };

    const handleGuardarConfig = async (event) => {
        event.preventDefault();
        setGuardandoConfig(true);
        const cantidad = Number(formConfig.cantidad_ganadores) || 1;
        const payload = {
            nombre: formConfig.nombre,
            cantidad_ganadores: cantidad,
            premios: formConfig.premios.slice(0, cantidad),
            fecha_inicio: formConfig.fecha_inicio,
            fecha_fin: formConfig.fecha_fin,
            monto_accion: formConfig.monto_accion
        };

        try {
            if (sorteoEditando) {
                await actualizarSorteo(db, sorteoEditando.id, payload, usuarioActual);
                setMostrarModalConfig(false);
                setSorteoEditando(null);
                Swal.fire({
                    icon: 'success',
                    title: 'Sorteo actualizado',
                    text: 'Se guardaron las fechas, monto, cupo de ganadores y premios.',
                    timer: 1500,
                    showConfirmButton: false
                });
            } else {
                const nuevoId = await crearSorteo(db, payload, usuarioActual);
                setMostrarModalConfig(false);
                seleccionarSorteo(nuevoId);
                Swal.fire({
                    icon: 'success',
                    title: 'Sorteo creado',
                    timer: 1300,
                    showConfirmButton: false
                });
            }
        } catch (err) {
            Swal.fire('Revisa los datos', mensajeParaUsuario(err, 'No se pudo guardar el sorteo. Inténtalo de nuevo.'), 'warning');
        } finally {
            setGuardandoConfig(false);
        }
    };

    const handleEliminarSorteo = async (sorteo) => {
        const confirmacion = await Swal.fire({
            title: '¿Eliminar sorteo?',
            text: `Se eliminará la configuración de "${sorteo.nombre}". Los pedidos y pagos de clientes no se afectan.`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#dc3545',
            confirmButtonText: 'Sí, eliminar',
            cancelButtonText: 'Cancelar'
        });
        if (!confirmacion.isConfirmed) return;

        try {
            await eliminarSorteo(db, sorteo.id);
            if (sorteoSeleccionado?.id === sorteo.id) {
                seleccionarSorteo('');
            }
            Swal.fire({ icon: 'success', title: 'Sorteo eliminado', timer: 1100, showConfirmButton: false });
        } catch (err) {
            console.error(err);
            Swal.fire('Error', 'No se pudo eliminar el sorteo.', 'error');
        }
    };

    const abrirModalNuevoGanador = () => {
        if (!sorteoSeleccionado) return;
        setGanadorAReemplazar(null);
        setMostrarModalTombola(true);
    };

    const abrirModalRepetirGanador = (ganador) => {
        if (!sorteoSeleccionado || !ganador) return;
        setGanadorAReemplazar(ganador);
        setMostrarModalTombola(true);
    };

    const cerrarModalTombola = () => {
        setMostrarModalTombola(false);
        setGanadorAReemplazar(null);
    };

    const handleGuardarResultadoSorteo = async ({ eleccion, premio, ganadorIdReemplazar }) => {
        if (!sorteoSeleccionado) {
            throw new Error('Selecciona un sorteo válido.');
        }
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            throw new Error('Conéctate a internet para guardar el ganador de forma segura.');
        }

        if (ganadorIdReemplazar) {
            return reemplazarGanadorSorteo(
                db,
                sorteoSeleccionado.id,
                ganadorIdReemplazar,
                eleccion,
                premio,
                usuarioActual
            );
        }

        return registrarGanadorSorteo(
            db,
            sorteoSeleccionado.id,
            eleccion,
            premio,
            usuarioActual
        );
    };

    const handleQuitarGanador = async (ganador) => {
        if (!sorteoSeleccionado) return;
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            Swal.fire('Sin conexión', 'Conéctate a internet para modificar los ganadores del sorteo.', 'warning');
            return;
        }
        const res = await Swal.fire({
            title: `¿Quitar a ${ganador.cliente}?`,
            text: 'Quedará libre ese puesto y el cliente volverá a estar disponible para sortear.',
            icon: 'question',
            showCancelButton: true,
            confirmButtonColor: '#dc3545',
            confirmButtonText: 'Quitar ganador',
            cancelButtonText: 'Cancelar'
        });
        if (!res.isConfirmed) return;

        try {
            await quitarGanadorSorteo(db, sorteoSeleccionado.id, ganador.id, usuarioActual);
        } catch (err) {
            console.error(err);
            Swal.fire('Error', mensajeParaUsuario(err, 'No se pudo quitar el ganador. Inténtalo de nuevo.'), 'error');
        }
    };

    const handleGenerarImagenGanador = async (ganador) => {
        if (!sorteoSeleccionado || !ganador) return;
        try {
            await compartirCapturaGanador(sorteoSeleccionado, ganador, {
                onPremioConfirmado: async (premioConfirmado) => {
                    if (
                        ganador.id
                        && premioConfirmado !== (ganador.premio || '')
                        && (typeof navigator === 'undefined' || navigator.onLine)
                    ) {
                        try {
                            await actualizarPremioGanadorSorteo(
                                db,
                                sorteoSeleccionado.id,
                                ganador.id,
                                premioConfirmado,
                                usuarioActual
                            );
                        } catch (err) {
                            console.error('No se pudo actualizar el premio en segundo plano:', err);
                        }
                    }
                }
            });
        } catch (err) {
            console.error(err);
            Swal.fire('Error', mensajeParaUsuario(err, 'No se pudo generar la imagen del ganador. Inténtalo de nuevo.'), 'error');
        }
    };

    const handleWhatsAppParticipante = (participante) => {
        if (!sorteoSeleccionado || !participante?.telefono) return;
        const mensaje = mensajeWhatsAppParticipanteSorteo(sorteoSeleccionado, participante, formatoColones);
        abrirWhatsApp(participante.telefono, mensaje);
    };

    const handleWhatsAppGanador = (ganador) => {
        if (!sorteoSeleccionado || !ganador?.telefono) return;
        const mensaje = mensajeWhatsAppGanadorSorteo(sorteoSeleccionado, ganador, ganador.premio);
        abrirWhatsApp(ganador.telefono, mensaje);
    };

    const cargando = cargandoSorteos || cargandoPedidos || cargandoMovs;
    const error = errorSorteos || errorPedidos || errorMovs;

    if (error) {
        return (
            <Container className="mt-4 pb-5">
                <EstadoError texto="No se pudo cargar el módulo de sorteos. Revisa tu conexión." />
            </Container>
        );
    }

    if (cargando) {
        return (
            <Container className="mt-4 pb-5">
                <EstadoCarga texto="Calculando acciones y sorteos..." />
            </Container>
        );
    }

    const ganadoresRegistradosEditando = Array.isArray(sorteoEditando?.ganadores)
        ? sorteoEditando.ganadores.length
        : 0;
    const cantidadGanadoresForm = Number(formConfig.cantidad_ganadores) || 1;

    return (
        <Container className="sorteos-page mt-4 pb-5">
            {/* ENCABEZADO */}
            <div className="app-page-heading page-heading d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
                <div>
                    <h3 className="fw-bold m-0">
                        <i className="fas fa-ticket-alt text-warning me-2" aria-hidden="true"></i>
                        Sorteos de clientes
                    </h3>
                    <small className="text-muted">
                        Acumula acciones según los pagos realizados dentro de las fechas de cada sorteo y guarda el remanente a fondo.
                    </small>
                </div>
                <div className="page-action-buttons d-flex gap-2">
                    <Button
                        variant="primary"
                        className="fw-bold shadow-sm d-inline-flex align-items-center justify-content-center gap-2"
                        onClick={abrirNuevoSorteo}
                    >
                        <i className="fas fa-plus" aria-hidden="true"></i>
                        <span>Nuevo sorteo</span>
                    </Button>
                    <Button
                        as={Link}
                        to="/bi"
                        variant="outline-primary"
                        className="fw-bold d-inline-flex align-items-center justify-content-center gap-2"
                    >
                        <i className="fas fa-chart-line" aria-hidden="true"></i>
                        <span>Volver a BI</span>
                    </Button>
                </div>
            </div>

            {sorteos.length === 0 ? (
                <Card className="border-0 shadow-sm text-center py-5 px-3">
                    <Card.Body className="mx-auto" style={{ maxWidth: '34rem' }}>
                        <div className="mb-3 fs-1 text-warning" aria-hidden="true">
                            <i className="fas fa-ticket-alt"></i>
                        </div>
                        <h4 className="fw-bold mb-2">Crea tu primer sorteo para clientes</h4>
                        <p className="text-muted mb-4">
                            Elige las fechas, el monto por acción (por ejemplo, <strong>₡2.000</strong>), si tendrá <strong>1, 2 o 3 ganadores</strong> y qué premio ganará cada lugar.
                        </p>
                        <Button
                            variant="primary"
                            size="lg"
                            className="fw-bold d-inline-flex align-items-center gap-2"
                            onClick={abrirNuevoSorteo}
                        >
                            <i className="fas fa-plus" aria-hidden="true"></i>
                            <span>Configurar primer sorteo</span>
                        </Button>
                    </Card.Body>
                </Card>
            ) : (
                <>
                    {/* SELECTOR DE CAMPAÑAS / HISTORIAL DE SORTEOS */}
                    <Card className="border-0 shadow-sm mb-4">
                        <Card.Body className="py-3">
                            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
                                <span className="small fw-bold text-secondary">
                                    Sorteos guardados ({sorteos.length})
                                </span>
                                {sorteos.length > 4 && (
                                    <Form.Select
                                        size="sm"
                                        style={{ maxWidth: '280px' }}
                                        aria-label="Cambiar sorteo seleccionado"
                                        value={sorteoSeleccionado?.id || ''}
                                        onChange={(e) => seleccionarSorteo(e.target.value)}
                                    >
                                        {sorteos.map((s) => (
                                            <option key={s.id} value={s.id}>
                                                {s.nombre} ({formatoFechaLegible(s.fecha_inicio)} - {formatoFechaLegible(s.fecha_fin)})
                                            </option>
                                        ))}
                                    </Form.Select>
                                )}
                            </div>
                            <div className="sorteo-campaign-pills" role="tablist" aria-label="Lista de sorteos">
                                {sorteos.map((s) => {
                                    const activoSeleccion = sorteoSeleccionado?.id === s.id;
                                    const estado = obtenerEstadoTemporalSorteo(s, hoy);
                                    const cantGanadores = Array.isArray(s.ganadores) ? s.ganadores.length : 0;
                                    const { cantidad_ganadores: cupo } = normalizarCupoYPremiosSorteo(s);
                                    return (
                                        <Button
                                            key={s.id}
                                            variant={activoSeleccion ? 'primary' : 'outline-secondary'}
                                            size="sm"
                                            className="sorteo-campaign-pill d-inline-flex align-items-center gap-2"
                                            onClick={() => seleccionarSorteo(s.id)}
                                            aria-pressed={activoSeleccion}
                                        >
                                            <span className="fw-semibold">{s.nombre}</span>
                                            <Badge
                                                bg={estado === 'activo' ? 'success' : estado === 'programado' ? 'info' : 'secondary'}
                                                className={estado === 'programado' ? 'text-dark' : ''}
                                            >
                                                {formatoColones(s.monto_accion)}
                                            </Badge>
                                            {cantGanadores > 0 && (
                                                <span className="small fw-bold" title={`${cantGanadores} de ${cupo} ganadores`}>
                                                    <i className="fas fa-trophy text-warning me-1" aria-hidden="true"></i>
                                                    {cantGanadores}/{cupo}
                                                </span>
                                            )}
                                        </Button>
                                    );
                                })}
                            </div>
                        </Card.Body>
                    </Card>

                    {sorteoSeleccionado && resumenSeleccionado && (
                        <TableroSorteoDetalle
                            sorteo={sorteoSeleccionado}
                            resumen={resumenSeleccionado}
                            hoy={hoy}
                            onEditarSorteo={abrirEditarSorteo}
                            onEliminarSorteo={handleEliminarSorteo}
                            onAbrirTombola={abrirModalNuevoGanador}
                            onRepetirGanador={abrirModalRepetirGanador}
                            onQuitarGanador={handleQuitarGanador}
                            onGenerarImagenGanador={handleGenerarImagenGanador}
                            onWhatsAppParticipante={handleWhatsAppParticipante}
                            onWhatsAppGanador={handleWhatsAppGanador}
                        />
                    )}
                </>
            )}

            {/* MODAL CREAR / EDITAR SORTEO */}
            <Modal show={mostrarModalConfig} onHide={cerrarModalConfig} centered>
                <Form onSubmit={handleGuardarConfig}>
                    <Modal.Header closeButton>
                        <Modal.Title className="h5 fw-bold">
                            {sorteoEditando ? 'Editar configuración del sorteo' : 'Nuevo sorteo'}
                        </Modal.Title>
                    </Modal.Header>
                    <Modal.Body>
                        <Form.Group className="mb-3" controlId="sorteo-nombre">
                            <Form.Label className="fw-semibold small">Nombre del sorteo</Form.Label>
                            <Form.Control
                                type="text"
                                placeholder="Ej. Sorteo Especial de Navidad"
                                maxLength={100}
                                required
                                value={formConfig.nombre}
                                onChange={(e) => setFormConfig((prev) => ({ ...prev, nombre: e.target.value }))}
                            />
                        </Form.Group>

                        <Row className="g-3 mb-3">
                            <Col xs={12} sm={6}>
                                <Form.Group controlId="sorteo-fecha-inicio">
                                    <Form.Label className="fw-semibold small">Fecha de inicio</Form.Label>
                                    <Form.Control
                                        type="date"
                                        required
                                        value={formConfig.fecha_inicio}
                                        onChange={(e) => setFormConfig((prev) => ({ ...prev, fecha_inicio: e.target.value }))}
                                    />
                                </Form.Group>
                            </Col>
                            <Col xs={12} sm={6}>
                                <Form.Group controlId="sorteo-fecha-fin">
                                    <Form.Label className="fw-semibold small">Fecha final</Form.Label>
                                    <Form.Control
                                        type="date"
                                        required
                                        min={formConfig.fecha_inicio || undefined}
                                        value={formConfig.fecha_fin}
                                        onChange={(e) => setFormConfig((prev) => ({ ...prev, fecha_fin: e.target.value }))}
                                    />
                                </Form.Group>
                            </Col>
                        </Row>

                        <Row className="g-3 mb-3">
                            <Col xs={12} sm={6}>
                                <Form.Group controlId="sorteo-monto-accion">
                                    <Form.Label className="fw-semibold small">Monto por acción (₡)</Form.Label>
                                    <InputGroup>
                                        <InputGroup.Text>₡</InputGroup.Text>
                                        <Form.Control
                                            type="number"
                                            step="0.01"
                                            min="1"
                                            inputMode="decimal"
                                            placeholder="2000"
                                            required
                                            value={formConfig.monto_accion}
                                            onChange={(e) => setFormConfig((prev) => ({ ...prev, monto_accion: e.target.value }))}
                                        />
                                    </InputGroup>
                                </Form.Group>
                            </Col>
                            <Col xs={12} sm={6}>
                                <Form.Group controlId="sorteo-cantidad-ganadores">
                                    <Form.Label className="fw-semibold small">Cantidad de ganadores</Form.Label>
                                    <Form.Select
                                        value={cantidadGanadoresForm}
                                        onChange={(e) =>
                                            setFormConfig((prev) => ({
                                                ...prev,
                                                cantidad_ganadores: Number(e.target.value)
                                            }))
                                        }
                                    >
                                        <option value={1} disabled={ganadoresRegistradosEditando > 1}>
                                            1 ganador
                                        </option>
                                        <option value={2} disabled={ganadoresRegistradosEditando > 2}>
                                            2 ganadores
                                        </option>
                                        <option value={3}>3 ganadores</option>
                                    </Form.Select>
                                </Form.Group>
                            </Col>
                        </Row>

                        {/* PREMIOS OBLIGATORIOS SEGÚN CANTIDAD DE GANADORES (1, 2 o 3) */}
                        <div className="p-3 rounded bg-light border mb-2">
                            <div className="fw-semibold small mb-2">
                                <i className="fas fa-gift text-warning me-1" aria-hidden="true"></i>
                                {cantidadGanadoresForm === 1
                                    ? '¿Qué premio ganará?'
                                    : '¿Qué ganará cada lugar?'}
                            </div>
                            {Array.from({ length: cantidadGanadoresForm }, (_, idx) => (
                                <Form.Group
                                    key={idx}
                                    className={idx < cantidadGanadoresForm - 1 ? 'mb-2' : 'mb-0'}
                                    controlId={`sorteo-premio-${idx + 1}`}
                                >
                                    {cantidadGanadoresForm > 1 && (
                                        <Form.Label className="small text-secondary fw-semibold mb-1">
                                            Premio {idx + 1}° lugar
                                        </Form.Label>
                                    )}
                                    <Form.Control
                                        type="text"
                                        size="sm"
                                        required
                                        maxLength={160}
                                        placeholder={
                                            idx === 0
                                                ? 'Ej. Pijama personalizada + taza sublimada'
                                                : idx === 1
                                                    ? 'Ej. Taza mágica personalizada'
                                                    : 'Ej. Llavero sublimado + descuento'
                                        }
                                        value={formConfig.premios[idx] || ''}
                                        onChange={(e) => actualizarPremioEnFormulario(idx, e.target.value)}
                                    />
                                </Form.Group>
                            ))}
                        </div>
                        <Form.Text className="text-muted">
                            Ejemplo: con ₡2.000 por acción, un cliente que pague ₡11.000 suma 5 acciones y guarda ₡1.000 a fondo.
                        </Form.Text>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button variant="outline-secondary" onClick={cerrarModalConfig} disabled={guardandoConfig}>
                            Cancelar
                        </Button>
                        <Button variant="primary" type="submit" className="fw-bold" disabled={guardandoConfig}>
                            {guardandoConfig ? 'Guardando...' : sorteoEditando ? 'Guardar cambios' : 'Crear sorteo'}
                        </Button>
                    </Modal.Footer>
                </Form>
            </Modal>

            {/* MODAL INTERACTIVO CON SELECCIÓN DE ANIMACIÓN, VALIDACIÓN DE CUPO E IMAGEN */}
            <ModalAnimacionSorteo
                show={mostrarModalTombola}
                onHide={cerrarModalTombola}
                sorteo={sorteoSeleccionado}
                resumen={resumenSeleccionado}
                ganadorAReemplazar={ganadorAReemplazar}
                onGuardarResultado={handleGuardarResultadoSorteo}
                onWhatsAppGanador={handleWhatsAppGanador}
                onGenerarImagenGanador={handleGenerarImagenGanador}
            />
        </Container>
    );
}
