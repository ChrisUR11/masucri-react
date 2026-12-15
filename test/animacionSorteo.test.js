import test from 'node:test';
import assert from 'node:assert/strict';
import {
    calcularAvanceCarril,
    calcularRotacionFinalRuleta,
    construirCarrilesCarrera,
    construirSecuenciaTombola,
    construirSegmentosRuleta,
    obtenerSegmentoEnAguja
} from '../src/utils/animacionSorteo.ts';

const candidatosEjemplo = [
    { clave: 'maría', cliente: 'María Pérez', acciones: 5, boletoInicio: 1, boletoFin: 5 },
    { clave: 'pedro', cliente: 'Pedro Solís', acciones: 3, boletoInicio: 6, boletoFin: 8 },
    { clave: 'ana', cliente: 'Ana Mora', acciones: 2, boletoInicio: 9, boletoFin: 10 }
];

test('construirSegmentosRuleta reparte los 360 grados proporcionalmente y apunta la aguja al ganador', () => {
    const segmentos = construirSegmentosRuleta(candidatosEjemplo);
    assert.equal(segmentos.length, 3);
    assert.equal(segmentos[0].anguloInicio, 0);
    assert.equal(segmentos[0].anguloFin, 180); // 5 de 10 acciones
    assert.equal(segmentos[1].anguloFin, 288); // +3 acciones (108°)
    assert.equal(segmentos[2].anguloFin, 360); // +2 acciones (72°)

    for (const candidato of candidatosEjemplo) {
        for (const fraccion of [0.2, 0.5, 0.8]) {
            const angulo = calcularRotacionFinalRuleta(segmentos, candidato.clave, 137.5, 6, fraccion);
            assert.ok(angulo > 137.5 + 360 * 5);
            const bajoAguja = obtenerSegmentoEnAguja(segmentos, angulo);
            assert.equal(bajoAguja?.clave, candidato.clave);
        }
    }
});

test('construirCarrilesCarrera incluye siempre al ganador y lo lleva primero al 100% en la meta', () => {
    const muchosCandidatos = Array.from({ length: 9 }, (_, i) => ({
        clave: `cliente-${i + 1}`,
        cliente: `Cliente ${i + 1}`,
        acciones: 10 - i,
        boletoInicio: 1,
        boletoFin: 1
    }));

    // Aunque el ganador sea el último candidato, debe aparecer en la pista visible.
    const carriles = construirCarrilesCarrera(muchosCandidatos, 'cliente-9', 6);
    assert.equal(carriles.length, 6);
    const carrilGanador = carriles.find((c) => c.clave === 'cliente-9');
    assert.ok(carrilGanador);
    assert.equal(carrilGanador.esGanador, true);

    assert.equal(calcularAvanceCarril(carrilGanador, 0), 0);
    assert.equal(calcularAvanceCarril(carrilGanador, 1), 100);

    for (const carril of carriles.filter((c) => !c.esGanador)) {
        assert.equal(calcularAvanceCarril(carril, 0), 0);
        assert.ok(calcularAvanceCarril(carril, 1) < 100);
    }
});

test('construirSecuenciaTombola concluye exactamente en el boleto y cliente ganador', () => {
    const secuencia = construirSecuenciaTombola(
        candidatosEjemplo,
        { ganador: candidatosEjemplo[1], numeroBoleto: 7 },
        18
    );

    assert.equal(secuencia.length, 18);
    const ultimo = secuencia[secuencia.length - 1];
    assert.deepEqual(ultimo, {
        cliente: 'Pedro Solís',
        numeroBoleto: 7,
        accionesCliente: 3
    });
});
