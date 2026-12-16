<?php

namespace App\Service;

/** Jours et semaines de jeu : même heure de bascule pour tout le monde (minuit à Paris), semaine ISO du lundi au dimanche. */
final class GameClock
{
    public const TIMEZONE = 'Europe/Paris';

    /** Date du jour de jeu, à 00:00 sans fuseau significatif (stockée comme DATE). */
    public function today(): \DateTimeImmutable
    {
        return new \DateTimeImmutable((new \DateTimeImmutable('now', new \DateTimeZone(self::TIMEZONE)))->format('Y-m-d'));
    }

    /** Instant où le jour de jeu suivant commence. */
    public function nextDay(): \DateTimeImmutable
    {
        return new \DateTimeImmutable('tomorrow', new \DateTimeZone(self::TIMEZONE));
    }

    /** Instants de début et de fin d'un jour de jeu, dans le fuseau du serveur (celui des colonnes DATETIME). */
    public function startOf(\DateTimeImmutable $day): \DateTimeImmutable
    {
        return (new \DateTimeImmutable($day->format('Y-m-d'), new \DateTimeZone(self::TIMEZONE)))->setTimezone(new \DateTimeZone(date_default_timezone_get()));
    }

    /** Ex. 2026-W51 */
    public static function week(\DateTimeImmutable $day): string
    {
        return $day->format('o-\WW');
    }

    public static function monday(\DateTimeImmutable $day): \DateTimeImmutable
    {
        return $day->modify('monday this week');
    }
}
