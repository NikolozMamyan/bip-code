<?php

namespace App\Tests;

use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\Console\Input\ArrayInput;
use Symfony\Component\Console\Output\BufferedOutput;

/** Tests de l'API sur une base à part (bipcode_test), recréée au premier test puis vidée de ses joueurs avant chaque test. */
abstract class ApiTestCase extends WebTestCase
{
    private static bool $ready = false;
    protected KernelBrowser $client;
    protected Connection $db;

    protected function setUp(): void
    {
        $this->client = static::createClient();
        $this->client->disableReboot();
        $this->db = static::getContainer()->get(Connection::class);
        if (!str_contains((string) $this->db->getParams()['dbname'], '_test')) {
            self::fail('Refus de lancer les tests sur une base réelle.');
        }
        if (!self::$ready) {
            foreach ([
                ['command' => 'doctrine:database:drop', '--force' => true, '--if-exists' => true],
                ['command' => 'doctrine:database:create'],
                ['command' => 'doctrine:migrations:migrate', '--no-interaction' => true],
                ['command' => 'app:content:load'],
            ] as $command) {
                $this->command($command);
                // Les CREATE TABLE des migrations ferment la transaction dans le dos de Doctrine
                $this->db->close();
            }
            self::$ready = true;
        }
        $this->db->executeStatement('DELETE FROM daily_challenge');
        $this->db->executeStatement('DELETE FROM `user`');
        $this->db->executeStatement('DELETE FROM puzzle');
        $this->db->executeStatement('DELETE FROM game_event');
        $this->db->executeStatement('DELETE FROM visit');
        $this->db->executeStatement('DELETE FROM feature_flag');
        $this->db->executeStatement('DELETE FROM monthly_event');
        $this->db->executeStatement('DELETE FROM news_post');
        $this->db->executeStatement('DELETE FROM player_alert_setting');
        $this->db->executeStatement('DELETE FROM school');
        $this->db->executeStatement('DELETE FROM contest');
        static::getContainer()->get('cache.rate_limiter')->clear();
    }

    protected function command(array $command): string
    {
        $app = new Application(static::$kernel);
        $app->setAutoExit(false);
        $out = new BufferedOutput();
        $code = $app->run(new ArrayInput($command), $out);
        $text = $out->fetch();
        self::assertSame(0, $code, $text);

        return $text;
    }

    /** @return array{0: int, 1: ?array} statut et corps */
    protected function api(string $method, string $path, ?array $body = null, ?string $token = null): array
    {
        // Comme en production : chaque requête repart de services neufs
        static::getContainer()->get('services_resetter')->reset();
        $headers = ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json', 'HTTP_ACCEPT_LANGUAGE' => 'fr'];
        if ($token !== null) {
            $headers['HTTP_AUTHORIZATION'] = "Bearer $token";
        }
        $this->client->request($method, "/api$path", server: $headers, content: $body === null ? null : json_encode($body));
        $response = $this->client->getResponse();

        return [$response->getStatusCode(), json_decode((string) $response->getContent(), true)];
    }

    /** Crée un invité et retourne son jeton. */
    protected function guest(): string
    {
        [$status, $data] = $this->api('POST', '/auth/guest', []);
        self::assertSame(201, $status);

        return $data['tokens']['accessToken'];
    }

    /** Réussit un niveau du parcours (le programme est donné en court : "move:4 left"). */
    protected function win(string $token, string $slug, string $program): array
    {
        [$status, $data] = $this->api('POST', "/levels/$slug/completions", ['program' => self::blocks($program)], $token);
        self::assertSame(200, $status, json_encode($data));

        return $data;
    }

    protected static function blocks(string $program): array
    {
        return array_map(static function (string $b): array {
            [$k, $n] = explode(':', $b) + [1 => null];

            return ['k' => $k] + ($n === null ? [] : [$k === 'setvar' ? 'v' : 'n' => (int) $n]);
        }, explode(' ', $program));
    }

    protected function reference(string $code): array
    {
        return json_decode($this->db->fetchOne('SELECT reference FROM puzzle WHERE code = ?', [$code]), true);
    }
}
