<?php
declare(strict_types=1);

namespace NanardiVote;

use RuntimeException;

/** Connexion OAuth2 Discord. Le jeton d'accès sert à lire l'identité, puis est oublié. */
class Discord
{
    public function __construct(private array $config, private string $redirectUri)
    {
    }

    public function authorizeUrl(string $state): string
    {
        $base = $this->config['authorize_url'] ?? 'https://discord.com/oauth2/authorize';
        return $base . '?' . http_build_query([
            'client_id' => $this->config['client_id'],
            'response_type' => 'code',
            'redirect_uri' => $this->redirectUri,
            'scope' => $this->guildId() === '' ? 'identify' : 'identify guilds',
            'state' => $state,
            'prompt' => 'none',
        ]);
    }

    /** @return array{id: string, name: string, allowed: bool} */
    public function identify(string $code): array
    {
        $token = $this->request('/oauth2/token', null, [
            'client_id' => $this->config['client_id'],
            'client_secret' => $this->config['client_secret'],
            'grant_type' => 'authorization_code',
            'code' => $code,
            'redirect_uri' => $this->redirectUri,
        ])['access_token'] ?? '';

        $user = $this->request('/users/@me', $token);
        if (!isset($user['id'], $user['username'])) {
            throw new RuntimeException('Discord: profil incomplet');
        }
        $allowed = $this->guildId() === ''
            || in_array($this->guildId(), array_column($this->request('/users/@me/guilds', $token), 'id'), true);

        return ['id' => (string)$user['id'], 'name' => $user['global_name'] ?? $user['username'], 'allowed' => $allowed];
    }

    private function guildId(): string
    {
        return (string)($this->config['guild_id'] ?? '');
    }

    private function request(string $path, ?string $token, ?array $post = null): array
    {
        $curl = curl_init(($this->config['api_base'] ?? 'https://discord.com/api/v10') . $path);
        curl_setopt_array($curl, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_HTTPHEADER => $token === null ? [] : ['Authorization: Bearer ' . $token],
        ]);
        if ($post !== null) {
            curl_setopt($curl, CURLOPT_POSTFIELDS, http_build_query($post));
        }
        $body = curl_exec($curl);
        $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        $data = is_string($body) ? json_decode($body, true) : null;
        if ($status !== 200 || !is_array($data)) {
            throw new RuntimeException("Discord: $path a répondu $status " . curl_error($curl));
        }
        return $data;
    }
}
