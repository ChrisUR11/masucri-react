import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import TableroSorteoDetalle from './TableroSorteoDetalle';

const sorteoBase = {
    id: 'sorteo-1',
    nombre: 'Sorteo Navideño MASUCRI',
    cantidad_ganadores: 1,
    premios: ['Pijama personalizada'],
    premio: 'Pijama personalizada',
    fecha_inicio: '2026-12-01',
    fecha_fin: '2026-12-31',
    monto_accion: 2000,
    ganadores: []
};

const maria = {
    clave: 'maría pérez',
    cliente: 'María Pérez',
    telefono: '8888-1111',
    esAnonimo: false,
    cantidadPagos: 2,
    totalPagado: 11000,
    acciones: 5,
    fondo: 1000,
    faltanteSiguiente: 1000,
    progresoSiguientePct: 50,
    boletoInicio: 1,
    boletoFin: 5,
    probabilidadPct: 100,
    ultimaFechaPago: '2026-12-12',
    pagos: [
        { pedidoId: 'p2', producto: 'Taza navideña', fecha: '2026-12-12', monto: 6000, metodo: 'Efectivo' },
        { pedidoId: 'p1', producto: 'Pijama familiar', fecha: '2026-12-03', monto: 5000, metodo: 'Sinpe Móvil' }
    ]
};

const carlosFondo = {
    clave: 'carlos mora',
    cliente: 'Carlos Mora',
    telefono: '',
    esAnonimo: false,
    cantidadPagos: 1,
    totalPagado: 1500,
    acciones: 0,
    fondo: 1500,
    faltanteSiguiente: 500,
    progresoSiguientePct: 75,
    boletoInicio: null,
    boletoFin: null,
    probabilidadPct: 0,
    ultimaFechaPago: '2026-12-14',
    pagos: [
        { pedidoId: 'p3', producto: 'Llavero', fecha: '2026-12-14', monto: 1500, metodo: 'Efectivo' }
    ]
};

const resumenEjemplo = {
    montoAccion: 2000,
    fechaInicio: '2026-12-01',
    fechaFin: '2026-12-31',
    participantes: [maria, carlosFondo],
    elegibles: [maria],
    conFondoSinAccion: [carlosFondo],
    totalParticipantesConPagos: 2,
    totalClientesConAcciones: 1,
    totalAcciones: 5,
    totalRecaudadoPeriodo: 12500,
    totalFondoAcumulado: 2500
};

describe('TableroSorteoDetalle', () => {
    it('muestra acciones completas, saldo a fondo, filtros y desglose de pagos', async () => {
        const user = userEvent.setup();
        const onEditarSorteo = vi.fn();
        const onAbrirTombola = vi.fn();
        const onWhatsAppParticipante = vi.fn();

        render(
            <MemoryRouter>
                <TableroSorteoDetalle
                    sorteo={sorteoBase}
                    resumen={resumenEjemplo}
                    hoy="2026-12-14"
                    onEditarSorteo={onEditarSorteo}
                    onEliminarSorteo={vi.fn()}
                    onAbrirTombola={onAbrirTombola}
                    onQuitarGanador={vi.fn()}
                    onWhatsAppParticipante={onWhatsAppParticipante}
                    onWhatsAppGanador={vi.fn()}
                />
            </MemoryRouter>
        );

        expect(screen.getByText('Sorteo Navideño MASUCRI')).toBeInTheDocument();
        expect(screen.getByText('Activo hoy')).toBeInTheDocument();
        expect(screen.getByText('5 acciones')).toBeInTheDocument();
        expect(screen.getByText(/Acciones #1 – #5/i)).toBeInTheDocument();
        expect(screen.getByText(/Faltan ₡1[\s.,]?000 para otra acción/i)).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: /Solo fondo \(1\)/i }));
        expect(screen.getByText('Carlos Mora')).toBeInTheDocument();
        expect(screen.queryByText('María Pérez')).not.toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: /Todos \(2\)/i }));
        await user.click(screen.getByRole('button', { name: /Ver pagos de María Pérez/i }));
        expect(screen.getByText(/Pagos en sorteo · María Pérez/i)).toBeInTheDocument();
        expect(screen.getByText('Pijama familiar')).toBeInTheDocument();
        expect(screen.getByText('Taza navideña')).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Cerrar' }));

        await user.click(screen.getByRole('button', { name: /Editar sorteo/i }));
        expect(onEditarSorteo).toHaveBeenCalledWith(sorteoBase);

        await user.click(screen.getByRole('button', { name: /Elegir ganador al azar/i }));
        expect(onAbrirTombola).toHaveBeenCalledTimes(1);

        await user.click(screen.getByRole('button', { name: /Enviar resumen de acciones por WhatsApp a María Pérez/i }));
        expect(onWhatsAppParticipante).toHaveBeenCalledWith(maria);
    });

    it('bloquea nuevos sorteos al completar el cupo, pero permite generar imagen y repetir el ganador', async () => {
        const user = userEvent.setup();
        const onRepetirGanador = vi.fn();
        const onGenerarImagenGanador = vi.fn();
        const ganadorGuardado = {
            id: 'gan-1',
            posicion: 1,
            cliente: 'María Pérez',
            claveCliente: 'maría pérez',
            telefono: '8888-1111',
            accionesAlSortear: 5,
            totalAccionesPool: 5,
            numeroBoleto: 3,
            probabilidadPct: 100,
            premio: 'Pijama personalizada'
        };

        render(
            <MemoryRouter>
                <TableroSorteoDetalle
                    sorteo={{ ...sorteoBase, ganadores: [ganadorGuardado] }}
                    resumen={resumenEjemplo}
                    hoy="2026-12-14"
                    onEditarSorteo={vi.fn()}
                    onEliminarSorteo={vi.fn()}
                    onAbrirTombola={vi.fn()}
                    onRepetirGanador={onRepetirGanador}
                    onGenerarImagenGanador={onGenerarImagenGanador}
                    onQuitarGanador={vi.fn()}
                    onWhatsAppParticipante={vi.fn()}
                    onWhatsAppGanador={vi.fn()}
                />
            </MemoryRouter>
        );

        const botonCupo = screen.getByRole('button', { name: /Cupo completo \(1\/1\)/i });
        expect(botonCupo).toBeDisabled();

        await user.click(screen.getByRole('button', { name: /Generar imagen de ganador de María Pérez/i }));
        expect(onGenerarImagenGanador).toHaveBeenCalledWith(ganadorGuardado);

        await user.click(screen.getByRole('button', { name: /Repetir sorteo del 1° lugar/i }));
        expect(onRepetirGanador).toHaveBeenCalledWith(ganadorGuardado);
    });
});
