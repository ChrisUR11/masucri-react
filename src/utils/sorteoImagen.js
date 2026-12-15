import Swal from 'sweetalert2';
import { obtenerPremioPorPosicion } from './sorteos.ts';
import { generarCapturaGanadorBlob } from './sorteoCanvas.js';

const opcionesDialogo = {
    width: 'min(34rem, calc(100vw - 2rem))',
    buttonsStyling: false,
    customClass: {
        popup: 'ticket-dialogo',
        htmlContainer: 'mx-3 mt-3 mb-0 p-0',
        actions: 'gap-2 flex-wrap px-3',
        confirmButton: 'btn btn-primary',
        denyButton: 'btn btn-outline-primary',
        cancelButton: 'btn btn-outline-secondary'
    }
};

async function preguntarPremioGanado(sorteo, ganador) {
    const posicion = Math.max(1, Math.trunc(Number(ganador?.posicion) || 1));
    const premioInicial = String(ganador?.premio || obtenerPremioPorPosicion(sorteo, posicion) || '').trim();

    const panel = document.createElement('div');
    panel.className = 'text-start';

    const descripcion = document.createElement('p');
    descripcion.className = 'small text-muted mb-2';
    descripcion.textContent = `Ganador(a): ${ganador?.cliente || 'Cliente'} (${posicion}.° lugar). Confirma o escribe qué premio ganó para incluirlo en la imagen oficial.`;

    const etiqueta = document.createElement('label');
    etiqueta.htmlFor = 'captura-sorteo-premio';
    etiqueta.className = 'form-label fw-bold small';
    etiqueta.textContent = '¿Qué fue lo que ganó?';

    const entrada = document.createElement('input');
    entrada.id = 'captura-sorteo-premio';
    entrada.type = 'text';
    entrada.maxLength = 160;
    entrada.className = 'form-control';
    entrada.autocomplete = 'off';
    entrada.placeholder = 'Ej. Pijama personalizada + taza sublimada';
    entrada.value = premioInicial;

    panel.append(descripcion, etiqueta, entrada);

    const resultado = await Swal.fire({
        ...opcionesDialogo,
        titleText: 'Premio del ganador',
        html: panel,
        showCancelButton: true,
        confirmButtonText: 'Generar imagen',
        cancelButtonText: 'Cancelar',
        focusConfirm: false,
        didOpen: () => {
            entrada.focus();
            entrada.select();
        },
        preConfirm: () => {
            const texto = entrada.value.trim().replace(/\s+/g, ' ');
            if (!texto) {
                Swal.showValidationMessage('Indica qué fue lo que ganó antes de generar la imagen.');
                entrada.focus();
                return false;
            }
            return texto;
        }
    });

    return resultado.isConfirmed ? resultado.value : null;
}

function descargarArchivo(archivo) {
    const url = URL.createObjectURL(archivo);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = archivo.name;
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/**
 * Solicita/confirma qué ganó el cliente, genera la imagen PNG con marca MASUCRI
 * y abre una vista previa lista para compartir o descargar.
 */
export async function compartirCapturaGanador(sorteo, ganador, { onPremioConfirmado } = {}) {
    if (!sorteo || !ganador) return 'cancelado';

    const premioConfirmado = await preguntarPremioGanado(sorteo, ganador);
    if (premioConfirmado === null) return 'cancelado';

    await onPremioConfirmado?.(premioConfirmado);

    Swal.fire({
        titleText: 'Preparando imagen…',
        allowOutsideClick: false,
        allowEscapeKey: false,
        didOpen: () => Swal.showLoading()
    });

    let blob;
    let datos;
    try {
        ({ blob, datos } = await generarCapturaGanadorBlob(sorteo, ganador, premioConfirmado));
    } catch (error) {
        Swal.close();
        throw error;
    }

    const archivo = new File([blob], datos.nombreArchivo, { type: 'image/png' });
    let permiteCompartir = false;
    try {
        permiteCompartir = Boolean(navigator.share && navigator.canShare?.({ files: [archivo] }));
    } catch {
        /* Algunos navegadores rechazan la consulta de archivos en canShare. */
    }

    const url = URL.createObjectURL(blob);
    const vista = document.createElement('div');
    Object.assign(vista.style, {
        maxHeight: '60dvh',
        overflowY: 'auto',
        border: '1px solid #dce4e8',
        borderRadius: '10px'
    });
    const imagen = document.createElement('img');
    imagen.src = url;
    imagen.alt = `Imagen de ganador MASUCRI para ${datos.cliente}`;
    Object.assign(imagen.style, { display: 'block', width: '100%', height: 'auto' });
    vista.append(imagen);

    try {
        const resultado = await Swal.fire({
            ...opcionesDialogo,
            titleText: 'Imagen del ganador lista',
            html: vista,
            showCancelButton: true,
            showDenyButton: permiteCompartir,
            confirmButtonText: permiteCompartir ? 'Compartir' : 'Descargar imagen',
            denyButtonText: 'Descargar imagen',
            cancelButtonText: 'Cerrar',
            showLoaderOnConfirm: true,
            allowOutsideClick: () => !Swal.isLoading(),
            allowEscapeKey: () => !Swal.isLoading(),
            preConfirm: async () => {
                if (!permiteCompartir) {
                    descargarArchivo(archivo);
                    return 'descargado';
                }
                try {
                    await navigator.share({
                        files: [archivo],
                        title: `${datos.encabezadoPuesto} · ${datos.nombreSorteo}`
                    });
                    return 'compartido';
                } catch (error) {
                    if (error.name !== 'AbortError') {
                        Swal.showValidationMessage('No se pudo compartir directamente. Puedes descargar la imagen.');
                    }
                    return false;
                }
            }
        });

        if (resultado.isDenied) {
            descargarArchivo(archivo);
            return 'descargado';
        }
        return resultado.isConfirmed ? resultado.value : 'cancelado';
    } finally {
        URL.revokeObjectURL(url);
    }
}
