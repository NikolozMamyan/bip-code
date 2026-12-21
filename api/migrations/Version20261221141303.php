<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Auto-generated Migration: Please modify to your needs!
 */
final class Version20261221141303 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'E-mails du compte : liens à usage unique (mail_token), adresse confirmée (user.email_verified_at)';
    }

    public function up(Schema $schema): void
    {
        // this up() migration is auto-generated, please modify it to your needs
        $this->addSql('CREATE TABLE mail_token (id INT AUTO_INCREMENT NOT NULL, created_at DATETIME NOT NULL, used_at DATETIME DEFAULT NULL, kind VARCHAR(10) NOT NULL, token_hash VARCHAR(64) NOT NULL, expires_at DATETIME NOT NULL, user_id INT NOT NULL, UNIQUE INDEX UNIQ_6BF40354B3BC57DA (token_hash), INDEX IDX_6BF40354A76ED3953BC4BCD9 (user_id, kind), INDEX IDX_6BF40354A76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('ALTER TABLE mail_token ADD CONSTRAINT FK_6BF40354A76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE user ADD email_verified_at DATETIME DEFAULT NULL');
    }

    public function down(Schema $schema): void
    {
        // this down() migration is auto-generated, please modify it to your needs
        $this->addSql('ALTER TABLE mail_token DROP FOREIGN KEY FK_6BF40354A76ED395');
        $this->addSql('DROP TABLE mail_token');
        $this->addSql('ALTER TABLE `user` DROP email_verified_at');
    }
}
