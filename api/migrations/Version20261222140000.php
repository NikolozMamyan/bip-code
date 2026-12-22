<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261222140000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'E-mails « Quoi de neuf » écrits par un admin (news_post, additif)';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE news_post (id INT AUTO_INCREMENT NOT NULL, texts JSON NOT NULL, hero VARCHAR(20) NOT NULL, screen VARCHAR(20) NOT NULL, created_at DATETIME NOT NULL, published_at DATETIME DEFAULT NULL, stopped_at DATETIME DEFAULT NULL, PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DROP TABLE news_post');
    }
}
