<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261223200000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Alertes joueurs par e-mail à l\'admin (player_alert_setting, player_nudge), additif';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE player_alert_setting (id INT NOT NULL, email VARCHAR(180) DEFAULT NULL, on_register TINYINT(1) NOT NULL, on_play TINYINT(1) NOT NULL, locale VARCHAR(2) NOT NULL, sent_day DATE DEFAULT NULL, sent_count INT NOT NULL, PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE player_nudge (id INT AUTO_INCREMENT NOT NULL, alerted_on DATE DEFAULT NULL, asked_at DATETIME DEFAULT NULL, seen_at DATETIME DEFAULT NULL, user_id INT NOT NULL, UNIQUE INDEX UNIQ_5B091E92A76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('ALTER TABLE player_nudge ADD CONSTRAINT FK_5B091E92A76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
    }

    public function down(Schema $schema): void
    {
        // Supprime le réglage et les messages en attente : ne jamais lancer en production
        $this->addSql('DROP TABLE player_nudge');
        $this->addSql('DROP TABLE player_alert_setting');
    }
}
