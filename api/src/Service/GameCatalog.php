<?php

namespace App\Service;

/** Contenus configurables de content/catalog/*.json : mondes, progression, expéditions, familles du générateur… */
final class GameCatalog
{
    /** @var array<string, array> */
    private array $files = [];

    public function __construct(private readonly string $contentDir) {}

    public function get(string $file): array
    {
        return $this->files[$file] ??= json_decode((string) file_get_contents("{$this->contentDir}/catalog/$file.json"), true, flags: \JSON_THROW_ON_ERROR);
    }

    /** Textes d'un élément dans la langue demandée (anglais si elle manque). */
    public static function texts(array $item, string $locale): array
    {
        return $item['i18n'][$locale] ?? $item['i18n']['en'] ?? [];
    }

    public function family(string $id): ?array
    {
        foreach ($this->get('families')['families'] as $family) {
            if ($family['id'] === $id) {
                return $family;
            }
        }

        return null;
    }
}
