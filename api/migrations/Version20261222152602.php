<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261222152602 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Demandes d\'aide entre joueurs (help_request) et compte robot de l\'arène (user.bot), additif';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE help_request (id INT AUTO_INCREMENT NOT NULL, block JSON NOT NULL, created_at DATETIME NOT NULL, asker_seen_at DATETIME DEFAULT NULL, helper_seen_at DATETIME DEFAULT NULL, asker_id INT NOT NULL, helper_id INT NOT NULL, level_id INT NOT NULL, UNIQUE INDEX UNIQ_658D7043CF34C66BD7693E955FB14BA7 (asker_id, helper_id, level_id), INDEX IDX_658D7043CF34C66B (asker_id), INDEX IDX_658D7043D7693E95 (helper_id), INDEX IDX_658D70435FB14BA7 (level_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('ALTER TABLE help_request ADD CONSTRAINT FK_658D7043CF34C66B FOREIGN KEY (asker_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE help_request ADD CONSTRAINT FK_658D7043D7693E95 FOREIGN KEY (helper_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE help_request ADD CONSTRAINT FK_658D70435FB14BA7 FOREIGN KEY (level_id) REFERENCES level (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE `user` ADD bot TINYINT(1) DEFAULT 0 NOT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE help_request DROP FOREIGN KEY FK_658D7043CF34C66B');
        $this->addSql('ALTER TABLE help_request DROP FOREIGN KEY FK_658D7043D7693E95');
        $this->addSql('ALTER TABLE help_request DROP FOREIGN KEY FK_658D70435FB14BA7');
        $this->addSql('DROP TABLE help_request');
        $this->addSql('ALTER TABLE `user` DROP bot');
    }
}
