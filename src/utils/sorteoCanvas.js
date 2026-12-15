import { LOGO_TICKET, WHATSAPP_NEGOCIO, lineasTicket } from './ticketDatos.js';
import { prepararDatosCapturaGanador } from './sorteoCapturaDatos.ts';

const ANCHO = 720;
const MARGEN = 44;
const CONTENIDO = ANCHO - MARGEN * 2;
const AZUL = '#073449';
const TINTA = '#123f58';
const GRIS = '#52636d';
const NARANJA = '#e97722';
const CREMA = '#fff8ef';
const BORDE_CREMA = '#edd6b8';
const MAX_PIXELES = 8_000_000;
const MAX_LADO = 16_000;

let logoPendiente;

function cargarLogo() {
    if (!logoPendiente) {
        logoPendiente = new Promise((resolve) => {
            const imagen = new Image();
            imagen.onload = () => resolve(imagen.naturalWidth && imagen.naturalHeight ? imagen : null);
            imagen.onerror = () => {
                logoPendiente = null;
                resolve(null);
            };
            imagen.src = LOGO_TICKET;
        });
    }
    return logoPendiente;
}

function rectanguloRedondeado(ctx, x, y, ancho, alto, radio, relleno, borde = null, grosorBorde = 1.5) {
    const r = Math.min(radio, ancho / 2, alto / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + ancho, y, x + ancho, y + alto, r);
    ctx.arcTo(x + ancho, y + alto, x, y + alto, r);
    ctx.arcTo(x, y + alto, x, y, r);
    ctx.arcTo(x, y, x + ancho, y, r);
    ctx.closePath();
    if (relleno) {
        ctx.fillStyle = relleno;
        ctx.fill();
    }
    if (borde) {
        ctx.strokeStyle = borde;
        ctx.lineWidth = grosorBorde;
        ctx.stroke();
    }
}

function dibujarCapturaGanador(ctx, datos, logo, pintar) {
    const texto = (valor, x, y, ancho, tam = 24, color = AZUL, negrita = false, alineacion = 'left') => {
        ctx.font = `${negrita ? 'bold ' : ''}${tam}px Arial, sans-serif`;
        ctx.textAlign = alineacion;
        ctx.textBaseline = 'top';
        ctx.fillStyle = color;
        const lineas = lineasTicket(ctx, valor, ancho);
        const altoLinea = Math.ceil(tam * 1.38);
        if (pintar) {
            lineas.forEach((linea, idx) => ctx.fillText(linea, x, y + idx * altoLinea));
        }
        return lineas.length * altoLinea;
    };

    const separador = (y) => {
        if (!pintar) return;
        ctx.fillStyle = '#dce4e8';
        ctx.fillRect(MARGEN, y, CONTENIDO, 1);
    };

    if (pintar) {
        ctx.fillStyle = NARANJA;
        ctx.fillRect(0, 0, ANCHO, 12);
    }

    let y = 38;
    const logoAncho = 380;
    const logoAlto = logo ? (logoAncho * logo.naturalHeight) / logo.naturalWidth : 76;
    if (pintar) {
        if (logo) {
            ctx.drawImage(logo, (ANCHO - logoAncho) / 2, y, logoAncho, logoAlto);
        } else {
            texto('MASUCRI', ANCHO / 2, y + 8, CONTENIDO, 46, AZUL, true, 'center');
        }
    }
    y += logoAlto + 24;

    // Etiqueta superior del puesto / ganador oficial
    const altoPuestoTexto = texto(datos.encabezadoPuesto, ANCHO / 2, y + 11, CONTENIDO - 60, 19, '#ffffff', true, 'center');
    const altoPastilla = altoPuestoTexto + 22;
    if (pintar) {
        rectanguloRedondeado(ctx, MARGEN + 40, y, CONTENIDO - 80, altoPastilla, 999, TINTA);
        texto(datos.encabezadoPuesto, ANCHO / 2, y + 11, CONTENIDO - 96, 19, '#ffffff', true, 'center');
    }
    y += altoPastilla + 22;

    // Nombre del sorteo y vigencia
    y += texto(datos.nombreSorteo, ANCHO / 2, y, CONTENIDO, 30, AZUL, true, 'center') + 8;
    y += texto(datos.periodoTexto, ANCHO / 2, y, CONTENIDO, 19, GRIS, false, 'center') + 26;

    // Tarjeta destacada con el nombre del ganador
    const paddingCaja = 26;
    const anchoInterior = CONTENIDO - paddingCaja * 2;
    const altoEtiquetaGanador = texto('PERSONA GANADORA', ANCHO / 2, y + 22, anchoInterior, 17, NARANJA, true, 'center');
    const altoNombreCliente = texto(datos.cliente, ANCHO / 2, y + 22 + altoEtiquetaGanador + 10, anchoInterior, 38, AZUL, true, 'center');
    const altoBoleto = texto(datos.accionGanadora, ANCHO / 2, y + 22 + altoEtiquetaGanador + 10 + altoNombreCliente + 12, anchoInterior, 22, TINTA, true, 'center');
    const altoCajaGanador = 22 + altoEtiquetaGanador + 10 + altoNombreCliente + 12 + altoBoleto + 24;

    if (pintar) {
        rectanguloRedondeado(ctx, MARGEN, y, CONTENIDO, altoCajaGanador, 18, CREMA, BORDE_CREMA, 2);
        let cursor = y + 22;
        cursor += texto('PERSONA GANADORA', ANCHO / 2, cursor, anchoInterior, 17, NARANJA, true, 'center') + 10;
        cursor += texto(datos.cliente, ANCHO / 2, cursor, anchoInterior, 38, AZUL, true, 'center') + 12;
        texto(datos.accionGanadora, ANCHO / 2, cursor, anchoInterior, 22, TINTA, true, 'center');
    }
    y += altoCajaGanador + 22;

    // Panel principal con lo que ganó (PREMIO)
    const altoTituloPremio = texto('PREMIO GANADO', MARGEN + paddingCaja, y + 22, anchoInterior, 17, '#ffd29d', true, 'left');
    const altoTextoPremio = texto(datos.premio, MARGEN + paddingCaja, y + 22 + altoTituloPremio + 10, anchoInterior, 31, '#ffffff', true, 'left');
    const altoCajaPremio = 22 + altoTituloPremio + 10 + altoTextoPremio + 24;

    if (pintar) {
        rectanguloRedondeado(ctx, MARGEN, y, CONTENIDO, altoCajaPremio, 16, AZUL);
        ctx.fillStyle = NARANJA;
        ctx.fillRect(MARGEN, y + 16, 6, altoCajaPremio - 32);
        let cursorPremio = y + 22;
        cursorPremio += texto('PREMIO GANADO', MARGEN + paddingCaja, cursorPremio, anchoInterior, 17, '#ffd29d', true, 'left') + 10;
        texto(datos.premio, MARGEN + paddingCaja, cursorPremio, anchoInterior, 31, '#ffffff', true, 'left');
    }
    y += altoCajaPremio + 26;

    // Detalles de respaldo del sorteo
    separador(y);
    y += 20;
    const altoParticipacion = texto(datos.detalleAcciones, MARGEN, y, 390, 20, GRIS, false, 'left');
    const altoFechaSorteo = texto(`Sorteado: ${datos.fechaSorteoTexto}`, ANCHO - MARGEN, y, 230, 20, GRIS, false, 'right');
    y += Math.max(altoParticipacion, altoFechaSorteo) + 20;
    separador(y);
    y += 24;

    y += texto('¡Felicidades y gracias por tu preferencia!', ANCHO / 2, y, CONTENIDO, 23, AZUL, true, 'center') + 10;
    y += texto(`MASUCRI · WhatsApp: ${WHATSAPP_NEGOCIO}`, ANCHO / 2, y, CONTENIDO, 19, GRIS, false, 'center');

    return Math.ceil(y + 36);
}

/** Genera el archivo PNG en memoria con los datos del ganador y el premio confirmado. */
export async function generarCapturaGanadorBlob(sorteo, ganador, premioConfirmado) {
    const datos = prepararDatosCapturaGanador(sorteo, ganador, premioConfirmado);
    const logo = await cargarLogo();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
        throw new Error('Este navegador no pudo preparar la imagen del ganador.');
    }

    const alto = dibujarCapturaGanador(ctx, datos, logo, false);
    const escala = Math.min(2, MAX_LADO / alto, Math.sqrt(MAX_PIXELES / (ANCHO * alto)));
    canvas.width = Math.ceil(ANCHO * escala);
    canvas.height = Math.ceil(alto * escala);
    ctx.scale(escala, escala);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, ANCHO, alto);
    dibujarCapturaGanador(ctx, datos, logo, true);

    const blob = await new Promise((resolve, reject) => {
        canvas.toBlob(
            (resultado) => (resultado ? resolve(resultado) : reject(new Error('No se pudo crear la imagen del ganador.'))),
            'image/png'
        );
    });

    return { blob, datos };
}
