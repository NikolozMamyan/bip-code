<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261223120000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Boutique du vaisseau : achats en cristaux (shop_purchase), additif';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE shop_purchase (id INT AUTO_INCREMENT NOT NULL, item VARCHAR(40) NOT NULL, price INT NOT NULL, created_at DATETIME NOT NULL, user_id INT NOT NULL, INDEX IDX_BAAF2BADA76ED395 (user_id), UNIQUE INDEX UNIQ_BAAF2BADA76ED3951F1B251E (user_id, item), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('ALTER TABLE shop_purchase ADD CONSTRAINT FK_SHOP_USER FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
    }

    public function down(Schema $schema): void
    {
        // Supprime les achats des joueurs : ne jamais lancer en production
        $this->addSql('DROP TABLE shop_purchase');
    }
}
