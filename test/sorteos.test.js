import test from 'node:test';
import assert from 'node:assert/strict';
import {
    calcularParticipacionSorteo,
    elegirGanadorSorteo,
    mensajeWhatsAppGanadorSorteo,
    mensajeWhatsAppParticipanteSorteo,
    obtenerEstadoTemporalSorteo,
    obtenerPremioPorPosicion,
    obtenerSiguientePosicionDisponible,
    validarConfiguracionSorteo
} from '../src/utils/sorteos.ts';

test('validarConfiguracionSorteo exige nombre, fechas, monto, cupo de 1 a 3 ganadores y premio por cada lugar', () => {
    const configUnGanador = validarConfiguracionSorteo({
        nombre: '  Sorteo   Navidad  ',
        premio: '  Pijama personalizada ',
        fecha_inicio: '2026-12-01',
        fecha_fin: '2026-12-31',
        monto_accion: '2000'
    });

    assert.deepEqual(configUnGanador, {
        nombre: 'Sorteo Navidad',
        cantidad_ganadores: 1,
        premios: ['Pijama personalizada'],
        premio: 'Pijama personalizada',
        fecha_inicio: '2026-12-01',
        fecha_fin: '2026-12-31',
        monto_accion: 2000
    });

    const configTresGanadores = validarConfiguracionSorteo({
        nombre: 'Gran Rifa Fin de Año',
        cantidad_ganadores: 3,
        premios: ['Combo Familiar', 'Taza Mágica', 'Llavero Sublimado'],
        fecha_inicio: '2026-12-01',
        fecha_fin: '2026-12-31',
        monto_accion: 2500
    });
    assert.equal(configTresGanadores.cantidad_ganadores, 3);
    assert.deepEqual(configTresGanadores.premios, ['Combo Familiar', 'Taza Mágica', 'Llavero Sublimado']);
    assert.equal(obtenerPremioPorPosicion(configTresGanadores, 2), 'Taza Mágica');

    // Cupo fuera de 1..3
    assert.throws(() => validarConfiguracionSorteo({
        nombre: 'Sorteo',
        cantidad_ganadores: 4,
        premios: ['A', 'B', 'C', 'D'],
        fecha_inicio: '2026-12-01',
        fecha_fin: '2026-12-31',
        monto_accion: 2000
    }), /1, 2 o 3/);

    // Falta el premio del 2° lugar cuando se eligen 2 ganadores
    assert.throws(() => validarConfiguracionSorteo({
        nombre: 'Sorteo Doble',
        cantidad_ganadores: 2,
        premios: ['Pijama', '   '],
        fecha_inicio: '2026-12-01',
        fecha_fin: '2026-12-31',
        monto_accion: 2000
    }), /2° lugar/);

    // No permite reducir el cupo por debajo de los ganadores ya sorteados
    assert.throws(() => validarConfiguracionSorteo({
        nombre: 'Sorteo Doble',
        cantidad_ganadores: 1,
        premios: ['Pijama'],
        fecha_inicio: '2026-12-01',
        fecha_fin: '2026-12-31',
        monto_accion: 2000
    }, { ganadoresActualesCount: 2 }), /ya tiene 2 ganadores registrados/);

    assert.throws(() => validarConfiguracionSorteo({
        nombre: 'Sorteo',
        premio: 'Taza',
        fecha_inicio: '2026-02-30',
        fecha_fin: '2026-03-10',
        monto_accion: 2000
    }), /fecha de inicio válida/);

    assert.throws(() => validarConfiguracionSorteo({
        nombre: 'Sorteo',
        premio: 'Taza',
        fecha_inicio: '2026-12-20',
        fecha_fin: '2026-12-10',
        monto_accion: 2000
    }), /anterior a la fecha de inicio/);

    assert.throws(() => validarConfiguracionSorteo({
        nombre: 'Sorteo',
        premio: 'Taza',
        fecha_inicio: '2026-12-01',
        fecha_fin: '2026-12-31',
        monto_accion: 1500.125
    }), /dos decimales/);
});

test('acumula pagos de un cliente: 11.000 con acción de 2.000 da 5 acciones y 1.000 a fondo, y otra compra completa la 6ta', () => {
    const sorteo = {
        fecha_inicio: '2026-12-01',
        fecha_fin: '2026-12-31',
        monto_accion: 2000
    };

    const pedidos = [
        {
            id: 'ped-1',
            cliente: ' María   Pérez ',
            telefono: '8888-1111',
            producto: 'Pijama familiar',
            estado: 'En producción',
            monto_pagado: 5000,
            fecha_solicitud: '2026-12-03',
            historial_pagos: [
                { fecha: '2026-12-03', monto: 5000, metodo: 'Sinpe Móvil', movimiento_id: 'mov-1' }
            ]
        },
        {
            id: 'ped-2',
            cliente: 'maría pérez',
            telefono: '8888-2222',
            producto: 'Taza navideña',
            estado: 'Entregado',
            monto_pagado: 6000,
            fecha_solicitud: '2026-12-10',
            fecha_cierre: '2026-12-12',
            historial_pagos: [
                { fecha: '2026-12-12', monto: 6000, metodo: 'Efectivo', movimiento_id: 'mov-2' }
            ]
        }
    ];

    const movimientos = [
        { id: 'mov-1', pedido_id: 'ped-1', tipo: 'entrada', fecha: '2026-12-03', monto: 5000, metodo_pago: 'Sinpe Móvil' },
        { id: 'mov-2', pedido_id: 'ped-2', tipo: 'entrada', fecha: '2026-12-12', monto: 6000, metodo_pago: 'Efectivo' }
    ];

    const resumenInicial = calcularParticipacionSorteo(pedidos, movimientos, sorteo);
    assert.equal(resumenInicial.totalAcciones, 5);
    assert.equal(resumenInicial.totalRecaudadoPeriodo, 11000);
    assert.equal(resumenInicial.totalFondoAcumulado, 1000);

    const maria = resumenInicial.participantes[0];
    assert.equal(maria.acciones, 5);
    assert.equal(maria.fondo, 1000);
    assert.equal(maria.faltanteSiguiente, 1000);

    const pedidosConOtraCompra = [
        ...pedidos,
        {
            id: 'ped-3',
            cliente: 'María Pérez',
            producto: 'Llavero',
            estado: 'Entregado',
            monto_pagado: 1000,
            fecha_solicitud: '2026-12-18',
            fecha_cierre: '2026-12-18',
            historial_pagos: [{ fecha: '2026-12-18', monto: 1000, metodo: 'Efectivo' }]
        }
    ];

    const resumenCompletado = calcularParticipacionSorteo(pedidosConOtraCompra, movimientos, sorteo);
    assert.equal(resumenCompletado.participantes[0].acciones, 6);
    assert.equal(resumenCompletado.participantes[0].fondo, 0);
});

test('excluye pedidos cancelados, abonos anulados y pagos fuera de fechas, y soporta pedidos históricos sin historial_pagos', () => {
    const sorteo = {
        fecha_inicio: '2026-11-01',
        fecha_fin: '2026-11-30',
        monto_accion: 2000
    };

    const pedidos = [
        {
            id: 'p-activo',
            cliente: 'Ana Sol',
            producto: 'Camisa',
            estado: 'Por Retirar',
            monto_pagado: 4500,
            fecha_solicitud: '2026-10-25',
            historial_pagos: [
                { fecha: '2026-10-25', monto: 1000, metodo: 'Efectivo', movimiento_id: 'm-oct' },
                { fecha: '2026-11-05', monto: 2000, metodo: 'Sinpe Móvil', movimiento_id: 'm-anulado', anulado: true },
                { fecha: '2026-11-05', monto: 3500, metodo: 'Sinpe Móvil', movimiento_id: 'm-nov' }
            ]
        },
        {
            id: 'p-cancelado',
            cliente: 'Ana Sol',
            producto: 'Gorra',
            estado: 'Cancelado',
            monto_pagado: 4000,
            fecha_solicitud: '2026-11-10',
            historial_pagos: [{ fecha: '2026-11-10', monto: 4000, metodo: 'Efectivo' }]
        },
        {
            id: 'p-historico',
            cliente: 'Carlos Mora',
            producto: 'Taza',
            estado: 'Entregado',
            monto_pagado: 1500,
            fecha_solicitud: '2026-11-12',
            fecha_cierre: '2026-11-14'
        }
    ];

    const movimientos = [
        { id: 'm-oct', pedido_id: 'p-activo', tipo: 'entrada', fecha: '2026-10-25', monto: 1000 },
        { id: 'm-anulado', pedido_id: 'p-activo', tipo: 'entrada', fecha: '2026-11-05', monto: 2000, anulado: true },
        { id: 'm-nov', pedido_id: 'p-activo', tipo: 'entrada', fecha: '2026-11-05', monto: 3500 }
    ];

    const resumen = calcularParticipacionSorteo(pedidos, movimientos, sorteo);
    assert.equal(
        resumen.totalRecaudadoPeriodo,
        resumen.totalAcciones * resumen.montoAccion + resumen.totalFondoAcumulado
    );
    assert.equal(resumen.elegibles[0].cliente, 'Ana Sol');
    assert.equal(resumen.elegibles[0].acciones, 1);
    assert.equal(resumen.conFondoSinAccion[0].cliente, 'Carlos Mora');
    assert.equal(resumen.conFondoSinAccion[0].fondo, 1500);
});

test('maneja montos con centavos sin errores de coma flotante', () => {
    const sorteo = {
        fecha_inicio: '2026-12-01',
        fecha_fin: '2026-12-31',
        monto_accion: 1000
    };
    const pedidos = [
        {
            id: 'p-dec',
            cliente: 'Laura',
            estado: 'Entregado',
            monto_pagado: 1999.99,
            historial_pagos: [
                { fecha: '2026-12-01', monto: 666.66, metodo: 'Sinpe Móvil' },
                { fecha: '2026-12-02', monto: 666.66, metodo: 'Sinpe Móvil' },
                { fecha: '2026-12-03', monto: 666.67, metodo: 'Sinpe Móvil' }
            ]
        }
    ];

    const resumen = calcularParticipacionSorteo(pedidos, [], sorteo);
    assert.equal(resumen.participantes[0].totalPagado, 1999.99);
    assert.equal(resumen.participantes[0].acciones, 1);
    assert.equal(resumen.participantes[0].fondo, 999.99);
    assert.equal(resumen.participantes[0].faltanteSiguiente, 0.01);
});

test('elegirGanadorSorteo valida el límite de 1, 2 o 3 ganadores, ocupa puestos vacantes y permite repetir un puesto', () => {
    const sorteo = {
        fecha_inicio: '2026-12-01',
        fecha_fin: '2026-12-31',
        monto_accion: 2000
    };
    const pedidos = [
        {
            id: '1',
            cliente: 'María',
            estado: 'Entregado',
            monto_pagado: 10000,
            historial_pagos: [{ fecha: '2026-12-05', monto: 10000, metodo: 'Efectivo' }]
        },
        {
            id: '2',
            cliente: 'Pedro',
            estado: 'Entregado',
            monto_pagado: 4000,
            historial_pagos: [{ fecha: '2026-12-06', monto: 4000, metodo: 'Efectivo' }]
        },
        {
            id: '3',
            cliente: 'Sofía',
            estado: 'Entregado',
            monto_pagado: 1000,
            historial_pagos: [{ fecha: '2026-12-07', monto: 1000, metodo: 'Efectivo' }]
        }
    ];

    const resumen = calcularParticipacionSorteo(pedidos, [], sorteo);

    // Con cupo de 1 ganador: bloquea intentar sacar un 2do ganador nuevo
    const primero = elegirGanadorSorteo(resumen, [], () => 0, { cantidadGanadores: 1 });
    assert.equal(primero.ganador.cliente, 'María');
    assert.equal(primero.posicion, 1);

    assert.throws(
        () => elegirGanadorSorteo(resumen, [{ claveCliente: 'maría', posicion: 1 }], () => 0, { cantidadGanadores: 1 }),
        /1 único ganador/
    );

    // Pero al repetir el 1° lugar (excluyendo el registro anterior y pasando posicionForzada: 1), sí permite sortear de nuevo
    const repetido = elegirGanadorSorteo(resumen, [], () => 6 / 7, { cantidadGanadores: 1, posicionForzada: 1 });
    assert.equal(repetido.ganador.cliente, 'Pedro');
    assert.equal(repetido.posicion, 1);

    // Con cupo de 3 ganadores pero solo 2 clientes con acciones completas: el 3° lugar informa falta de clientes distintos
    const segundo = elegirGanadorSorteo(resumen, [{ claveCliente: 'maría', posicion: 1 }], () => 0, { cantidadGanadores: 3 });
    assert.equal(segundo.ganador.cliente, 'Pedro');
    assert.equal(segundo.posicion, 2);

    assert.throws(
        () => elegirGanadorSorteo(
            resumen,
            [{ claveCliente: 'maría', posicion: 1 }, { claveCliente: 'pedro', posicion: 2 }],
            () => 0,
            { cantidadGanadores: 3 }
        ),
        /No quedan suficientes clientes distintos/
    );

    // Si se quitó el 1° lugar y aún existe el 2° lugar, el siguiente puesto libre vuelve a ser el 1°
    assert.equal(obtenerSiguientePosicionDisponible([{ posicion: 2 }], 2), 1);
});

test('clasifica estado temporal y arma mensajes de WhatsApp adaptados a 1 o varios ganadores', () => {
    const sorteoMultiple = {
        nombre: 'Sorteo Verano',
        cantidad_ganadores: 2,
        premios: ['Combo sublimado', 'Taza'],
        premio: 'Combo sublimado',
        fecha_inicio: '2026-12-10',
        fecha_fin: '2026-12-20',
        monto_accion: 2000
    };

    assert.equal(obtenerEstadoTemporalSorteo(sorteoMultiple, '2026-12-09'), 'programado');
    assert.equal(obtenerEstadoTemporalSorteo(sorteoMultiple, '2026-12-10'), 'activo');
    assert.equal(obtenerEstadoTemporalSorteo(sorteoMultiple, '2026-12-21'), 'finalizado');

    const msgParticipante = mensajeWhatsAppParticipanteSorteo(
        sorteoMultiple,
        { cliente: 'María', acciones: 5, fondo: 1000, faltanteSiguiente: 1000 },
        (m) => `₡${m}`
    );
    assert.match(msgParticipante, /5 acciones completas/);

    const msgSegundoLugar = mensajeWhatsAppGanadorSorteo(
        sorteoMultiple,
        { cliente: 'Pedro', posicion: 2, numeroBoleto: 7 }
    );
    assert.match(msgSegundoLugar, /2° lugar/);
    assert.match(msgSegundoLugar, /Taza/);
});
