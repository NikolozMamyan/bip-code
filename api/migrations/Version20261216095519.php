<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Une réponse de rafraîchissement perdue ne déconnecte plus un invité. Ajout seulement.
 */
final class Version20261216095519 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Ancien jeton accepté tant que le nouveau n\'a pas servi';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE auth_session ADD previous_refresh_hash VARCHAR(64) DEFAULT NULL');
        $this->addSql('CREATE UNIQUE INDEX UNIQ_9E60F527D6CD32B7 ON auth_session (previous_refresh_hash)');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DROP INDEX UNIQ_9E60F527D6CD32B7 ON auth_session');
        $this->addSql('ALTER TABLE auth_session DROP previous_refresh_hash');
    }
}
