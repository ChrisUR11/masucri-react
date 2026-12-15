import test from 'node:test';
import assert from 'node:assert/strict';
import { mensajeParaUsuario } from '../src/utils/mensajesUsuario.js';

test('los errores de conexión y permisos se traducen a lenguaje claro', () => {
    assert.match(mensajeParaUsuario({ code: 'unavailable' }), /conexión/);
    assert.match(mensajeParaUsuario({ code: 'firestore/permission-denied' }), /permiso/);
    assert.match(mensajeParaUsuario({ code: 'unauthenticated' }), /sesión/);
});

test('un error técnico no se muestra: se usa el texto de respaldo', () => {
    const respaldo = 'No se pudo guardar. Inténtalo de nuevo.';
    assert.equal(mensajeParaUsuario(new Error('Missing or insufficient permissions.'), respaldo), respaldo);
    assert.equal(mensajeParaUsuario(new Error('FirebaseError: Firestore client terminated'), respaldo), respaldo);
    assert.equal(mensajeParaUsuario(new Error('Failed to fetch'), respaldo), respaldo);
    assert.equal(mensajeParaUsuario(null, respaldo), respaldo);
});

test('los mensajes de validación propios de la aplicación se conservan', () => {
    assert.equal(mensajeParaUsuario(new Error('Ingresa el nombre del cliente.')), 'Ingresa el nombre del cliente.');
});
