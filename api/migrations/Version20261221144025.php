<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Auto-generated Migration: Please modify to your needs!
 */
final class Version20261221144025 extends AbstractMigration
{
    public function getDescription(): string
    {
        return "E-mails d'animation : accord (user.news_opt_in_at), langue (user.locale), envois (mail_log)";
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE mail_log (id INT AUTO_INCREMENT NOT NULL, kind VARCHAR(20) NOT NULL, ref VARCHAR(60) NOT NULL, sent_at DATETIME NOT NULL, user_id INT NOT NULL, INDEX IDX_932447AFA76ED39596E4F388 (user_id, sent_at), UNIQUE INDEX UNIQ_932447AFA76ED3953BC4BCD9146F3EA3 (user_id, kind, ref), INDEX IDX_932447AFA76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('ALTER TABLE mail_log ADD CONSTRAINT FK_932447AFA76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE user ADD news_opt_in_at DATETIME DEFAULT NULL, ADD locale VARCHAR(2) DEFAULT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE mail_log DROP FOREIGN KEY FK_932447AFA76ED395');
        $this->addSql('DROP TABLE mail_log');
        $this->addSql('ALTER TABLE `user` DROP news_opt_in_at, DROP locale');
    }
}
