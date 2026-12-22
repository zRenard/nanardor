import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const configEnv = {
    APP_BASE_URL: 'https://example.com/nanardor/',
    DB_DSN: 'mysql:host=localhost;dbname=vote;charset=utf8mb4',
    DB_USERNAME: 'vote',
    DB_PASSWORD: "quote'\\\npassword",
    DISCORD_CLIENT_ID: '123',
    DISCORD_CLIENT_SECRET: 'secret',
    DISCORD_GUILD_ID: '',
    ADMIN_IDS: '456, 789',
};

test('la configuration générée préserve les valeurs et les identifiants', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nanardor-config-'));
    try {
        const path = join(dir, 'config.php');
        execFileSync('php', ['tools/build-production-config.php', path], { env: { ...process.env, ...configEnv } });
        const config = JSON.parse(execFileSync('php', ['-r', 'echo json_encode(require $argv[1]);', path], { encoding: 'utf8' }));
        assert.equal(config.base_url, 'https://example.com/nanardor');
        assert.equal(config.database.password, configEnv.DB_PASSWORD);
        assert.equal(config.discord.guild_id, '');
        assert.deepEqual(config.admins, ['456', '789']);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('les secrets manquants et les identifiants invalides empêchent la génération', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nanardor-config-'));
    try {
        for (const changes of [{ DB_PASSWORD: '' }, { ADMIN_IDS: '123,non-numerique' }, { APP_BASE_URL: 'http://example.com' }]) {
            const result = spawnSync('php', ['tools/build-production-config.php', join(dir, 'config.php')], {
                env: { ...process.env, ...configEnv, ...changes },
                encoding: 'utf8',
            });
            assert.equal(result.status, 1);
            assert.notEqual(result.stderr, '');
            assert.equal(result.stdout, '');
        }
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
