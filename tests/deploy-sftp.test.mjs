import test from 'node:test';
import assert from 'node:assert/strict';
import { connectionOptions } from '../tools/deploy-sftp.mjs';

const key = Buffer.from(Array.from({ length: 32 }, (_, i) => i));
const env = {
    SFTP_SERVER: 'sftp.example.com',
    SFTP_USERNAME: 'example',
    SFTP_PASSWORD: 'example',
    SFTP_HOST_FINGERPRINTS: `SHA256:${key.toString('base64').replace(/=$/, '')}`,
};

test('la connexion SFTP accepte uniquement une empreinte de serveur configurée', () => {
    const options = connectionOptions(env);
    assert.equal(options.hostHash, 'sha256');
    assert.equal(options.hostVerifier(key.toString('hex')), true);
    assert.equal(options.hostVerifier(Buffer.alloc(32).toString('hex')), false);
});

test('une empreinte invalide ou un secret manquant empêche le déploiement', () => {
    assert.throws(() => connectionOptions({ ...env, SFTP_HOST_FINGERPRINTS: 'SHA256:invalide' }), /Empreinte SFTP invalide/);
    assert.throws(() => connectionOptions({ ...env, SFTP_PASSWORD: '' }), /SFTP_PASSWORD/);
});
