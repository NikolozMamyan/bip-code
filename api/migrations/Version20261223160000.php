<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261223160000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Espace parents (family, family_member) et achats Stripe (colonnes d\'entitlement), additif';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE family (id INT AUTO_INCREMENT NOT NULL, code VARCHAR(10) NOT NULL, created_at DATETIME NOT NULL, owner_id INT NOT NULL, UNIQUE INDEX UNIQ_A5E6215B77153098 (code), UNIQUE INDEX UNIQ_A5E6215B7E3C61F9 (owner_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE family_member (id INT AUTO_INCREMENT NOT NULL, alias VARCHAR(30) NOT NULL, created_at DATETIME NOT NULL, family_id INT NOT NULL, user_id INT NOT NULL, UNIQUE INDEX UNIQ_B9D4AD6DC35E566AA76ED395 (family_id, user_id), INDEX IDX_B9D4AD6DC35E566A (family_id), INDEX IDX_B9D4AD6DA76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('ALTER TABLE family ADD CONSTRAINT FK_A5E6215B7E3C61F9 FOREIGN KEY (owner_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE family_member ADD CONSTRAINT FK_B9D4AD6DC35E566A FOREIGN KEY (family_id) REFERENCES family (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE family_member ADD CONSTRAINT FK_B9D4AD6DA76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE entitlement ADD offer VARCHAR(20) DEFAULT NULL, ADD reference VARCHAR(100) DEFAULT NULL, ADD customer VARCHAR(100) DEFAULT NULL, ADD cancelled TINYINT(1) DEFAULT 0 NOT NULL');
        $this->addSql('CREATE UNIQUE INDEX UNIQ_FA448021AEA34913 ON entitlement (reference)');
    }

    public function down(Schema $schema): void
    {
        // Supprime les familles et le lien avec les achats : ne jamais lancer en production
        $this->addSql('DROP TABLE family_member');
        $this->addSql('DROP TABLE family');
        $this->addSql('DROP INDEX UNIQ_FA448021AEA34913 ON entitlement');
        $this->addSql('ALTER TABLE entitlement DROP offer, DROP reference, DROP customer, DROP cancelled');
    }
}
