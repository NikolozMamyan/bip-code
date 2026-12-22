<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261222141341 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Duels coup par coup de l\'arène (versus) et qui peut défier le joueur (user.challenge_from), additif';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE versus (id INT AUTO_INCREMENT NOT NULL, code VARCHAR(12) NOT NULL, map VARCHAR(20) NOT NULL, moves JSON NOT NULL, status VARCHAR(10) NOT NULL, winner SMALLINT DEFAULT NULL, ending VARCHAR(10) DEFAULT NULL, seen_a DATETIME DEFAULT NULL, seen_b DATETIME DEFAULT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, player_a_id INT DEFAULT NULL, player_b_id INT DEFAULT NULL, UNIQUE INDEX UNIQ_31AEA46977153098 (code), INDEX IDX_31AEA4697B00651C43625D9F (status, updated_at), INDEX IDX_31AEA46999C4036B (player_a_id), INDEX IDX_31AEA4698B71AC85 (player_b_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('ALTER TABLE versus ADD CONSTRAINT FK_31AEA46999C4036B FOREIGN KEY (player_a_id) REFERENCES `user` (id) ON DELETE SET NULL');
        $this->addSql('ALTER TABLE versus ADD CONSTRAINT FK_31AEA4698B71AC85 FOREIGN KEY (player_b_id) REFERENCES `user` (id) ON DELETE SET NULL');
        $this->addSql("ALTER TABLE `user` ADD challenge_from VARCHAR(10) DEFAULT 'everyone' NOT NULL");
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE versus DROP FOREIGN KEY FK_31AEA46999C4036B');
        $this->addSql('ALTER TABLE versus DROP FOREIGN KEY FK_31AEA4698B71AC85');
        $this->addSql('DROP TABLE versus');
        $this->addSql('ALTER TABLE `user` DROP challenge_from');
    }
}
