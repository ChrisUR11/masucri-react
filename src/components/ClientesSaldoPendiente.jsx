import { useMemo, useState } from 'react';
import { Badge, Button, Col, Form, InputGroup, Row } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { formatoFechaLegible } from '../utils/fecha';
import { formatoColones } from '../utils/formato';
import './ClientesSaldoPendiente.css';

const LIMITE_VISIBLE = 6;

export default function ClientesSaldoPendiente({
    resumen,
    onVerPedido,
    onAbonarPedido,
    onWhatsAppPedido,
    procesandoId = null
}) {
    const [abierto, setAbierto] = useState(false);
    const [busqueda, setBusqueda] = useState('');
    const [mostrarTodos, setMostrarTodos] = useState(false);

    const { clientes = [], totalClientes = 0, totalPedidos = 0, totalPorCobrar = 0 } = resumen || {};

    const clientesFiltrados = useMemo(() => {
        const termino = busqueda.trim().toLocaleLowerCase('es-CR');
        if (!termino) return clientes;
        return clientes.filter((c) => c.cliente.toLocaleLowerCase('es-CR').includes(termino)
            || c.pedidos.some((orden) => orden.resumen.toLocaleLowerCase('es-CR').includes(termino)));
    }, [clientes, busqueda]);

    const visibles = mostrarTodos || busqueda.trim()
        ? clientesFiltrados
        : clientesFiltrados.slice(0, LIMITE_VISIBLE);

    if (totalClientes === 0) {
        return (
            <section
                className="pending-clients-panel pending-clients-panel--empty mb-3 d-print-none"
                aria-label="Clientes con saldo pendiente"
            >
                <div className="pending-clients-header">
                    <div className="pending-clients-title-wrap">
                        <span className="pending-clients-icon" aria-hidden="true">
                            <i className="fas fa-check"></i>
                        </span>
                        <div className="pending-clients-heading">
                            <h4>Clientes con saldo pendiente</h4>
                            <small>No hay pedidos entregados en Historial con saldo pendiente por cobrar.</small>
                        </div>
                    </div>
                    <div className="pending-clients-actions">
                        <Button as={Link} to="/historial" variant="outline-secondary" size="sm">
                            <i className="fas fa-history me-1" aria-hidden="true"></i>Historial
                        </Button>
                    </div>
                </div>
            </section>
        );
    }

    return (
        <section className="pending-clients-panel mb-3 d-print-none" aria-labelledby="clientes-saldo-titulo">
            <div className="pending-clients-header">
                <button
                    type="button"
                    className="pending-clients-toggle"
                    onClick={() => setAbierto((actual) => !actual)}
                    aria-expanded={abierto}
                    aria-controls="clientes-saldo-contenido"
                >
                    <span className="pending-clients-title-wrap">
                        <span className="pending-clients-icon" aria-hidden="true">
                            <i className="fas fa-hand-holding-usd"></i>
                        </span>
                        <span className="pending-clients-heading">
                            <h4 id="clientes-saldo-titulo">Clientes con saldo pendiente</h4>
                            <small>Pedidos ya entregados en Historial que quedaron con saldo</small>
                        </span>
                    </span>
                    <span className="pending-clients-badges">
                        <Badge bg="warning" text="dark">
                            {totalClientes} {totalClientes === 1 ? 'cliente' : 'clientes'}
                            {totalPedidos > totalClientes ? ` · ${totalPedidos} pedidos` : ''}
                        </Badge>
                        <Badge bg="danger">Por cobrar: {formatoColones(totalPorCobrar)}</Badge>
                    </span>
                </button>

                <div className="pending-clients-actions">
                    <Button
                        type="button"
                        variant={abierto ? 'primary' : 'outline-primary'}
                        size="sm"
                        className="d-inline-flex align-items-center gap-1"
                        onClick={() => setAbierto((actual) => !actual)}
                        aria-expanded={abierto}
                        aria-controls="clientes-saldo-contenido"
                    >
                        <span>{abierto ? 'Ocultar' : 'Ver clientes'}</span>
                        <i className={`fas fa-chevron-${abierto ? 'up' : 'down'}`} aria-hidden="true"></i>
                    </Button>
                    <Button
                        as={Link}
                        to="/historial"
                        variant="outline-secondary"
                        size="sm"
                        className="d-inline-flex align-items-center gap-1"
                    >
                        <i className="fas fa-history" aria-hidden="true"></i>
                        <span>Ir a Historial</span>
                    </Button>
                </div>
            </div>

            {abierto && (
                <div id="clientes-saldo-contenido" className="pending-clients-body">
                    {totalClientes > 4 && (
                        <InputGroup size="sm" className="mb-3">
                            <InputGroup.Text className="bg-white">
                                <i className="fas fa-search text-muted" aria-hidden="true"></i>
                            </InputGroup.Text>
                            <Form.Control
                                type="search"
                                placeholder="Filtrar cliente o producto entregado con saldo..."
                                value={busqueda}
                                onChange={(e) => setBusqueda(e.target.value)}
                                aria-label="Filtrar clientes con saldo pendiente"
                            />
                            {busqueda && (
                                <Button variant="outline-secondary" onClick={() => setBusqueda('')}>
                                    Limpiar
                                </Button>
                            )}
                        </InputGroup>
                    )}

                    {visibles.length === 0 ? (
                        <p className="small text-muted text-center py-2 mb-0">
                            No hay clientes con saldo entregado que coincidan con la búsqueda.
                        </p>
                    ) : (
                        <Row className="g-2">
                            {visibles.map((item) => (
                                <Col xs={12} md={6} xl={4} key={item.clave}>
                                    <article className="pending-client-card">
                                        <div className="pending-client-card__top">
                                            <Link
                                                to={`/historial-cliente?cliente=${encodeURIComponent(item.cliente)}`}
                                                className="pending-client-card__name"
                                                title={`Ver historial completo de ${item.cliente}`}
                                            >
                                                {item.cliente}
                                            </Link>
                                            <Badge bg="danger" className="flex-shrink-0">
                                                Debe {formatoColones(item.deuda)}
                                            </Badge>
                                        </div>

                                        <div className="pending-client-card__meta">
                                            <span>
                                                {item.diasDeuda == null
                                                    ? 'Pedido entregado'
                                                    : item.diasDeuda === 0
                                                        ? 'Entregado hoy'
                                                        : `Entregado hace ${item.diasDeuda} ${item.diasDeuda === 1 ? 'día' : 'días'}`}
                                            </span>
                                            {item.pedidos.length > 1 && (
                                                <span className="fw-semibold">{item.pedidos.length} pedidos con saldo</span>
                                            )}
                                        </div>

                                        <div className="pending-client-orders">
                                            {item.pedidos.map((orden) => {
                                                const ocupado = procesandoId === orden.id;
                                                return (
                                                    <div key={orden.id} className="pending-client-order">
                                                        <div className="pending-client-order__info">
                                                            <span className="pending-client-order__product">
                                                                {orden.resumen}
                                                                {orden.fechaReferencia && (
                                                                    <small className="text-muted d-block">
                                                                        Cierre: {formatoFechaLegible(orden.fechaReferencia)}
                                                                    </small>
                                                                )}
                                                            </span>
                                                            {item.pedidos.length > 1 && (
                                                                <strong className="text-danger flex-shrink-0">
                                                                    {formatoColones(orden.deuda)}
                                                                </strong>
                                                            )}
                                                        </div>
                                                        <div className="pending-client-order__buttons">
                                                            <Button
                                                                type="button"
                                                                variant="primary"
                                                                size="sm"
                                                                disabled={Boolean(procesandoId)}
                                                                onClick={() => onAbonarPedido(orden.pedido)}
                                                                aria-label={`Registrar abono de ${item.cliente}`}
                                                            >
                                                                <i className="fas fa-coins me-1" aria-hidden="true"></i>
                                                                {ocupado ? 'Procesando...' : 'Abonar'}
                                                            </Button>
                                                            <Button
                                                                type="button"
                                                                variant="outline-secondary"
                                                                size="sm"
                                                                disabled={Boolean(procesandoId)}
                                                                onClick={() => onVerPedido(orden.pedido)}
                                                                aria-label={`Ver detalle del pedido entregado de ${item.cliente}`}
                                                            >
                                                                <i className="fas fa-eye me-1" aria-hidden="true"></i>
                                                                Ver
                                                            </Button>
                                                            {orden.pedido.telefono && (
                                                                <Button
                                                                    type="button"
                                                                    variant="outline-success"
                                                                    size="sm"
                                                                    onClick={() => onWhatsAppPedido(orden.pedido)}
                                                                    aria-label={`Contactar por WhatsApp a ${item.cliente}`}
                                                                    title={`WhatsApp: ${orden.pedido.telefono}`}
                                                                >
                                                                    <i className="fab fa-whatsapp" aria-hidden="true"></i>
                                                                </Button>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </article>
                                </Col>
                            ))}
                        </Row>
                    )}

                    {!busqueda.trim() && clientesFiltrados.length > LIMITE_VISIBLE && (
                        <div className="text-center mt-3">
                            <Button
                                type="button"
                                variant="outline-primary"
                                size="sm"
                                onClick={() => setMostrarTodos((actual) => !actual)}
                            >
                                {mostrarTodos
                                    ? 'Mostrar menos'
                                    : `Ver todos los clientes (${clientesFiltrados.length})`}
                            </Button>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}
