import { pathToFileURL } from 'node:url';
import SftpClient from 'ssh2-sftp-client';

function requiredEnv(env, name) {
    if (!env[name]) throw new Error(`Secret GitHub manquant : ${name}`);
    return env[name];
}

export function connectionOptions(env) {
    const fingerprints = requiredEnv(env, 'SFTP_HOST_FINGERPRINTS').split(',').map((fingerprint) => {
        const match = /^SHA256:([A-Za-z0-9+/]{43})=?$/.exec(fingerprint.trim());
        if (!match) throw new Error('Empreinte SFTP invalide : format attendu SHA256:...');
        const bytes = Buffer.from(match[1], 'base64');
        if (bytes.length !== 32 || bytes.toString('base64').replace(/=$/, '') !== match[1]) {
            throw new Error('Empreinte SFTP invalide : format attendu SHA256:...');
        }
        return bytes.toString('hex');
    });
    return {
        host: requiredEnv(env, 'SFTP_SERVER'),
        port: 22,
        username: requiredEnv(env, 'SFTP_USERNAME'),
        password: requiredEnv(env, 'SFTP_PASSWORD'),
        hostHash: 'sha256',
        hostVerifier: (key) => fingerprints.includes(key),
    };
}

export async function deploy(client, options, localDir) {
    await client.connect(options);
    try {
        await client.uploadDir(localDir, './www/nanardor/');
    } finally {
        await client.end();
    }
}

async function main() {
    if (process.argv.length !== 3) throw new Error('Indiquer le dossier local à déployer.');
    await deploy(new SftpClient(), connectionOptions(process.env), process.argv[2]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main().catch((error) => {
        console.error(error.message);
        process.exitCode = 1;
    });
}
