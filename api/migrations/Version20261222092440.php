<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Auto-generated Migration: Please modify to your needs!
 */
final class Version20261222092440 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Admin : couper la main guide d\'une mission (level.guide_off, additif)';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE level ADD guide_off TINYINT DEFAULT 0 NOT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE level DROP guide_off');
    }
}
