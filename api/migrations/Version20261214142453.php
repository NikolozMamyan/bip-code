<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Auto-generated Migration: Please modify to your needs!
 */
final class Version20261214142453 extends AbstractMigration
{
    public function getDescription(): string
    {
        return '';
    }

    public function up(Schema $schema): void
    {
        // this up() migration is auto-generated, please modify it to your needs
        $this->addSql('CREATE TABLE visit (id INT AUTO_INCREMENT NOT NULL, visitor_id VARCHAR(36) NOT NULL, source VARCHAR(40) NOT NULL, medium VARCHAR(40) DEFAULT NULL, campaign VARCHAR(80) DEFAULT NULL, referrer VARCHAR(120) DEFAULT NULL, device VARCHAR(10) NOT NULL, lang VARCHAR(5) DEFAULT NULL, sessions INT NOT NULL, first_seen_at DATETIME NOT NULL, last_seen_at DATETIME NOT NULL, user_id INT DEFAULT NULL, UNIQUE INDEX UNIQ_437EE93970BEE6D (visitor_id), INDEX IDX_437EE939CD1C199E (first_seen_at), INDEX IDX_437EE939A76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('ALTER TABLE visit ADD CONSTRAINT FK_437EE939A76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE SET NULL');
    }

    public function down(Schema $schema): void
    {
        // this down() migration is auto-generated, please modify it to your needs
        $this->addSql('ALTER TABLE visit DROP FOREIGN KEY FK_437EE939A76ED395');
        $this->addSql('DROP TABLE visit');
    }
}
