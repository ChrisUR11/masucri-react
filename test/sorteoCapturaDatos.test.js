import test from 'node:test';
import assert from 'node:assert/strict';
import { prepararDatosCapturaGanador } from '../src/utils/sorteoCapturaDatos.ts';

test('prepararDatosCapturaGanador exige qué premio ganó y adapta el encabezado según 1, 2 o 3 ganadores', () => {
    const sorteoUnico = {
        nombre: 'Sorteo Día de la Madre',
        cantidad_ganadores: 1,
        premios: ['Pijama personalizada'],
        fecha_inicio: '2026-08-01',
        fecha_fin: '2026-08-15',
        monto_accion: 2000
    };

    const ganador = {
        cliente: 'María José Ulloa',
        posicion: 1,
        numeroBoleto: 4,
        accionesAlSortear: 5,
        fechaSorteo: '2026-08-16T18:30:00.000Z'
    };

    const capturaUnico = prepararDatosCapturaGanador(sorteoUnico, ganador);
    assert.equal(capturaUnico.encabezadoPuesto, 'GANADOR OFICIAL DEL SORTEO');
    assert.equal(capturaUnico.premio, 'Pijama personalizada');
    assert.equal(capturaUnico.accionGanadora, 'Acción #4');
    assert.match(capturaUnico.nombreArchivo, /^Ganador_Sorteo_MASUCRI_1L_Maria_Jose_Ulloa\.png$/);

    // Con 2 o 3 ganadores indica explícitamente el lugar ganado y acepta premio confirmado al momento
    const sorteoTriple = {
        ...sorteoUnico,
        cantidad_ganadores: 3,
        premios: ['Premio 1', 'Premio 2', 'Premio 3']
    };
    const capturaSegundo = prepararDatosCapturaGanador(
        sorteoTriple,
        { ...ganador, posicion: 2 },
        'Taza mágica + llavero'
    );
    assert.equal(capturaSegundo.encabezadoPuesto, 'GANADOR OFICIAL · 2.° LUGAR');
    assert.equal(capturaSegundo.premio, 'Taza mágica + llavero');

    // Si no hay premio registrado ni confirmado, rechaza generar la imagen hasta que se indique qué ganó
    assert.throws(
        () => prepararDatosCapturaGanador({ nombre: 'Sorteo sin premio' }, { cliente: 'Ana', posicion: 1 }, '   '),
        /Indica qué premio ganó/
    );
});
