import { useMemo, useState } from 'react';
import { Badge, Button, Card, Col, Form, InputGroup, Modal, ProgressBar, Row, Table } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { formatoColones, formatoNumero } from '../utils/formato';
import { formatoFechaLegible, obtenerFechaLocal } from '../utils/fecha';
import {
    normalizarCupoYPremiosSorteo,
    obtenerEstadoTemporalSorteo,
    obtenerSiguientePosicionDisponible
} from '../utils/sorteos.ts';

const ETIQUETA_ESTADO = {
    activo: { texto: 'Activo hoy', bg: 'success' },
    programado: { texto: 'Programado', bg: 'info' },
    finalizado: { texto: 'Período cerrado', bg: 'secondary' }
};

function formatearFechaHoraSorteo(fechaISO) {
    if (!fechaISO) return '';
    const fecha = new Date(fechaISO);
    if (Number.isNaN(fecha.getTime())) return '';
    return fecha.toLocaleString('es-CR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

export default function TableroSorteoDetalle({
    sorteo,
    resumen,
    hoy = obtenerFechaLocal(),
    onEditarSorteo,
    onEliminarSorteo,
    onAbrirTombola,
    onRepetirGanador,
    onQuitarGanador,
    onGenerarImagenGanador,
    onWhatsAppParticipante,
    onWhatsAppGanador
}) {
    const [busqueda, setBusqueda] = useState('');
    const [filtroVista, setFiltroVista] = useState('todos');
    const [participanteDetalle, setParticipanteDetalle] = useState(null);

    const estadoTemporal = obtenerEstadoTemporalSorteo(sorteo, hoy);
    const metaEstado = ETIQUETA_ESTADO[estadoTemporal];
    const { cantidad_ganadores: cupoGanadores, premios } = useMemo(
        () => normalizarCupoYPremiosSorteo(sorteo),
        [sorteo]
    );

    const ganadores = useMemo(
        () => (Array.isArray(sorteo.ganadores)
            ? [...sorteo.ganadores].sort((a, b) => Number(a?.posicion || 1) - Number(b?.posicion || 1))
            : []),
        [sorteo.ganadores]
    );

    const siguientePosicion = useMemo(
        () => obtenerSiguientePosicionDisponible(ganadores, cupoGanadores),
        [ganadores, cupoGanadores]
    );
    const cupoCompleto = siguientePosicion == null;

    const mapaGanadores = useMemo(() => {
        const mapa = new Map();
        ganadores.forEach((g) => {
            if (g?.claveCliente) {
                mapa.set(String(g.claveCliente).toLocaleLowerCase('es-CR'), g);
            }
        });
        return mapa;
    }, [ganadores]);

    const candidatosDisponiblesTombola = useMemo(
        () => resumen.elegibles.filter((p) => !mapaGanadores.has(p.clave)),
        [resumen.elegibles, mapaGanadores]
    );

    const puedeSortearNuevo = !cupoCompleto && candidatosDisponiblesTombola.length > 0;

    const participantesFiltrados = useMemo(() => {
        let base = resumen.participantes;
        if (filtroVista === 'acciones') base = resumen.elegibles;
        else if (filtroVista === 'fondo') base = resumen.conFondoSinAccion;

        const termino = busqueda.trim().toLocaleLowerCase('es-CR');
        if (!termino) return base;
        return base.filter((p) =>
            p.cliente.toLocaleLowerCase('es-CR').includes(termino)
            || (p.telefono && p.telefono.toLocaleLowerCase('es-CR').includes(termino))
        );
    }, [resumen, filtroVista, busqueda]);

    return (
        <>
            {/* FICHA DE CONFIGURACIÓN EDITABLE */}
            <Card className="sorteo-config-card border-0 shadow-sm mb-4">
                <Card.Body>
                    <div className="d-flex justify-content-between align-items-start flex-wrap gap-3">
                        <div>
                            <div className="d-flex align-items-center flex-wrap gap-2 mb-2">
                                <h4 className="fw-bold m-0">{sorteo.nombre}</h4>
                                <Badge bg={metaEstado.bg} className={metaEstado.bg === 'info' ? 'text-dark' : ''}>
                                    {metaEstado.texto}
                                </Badge>
                                <Badge bg={cupoCompleto ? 'warning' : 'light'} className="text-dark border">
                                    <i className="fas fa-trophy me-1 text-warning" aria-hidden="true"></i>
                                    {ganadores.length}/{cupoGanadores} {cupoGanadores === 1 ? 'ganador' : 'ganadores'}
                                </Badge>
                            </div>

                            {premios.some(Boolean) && (
                                <div className="mb-2 text-secondary small d-flex flex-wrap gap-2 align-items-center">
                                    <span>
                                        <i className="fas fa-gift text-warning me-1" aria-hidden="true"></i>
                                        <strong>{cupoGanadores === 1 ? 'Premio:' : 'Premios:'}</strong>
                                    </span>
                                    {cupoGanadores === 1 ? (
                                        <span>{premios[0]}</span>
                                    ) : (
                                        premios.map((textoPremio, idx) => (
                                            <Badge key={idx} bg="light" className="text-dark border fw-normal">
                                                <strong>{idx + 1}°:</strong> {textoPremio || 'Por definir'}
                                            </Badge>
                                        ))
                                    )}
                                </div>
                            )}

                            <div className="d-flex flex-wrap gap-3 small text-muted">
                                <span>
                                    <i className="fas fa-calendar-alt me-1" aria-hidden="true"></i>
                                    <strong>Vigencia:</strong> {formatoFechaLegible(sorteo.fecha_inicio)} al {formatoFechaLegible(sorteo.fecha_fin)}
                                </span>
                                <span>
                                    <i className="fas fa-ticket-alt me-1 text-primary" aria-hidden="true"></i>
                                    <strong>Valor por acción:</strong> {formatoColones(sorteo.monto_accion)}
                                </span>
                            </div>
                        </div>

                        <div className="d-flex flex-wrap gap-2">
                            <Button
                                variant="outline-primary"
                                size="sm"
                                className="fw-semibold d-inline-flex align-items-center gap-1"
                                onClick={() => onEditarSorteo(sorteo)}
                            >
                                <i className="fas fa-pen" aria-hidden="true"></i>
                                <span>Editar sorteo</span>
                            </Button>
                            <Button
                                variant="outline-danger"
                                size="sm"
                                className="d-inline-flex align-items-center gap-1"
                                onClick={() => onEliminarSorteo(sorteo)}
                                aria-label={`Eliminar sorteo ${sorteo.nombre}`}
                            >
                                <i className="fas fa-trash-alt" aria-hidden="true"></i>
                                <span>Eliminar</span>
                            </Button>
                        </div>
                    </div>
                </Card.Body>
            </Card>

            {/* KPIs DEL SORTEO */}
            <Row className="g-3 mb-4">
                <Col xs={12} sm={6} lg={3}>
                    <Card className="sorteo-kpi-card sorteo-kpi-card--acciones border-0 shadow-sm h-100">
                        <Card.Body>
                            <small className="text-muted fw-semibold d-block mb-1">Acciones completas</small>
                            <div className="sorteo-kpi-value text-primary">{formatoNumero(resumen.totalAcciones)}</div>
                            <small className="text-muted">1 acción cada {formatoColones(sorteo.monto_accion)}</small>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={12} sm={6} lg={3}>
                    <Card className="sorteo-kpi-card sorteo-kpi-card--clientes border-0 shadow-sm h-100">
                        <Card.Body>
                            <small className="text-muted fw-semibold d-block mb-1">Clientes con acciones</small>
                            <div className="sorteo-kpi-value">{formatoNumero(resumen.totalClientesConAcciones)}</div>
                            <small className="text-muted">
                                {resumen.conFondoSinAccion.length > 0
                                    ? `+${resumen.conFondoSinAccion.length} acumulando fondo`
                                    : `${resumen.totalParticipantesConPagos} clientes con pagos`}
                            </small>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={12} sm={6} lg={3}>
                    <Card className="sorteo-kpi-card sorteo-kpi-card--pagos border-0 shadow-sm h-100">
                        <Card.Body>
                            <small className="text-muted fw-semibold d-block mb-1">Pagos en el rango</small>
                            <div className="sorteo-kpi-value text-success">{formatoColones(resumen.totalRecaudadoPeriodo)}</div>
                            <small className="text-muted">En pedidos no cancelados</small>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={12} sm={6} lg={3}>
                    <Card className="sorteo-kpi-card sorteo-kpi-card--fondo border-0 shadow-sm h-100">
                        <Card.Body>
                            <small className="text-muted fw-semibold d-block mb-1">Saldo total a fondo</small>
                            <div className="sorteo-kpi-value">{formatoColones(resumen.totalFondoAcumulado)}</div>
                            <small className="text-muted">Guardado para próximas compras</small>
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            {/* TÓMBOLA Y GANADORES */}
            <Card className="sorteo-tombola-card border-0 shadow-sm mb-4">
                <Card.Body>
                    <div className="d-flex justify-content-between align-items-center flex-wrap gap-3">
                        <div>
                            <h5 className="fw-bold mb-1">
                                <i className="fas fa-trophy text-warning me-2" aria-hidden="true"></i>
                                Tómbola del sorteo
                            </h5>
                            <p className="small text-muted mb-0">
                                {cupoCompleto
                                    ? `Ya se completó el cupo configurado (${ganadores.length}/${cupoGanadores}). Puedes descargar o compartir la imagen de cada ganador o usar "Repetir" si hubo algún error.`
                                    : candidatosDisponiblesTombola.length > 0
                                        ? `Participan ${candidatosDisponiblesTombola.length} clientes disponibles con ${candidatosDisponiblesTombola.reduce((s, c) => s + c.acciones, 0)} acciones en juego para el ${cupoGanadores === 1 ? 'premio único' : `${siguientePosicion}° lugar`}.`
                                        : resumen.totalClientesConAcciones > 0
                                            ? `No quedan más clientes distintos con acciones completas para sortear el ${siguientePosicion}° lugar.`
                                            : 'Cuando al menos un cliente complete 1 acción dentro del rango de fechas, podrás elegir ganador al azar aquí.'}
                            </p>
                            {!cupoCompleto && resumen.totalClientesConAcciones > 0 && resumen.totalClientesConAcciones < cupoGanadores && (
                                <small className="text-warning-emphasis d-block mt-1">
                                    <i className="fas fa-info-circle me-1" aria-hidden="true"></i>
                                    Este sorteo tiene {cupoGanadores} ganadores configurados y actualmente hay {resumen.totalClientesConAcciones}{' '}
                                    {resumen.totalClientesConAcciones === 1 ? 'cliente con acciones completas' : 'clientes con acciones completas'}.
                                </small>
                            )}
                        </div>
                        <Button
                            variant={cupoCompleto ? 'outline-secondary' : 'warning'}
                            className={`fw-bold shadow-sm d-inline-flex align-items-center gap-2 ${cupoCompleto ? '' : 'text-dark'}`}
                            disabled={!puedeSortearNuevo}
                            onClick={onAbrirTombola}
                        >
                            <i className={`fas ${cupoCompleto ? 'fa-check-circle' : 'fa-dice'}`} aria-hidden="true"></i>
                            <span>
                                {cupoCompleto
                                    ? `Cupo completo (${ganadores.length}/${cupoGanadores})`
                                    : cupoGanadores === 1
                                        ? 'Elegir ganador al azar'
                                        : `Sortear ${siguientePosicion}° lugar`}
                            </span>
                        </Button>
                    </div>

                    {ganadores.length > 0 && (
                        <div className="mt-3 pt-3 border-top d-grid gap-2">
                            {ganadores.map((ganador) => (
                                <div
                                    key={ganador.id}
                                    className="sorteo-winner-item p-3 d-flex justify-content-between align-items-center flex-wrap gap-2"
                                >
                                    <div>
                                        <div className="d-flex align-items-center flex-wrap gap-2">
                                            <Badge bg="warning" className="text-dark fw-bold">
                                                {cupoGanadores === 1 ? 'Ganador' : `${ganador.posicion}° Lugar`}
                                            </Badge>
                                            <Link
                                                to={`/historial-cliente?cliente=${encodeURIComponent(ganador.cliente)}`}
                                                className="fw-bold text-decoration-none"
                                            >
                                                {ganador.cliente}
                                            </Link>
                                            <Badge bg="dark" className="sorteo-ticket-badge">
                                                Acción #{ganador.numeroBoleto}
                                            </Badge>
                                        </div>
                                        <div className="small text-muted mt-1">
                                            Ganó con <strong>{ganador.accionesAlSortear}</strong> de {ganador.totalAccionesPool} acciones ({formatoNumero(ganador.probabilidadPct, 1)}%)
                                            {ganador.premio ? <> · Premio: <strong>{ganador.premio}</strong></> : null}
                                            {ganador.fechaSorteo ? <> · {formatearFechaHoraSorteo(ganador.fechaSorteo)}</> : null}
                                        </div>
                                    </div>
                                    <div className="d-flex flex-wrap gap-2">
                                        {onGenerarImagenGanador && (
                                            <Button
                                                variant="outline-primary"
                                                size="sm"
                                                className="d-inline-flex align-items-center gap-1"
                                                onClick={() => onGenerarImagenGanador(ganador)}
                                                aria-label={`Generar imagen de ganador de ${ganador.cliente}`}
                                            >
                                                <i className="fas fa-image" aria-hidden="true"></i>
                                                <span>Imagen</span>
                                            </Button>
                                        )}
                                        {ganador.telefono && (
                                            <Button
                                                variant="success"
                                                size="sm"
                                                className="d-inline-flex align-items-center gap-1"
                                                onClick={() => onWhatsAppGanador(ganador)}
                                                aria-label={`Notificar por WhatsApp a ${ganador.cliente}`}
                                            >
                                                <i className="fab fa-whatsapp" aria-hidden="true"></i>
                                                <span>Felicitar</span>
                                            </Button>
                                        )}
                                        {onRepetirGanador && (
                                            <Button
                                                variant="outline-secondary"
                                                size="sm"
                                                className="d-inline-flex align-items-center gap-1"
                                                onClick={() => onRepetirGanador(ganador)}
                                                aria-label={`Repetir sorteo del ${ganador.posicion}° lugar (${ganador.cliente})`}
                                            >
                                                <i className="fas fa-redo" aria-hidden="true"></i>
                                                <span>Repetir</span>
                                            </Button>
                                        )}
                                        <Button
                                            variant="outline-danger"
                                            size="sm"
                                            onClick={() => onQuitarGanador(ganador)}
                                            aria-label={`Quitar a ${ganador.cliente} de ganadores`}
                                        >
                                            Quitar
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </Card.Body>
            </Card>

            {/* FILTROS Y BÚSQUEDA DE PARTICIPANTES */}
            <Card className="border-0 shadow-sm mb-3">
                <Card.Body>
                    <Row className="g-2 align-items-center">
                        <Col xs={12} md={6}>
                            <InputGroup>
                                <InputGroup.Text className="bg-light">
                                    <i className="fas fa-search text-muted" aria-hidden="true"></i>
                                </InputGroup.Text>
                                <Form.Control
                                    type="search"
                                    placeholder="Buscar cliente por nombre o teléfono..."
                                    aria-label="Buscar cliente en el sorteo"
                                    value={busqueda}
                                    onChange={(e) => setBusqueda(e.target.value)}
                                />
                                {busqueda && (
                                    <Button variant="outline-secondary" onClick={() => setBusqueda('')}>
                                        Limpiar
                                    </Button>
                                )}
                            </InputGroup>
                        </Col>
                        <Col xs={12} md={6}>
                            <div className="sorteo-filter-group d-flex flex-wrap justify-content-md-end gap-2" role="group" aria-label="Filtrar clientes del sorteo">
                                <Button
                                    size="sm"
                                    variant={filtroVista === 'todos' ? 'primary' : 'outline-primary'}
                                    onClick={() => setFiltroVista('todos')}
                                >
                                    Todos ({resumen.participantes.length})
                                </Button>
                                <Button
                                    size="sm"
                                    variant={filtroVista === 'acciones' ? 'primary' : 'outline-primary'}
                                    onClick={() => setFiltroVista('acciones')}
                                >
                                    Con acciones ({resumen.elegibles.length})
                                </Button>
                                <Button
                                    size="sm"
                                    variant={filtroVista === 'fondo' ? 'primary' : 'outline-primary'}
                                    onClick={() => setFiltroVista('fondo')}
                                >
                                    Solo fondo ({resumen.conFondoSinAccion.length})
                                </Button>
                            </div>
                        </Col>
                    </Row>
                </Card.Body>
            </Card>

            {/* TABLA RESPONSIVE DE ACCIONES Y FONDO */}
            <Card className="border-0 shadow-sm">
                <Card.Header className="bg-white fw-bold d-flex justify-content-between align-items-center flex-wrap gap-2">
                    <span>Participación por cliente ({participantesFiltrados.length})</span>
                    <small className="text-muted fw-normal">
                        Los pagos del rango se suman automáticamente para completar acciones de {formatoColones(sorteo.monto_accion)}
                    </small>
                </Card.Header>
                <Card.Body className="p-0">
                    {participantesFiltrados.length === 0 ? (
                        <div className="p-4 text-center text-muted">
                            {resumen.participantes.length === 0
                                ? 'No hay pagos de clientes registrados dentro del rango de fechas de este sorteo.'
                                : 'Ningún cliente coincide con el filtro actual.'}
                        </div>
                    ) : (
                        <div className="table-responsive mobile-card-table-wrap">
                            <Table hover className="mobile-card-table align-middle mb-0">
                                <thead className="table-light">
                                    <tr>
                                        <th>Cliente</th>
                                        <th>Pagado en rango</th>
                                        <th>Acciones completas</th>
                                        <th>Saldo a fondo</th>
                                        <th className="text-end">Detalle / Aviso</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {participantesFiltrados.map((p) => {
                                        const premioGanado = mapaGanadores.get(p.clave);
                                        return (
                                            <tr key={p.clave}>
                                                <td data-label="Cliente">
                                                    <div className="mobile-table-value">
                                                        <div className="d-flex align-items-center flex-wrap gap-1 justify-content-end justify-content-md-start">
                                                            <Link
                                                                to={`/historial-cliente?cliente=${encodeURIComponent(p.cliente)}`}
                                                                className="fw-bold text-decoration-none"
                                                            >
                                                                {p.cliente}
                                                            </Link>
                                                            {premioGanado && (
                                                                <Badge bg="warning" className="text-dark">
                                                                    <i className="fas fa-trophy me-1" aria-hidden="true"></i>
                                                                    {cupoGanadores === 1 ? 'Ganador' : `${premioGanado.posicion}° Ganador`}
                                                                </Badge>
                                                            )}
                                                        </div>
                                                        <div className="small text-muted">
                                                            {p.telefono ? (
                                                                <span><i className="fas fa-phone me-1" aria-hidden="true"></i>{p.telefono} · </span>
                                                            ) : null}
                                                            Último pago: {formatoFechaLegible(p.ultimaFechaPago)}
                                                        </div>
                                                    </div>
                                                </td>

                                                <td data-label="Pagado en rango">
                                                    <div className="mobile-table-value">
                                                        <div className="fw-bold text-success">{formatoColones(p.totalPagado)}</div>
                                                        <small className="text-muted">
                                                            {p.cantidadPagos === 1 ? '1 pago registrado' : `${p.cantidadPagos} pagos registrados`}
                                                        </small>
                                                    </div>
                                                </td>

                                                <td data-label="Acciones completas">
                                                    <div className="mobile-table-value">
                                                        {p.acciones > 0 ? (
                                                            <>
                                                                <Badge bg="primary" pill className="fs-6 sorteo-ticket-badge">
                                                                    {p.acciones} {p.acciones === 1 ? 'acción' : 'acciones'}
                                                                </Badge>
                                                                <div className="small text-muted mt-1 sorteo-ticket-badge">
                                                                    {p.boletoInicio === p.boletoFin
                                                                        ? `Acción #${p.boletoInicio}`
                                                                        : `Acciones #${p.boletoInicio} – #${p.boletoFin}`}
                                                                    {' · '}
                                                                    {formatoNumero(p.probabilidadPct, 1)}%
                                                                </div>
                                                            </>
                                                        ) : (
                                                            <Badge bg="light" className="text-secondary border">
                                                                0 acciones aún
                                                            </Badge>
                                                        )}
                                                    </div>
                                                </td>

                                                <td data-label="Saldo a fondo" className="sorteo-fondo-cell">
                                                    <div className="mobile-table-value">
                                                        <div className="d-flex justify-content-between align-items-baseline gap-2 mb-1">
                                                            <strong className={p.fondo > 0 ? 'text-primary' : 'text-muted'}>
                                                                {formatoColones(p.fondo)}
                                                            </strong>
                                                            <small className="text-muted">
                                                                {p.progresoSiguientePct}%
                                                            </small>
                                                        </div>
                                                        <ProgressBar
                                                            variant={p.fondo > 0 ? 'info' : 'secondary'}
                                                            now={p.progresoSiguientePct}
                                                            style={{ height: '7px' }}
                                                            aria-label={`Progreso de ${p.cliente} hacia otra acción: ${p.progresoSiguientePct}%`}
                                                        />
                                                        <div className="small text-muted mt-1">
                                                            {p.fondo > 0
                                                                ? `Faltan ${formatoColones(p.faltanteSiguiente)} para otra acción`
                                                                : `Sin sobrante · ${formatoColones(sorteo.monto_accion)} para otra`}
                                                        </div>
                                                    </div>
                                                </td>

                                                <td data-label="Detalle / Aviso" className="text-md-end">
                                                    <div className="mobile-table-value d-flex flex-wrap justify-content-end gap-1">
                                                        <Button
                                                            variant="outline-secondary"
                                                            size="sm"
                                                            onClick={() => setParticipanteDetalle(p)}
                                                            aria-label={`Ver pagos de ${p.cliente}`}
                                                        >
                                                            Ver pagos
                                                        </Button>
                                                        {p.telefono && (
                                                            <Button
                                                                variant="outline-success"
                                                                size="sm"
                                                                onClick={() => onWhatsAppParticipante(p)}
                                                                aria-label={`Enviar resumen de acciones por WhatsApp a ${p.cliente}`}
                                                                title="Enviar acciones y fondo por WhatsApp"
                                                            >
                                                                <i className="fab fa-whatsapp" aria-hidden="true"></i>
                                                            </Button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </Table>
                        </div>
                    )}
                </Card.Body>
            </Card>

            {/* MODAL DE DESGLOSE DE PAGOS DEL CLIENTE */}
            <Modal
                show={Boolean(participanteDetalle)}
                onHide={() => setParticipanteDetalle(null)}
                centered
            >
                <Modal.Header closeButton>
                    <Modal.Title className="h5 fw-bold">
                        Pagos en sorteo · {participanteDetalle?.cliente}
                    </Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    {participanteDetalle && (
                        <>
                            <div className="p-3 rounded bg-light border mb-3 small">
                                <div className="d-flex justify-content-between mb-1">
                                    <span>Total pagado en el período:</span>
                                    <strong className="text-success">{formatoColones(participanteDetalle.totalPagado)}</strong>
                                </div>
                                <div className="d-flex justify-content-between mb-1">
                                    <span>Acciones completas ({formatoColones(sorteo.monto_accion)} c/u):</span>
                                    <strong className="text-primary">{participanteDetalle.acciones}</strong>
                                </div>
                                <div className="d-flex justify-content-between">
                                    <span>Saldo acumulado a fondo:</span>
                                    <strong>{formatoColones(participanteDetalle.fondo)}</strong>
                                </div>
                            </div>

                            <h6 className="fw-bold small text-muted mb-2">
                                Abonos y pagos contabilizados ({participanteDetalle.pagos.length})
                            </h6>
                            <div className="list-group list-group-flush border rounded">
                                {participanteDetalle.pagos.map((pago, idx) => (
                                    <div
                                        key={`${pago.pedidoId}-${pago.fecha}-${idx}`}
                                        className="list-group-item d-flex justify-content-between align-items-start gap-2 py-2"
                                    >
                                        <div className="small">
                                            <div className="fw-semibold">{pago.producto}</div>
                                            <div className="text-muted">
                                                {formatoFechaLegible(pago.fecha)} · {pago.metodo}
                                            </div>
                                        </div>
                                        <Badge bg="success" pill className="align-self-center">
                                            {formatoColones(pago.monto)}
                                        </Badge>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" onClick={() => setParticipanteDetalle(null)}>
                        Cerrar
                    </Button>
                </Modal.Footer>
            </Modal>
        </>
    );
}
