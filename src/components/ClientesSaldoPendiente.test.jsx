import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import ClientesSaldoPendiente from './ClientesSaldoPendiente';

const pedidoEjemplo = {
    id: 'ped-1',
    cliente: 'María Pérez',
    telefono: '8888-9999',
    estado: 'Entregado',
    producto: 'Pijama talla 8',
    precio: 8500,
    monto_pagado: 3500,
    fecha_cierre: '2026-12-01'
};

const resumenConDatos = {
    totalClientes: 1,
    totalPedidos: 1,
    totalPorCobrar: 5000,
    clientes: [
        {
            clave: 'maría pérez',
            cliente: 'María Pérez',
            telefono: '8888-9999',
            deuda: 5000,
            pagado: 3500,
            diasDeuda: 8,
            pedidos: [
                {
                    id: 'ped-1',
                    pedido: pedidoEjemplo,
                    deuda: 5000,
                    resumen: '1 × Pijama talla 8',
                    fechaReferencia: '2026-12-01'
                }
            ]
        }
    ]
};

describe('ClientesSaldoPendiente', () => {
    it('muestra estado al día cuando no hay clientes con saldo pendiente', () => {
        render(
            <MemoryRouter>
                <ClientesSaldoPendiente
                    resumen={{ clientes: [], totalClientes: 0, totalPedidos: 0, totalPorCobrar: 0 }}
                    onVerPedido={vi.fn()}
                    onAbonarPedido={vi.fn()}
                    onWhatsAppPedido={vi.fn()}
                />
            </MemoryRouter>
        );

        expect(screen.getByText('Clientes con saldo pendiente')).toBeInTheDocument();
        expect(screen.getByText(/No hay pedidos entregados en Historial con saldo pendiente/i)).toBeInTheDocument();
    });

    it('despliega el listado de clientes y dispara acciones de abonar y ver', async () => {
        const user = userEvent.setup();
        const onVerPedido = vi.fn();
        const onAbonarPedido = vi.fn();
        const onWhatsAppPedido = vi.fn();

        render(
            <MemoryRouter>
                <ClientesSaldoPendiente
                    resumen={resumenConDatos}
                    onVerPedido={onVerPedido}
                    onAbonarPedido={onAbonarPedido}
                    onWhatsAppPedido={onWhatsAppPedido}
                />
            </MemoryRouter>
        );

        expect(screen.getByText('1 cliente')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: /Ver clientes/i }));

        expect(screen.getByText('María Pérez')).toBeInTheDocument();
        expect(screen.getByText(/1 × Pijama talla 8/i)).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: /Registrar abono de María Pérez/i }));
        expect(onAbonarPedido).toHaveBeenCalledWith(pedidoEjemplo);

        await user.click(screen.getByRole('button', { name: /Ver detalle del pedido entregado de María Pérez/i }));
        expect(onVerPedido).toHaveBeenCalledWith(pedidoEjemplo);

        await user.click(screen.getByRole('button', { name: /Contactar por WhatsApp a María Pérez/i }));
        expect(onWhatsAppPedido).toHaveBeenCalledWith(pedidoEjemplo);
    });
});
