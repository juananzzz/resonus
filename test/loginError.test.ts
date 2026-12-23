import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { loginProblem } from '@/lib/loginError';

const es: Record<string, string> = {
  'Could not connect to the server': 'No se pudo conectar con el servidor',
  'Wrong username or password': 'Usuario o contraseña incorrectos',
};
const tr = (s: string) => es[s] ?? s;

function subsonicError(message: string, network: boolean, code?: number) {
  return Object.assign(new Error(message), { name: 'SubsonicRequestError', network, code });
}

describe('loginProblem', () => {
  it('reads a request that never got an answer as unreachable', () => {
    assert.equal(loginProblem(subsonicError('No se pudo conectar con el servidor', true), tr), 'unreachable');
    // Jellyfin throws a plain Error with the translated text.
    assert.equal(loginProblem(new Error('No se pudo conectar con el servidor'), tr), 'unreachable');
  });

  it('reads Subsonic codes 40 and 41', () => {
    assert.equal(loginProblem(subsonicError('Wrong username or password', false, 40), tr), 'credentials');
    assert.equal(loginProblem(subsonicError('Token auth not supported', false, 41), tr), 'tokenUnsupported');
    assert.equal(loginProblem(new Error('Usuario o contraseña incorrectos'), tr), 'credentials');
  });

  it('reads a web page or a missing path as not a music server', () => {
    const parse = new SyntaxError('JSON Parse error: Unexpected character: <');
    assert.equal(loginProblem(parse, tr), 'notMusicServer');
    assert.equal(loginProblem(subsonicError('Network error (404)', false), tr), 'notMusicServer');
  });

  it('leaves anything else as it came', () => {
    assert.equal(loginProblem(subsonicError('Network error (502)', false), tr), null);
    assert.equal(loginProblem(subsonicError('Something odd', false, 50), tr), null);
    assert.equal(loginProblem('nope', tr), null);
  });
});
