<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261223100000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return "Visiteurs : geste humain vu (visit.human) et tri de l'admin (visit.mark : moi, retiré), additif";
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE visit ADD human TINYINT(1) DEFAULT NULL, ADD mark VARCHAR(10) DEFAULT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE visit DROP human, DROP mark');
    }
}
