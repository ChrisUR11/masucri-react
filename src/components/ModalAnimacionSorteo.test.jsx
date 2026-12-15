import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ModalAnimacionSorteo from './ModalAnimacionSorteo';

const sorteoEjemplo = {
    id: 'sorteo-1',
    nombre: 'Sorteo Aniversario',
    cantidad_ganadores: 2,
    premios: ['Combo MASUCRI', 'Taza Mágica'],
    premio: 'Combo MASUCRI',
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
    cantidadPagos: 1,
    totalPagado: 6000,
    acciones: 3,
    fondo: 0,
    faltanteSiguiente: 2000,
    progresoSiguientePct: 0,
    boletoInicio: 1,
    boletoFin: 3,
    probabilidadPct: 60,
    ultimaFechaPago: '2026-12-10',
    pagos: []
};

const pedro = {
    clave: 'pedro solís',
    cliente: 'Pedro Solís',
    telefono: '8888-2222',
    esAnonimo: false,
    cantidadPagos: 1,
    totalPagado: 4000,
    acciones: 2,
    fondo: 0,
    faltanteSiguiente: 2000,
    progresoSiguientePct: 0,
    boletoInicio: 4,
    boletoFin: 5,
    probabilidadPct: 40,
    ultimaFechaPago: '2026-12-11',
    pagos: []
};

const resumenEjemplo = {
    montoAccion: 2000,
    fechaInicio: '2026-12-01',
    fechaFin: '2026-12-31',
    participantes: [maria, pedro],
    elegibles: [maria, pedro],
    conFondoSinAccion: [],
    totalParticipantesConPagos: 2,
    totalClientesConAcciones: 2,
    totalAcciones: 5,
    totalRecaudadoPeriodo: 10000,
    totalFondoAcumulado: 0
};

describe('ModalAnimacionSorteo', () => {
    it('exige premio antes de girar, permite elegir animación, generar imagen y repetir el sorteo', async () => {
        const user = userEvent.setup();
        const onGenerarImagenGanador = vi.fn();
        const ganadorUno = {
            id: 'gan-1',
            posicion: 1,
            cliente: 'María Pérez',
            claveCliente: 'maría pérez',
            telefono: '8888-1111',
            accionesAlSortear: 3,
            totalAccionesPool: 5,
            numeroBoleto: 2,
            probabilidadPct: 60,
            premio: 'Combo MASUCRI'
        };
        const ganadorReemplazo = {
            id: 'gan-2',
            posicion: 1,
            cliente: 'Pedro Solís',
            claveCliente: 'pedro solís',
            telefono: '8888-2222',
            accionesAlSortear: 2,
            totalAccionesPool: 5,
            numeroBoleto: 5,
            probabilidadPct: 40,
            premio: 'Combo MASUCRI',
            repetido: true
        };

        const onGuardarResultado = vi
            .fn()
            .mockResolvedValueOnce(ganadorUno)
            .mockResolvedValueOnce(ganadorReemplazo);

        render(
            <ModalAnimacionSorteo
                show
                onHide={vi.fn()}
                sorteo={sorteoEjemplo}
                resumen={resumenEjemplo}
                onGuardarResultado={onGuardarResultado}
                onWhatsAppGanador={vi.fn()}
                onGenerarImagenGanador={onGenerarImagenGanador}
                duracionMs={0}
            />
        );

        // Si se borra el premio, bloquea el inicio hasta indicar qué ganará
        const campoPremio = screen.getByLabelText(/Premio para el 1° lugar/i);
        await user.clear(campoPremio);
        await user.click(screen.getByRole('button', { name: /¡Iniciar sorteo!/i }));
        expect(screen.getByText(/Indica qué premio ganará el 1° lugar/i)).toBeInTheDocument();
        expect(onGuardarResultado).not.toHaveBeenCalled();

        await user.type(campoPremio, 'Combo MASUCRI');

        // Cambiar entre modos visuales
        await user.click(screen.getByRole('radio', { name: /Carrera/i }));
        expect(screen.getByRole('region', { name: /Pista de carrera/i })).toBeInTheDocument();

        await user.click(screen.getByRole('radio', { name: /Tómbola/i }));
        await user.click(screen.getByRole('button', { name: /¡Iniciar sorteo!/i }));

        expect(onGuardarResultado).toHaveBeenCalledTimes(1);
        expect(await screen.findByText(/¡Ganador del 1° Lugar!/i)).toBeInTheDocument();

        // Disparar captura/imagen oficial del ganador recién sorteado
        await user.click(screen.getByRole('button', { name: /Imagen de ganador/i }));
        expect(onGenerarImagenGanador).toHaveBeenCalledWith(ganadorUno);

        // Repetir sorteo reemplazando gan-1 aunque salga otro ganador distinto
        await user.click(screen.getByRole('button', { name: /Repetir sorteo/i }));
        await user.click(screen.getByRole('button', { name: /¡Girar de nuevo y reemplazar!/i }));
        expect(onGuardarResultado).toHaveBeenCalledTimes(2);
        expect(onGuardarResultado.mock.calls[1][0].ganadorIdReemplazar).toBe('gan-1');
        expect(await screen.findByRole('heading', { name: 'Pedro Solís' })).toBeInTheDocument();
    });
});
