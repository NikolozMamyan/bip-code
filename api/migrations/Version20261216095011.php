<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/** V2 : Arène (duels, amis) et Créateur. Seulement des ajouts ; l'ancienne version du code continue de fonctionner avec ce schéma. */
final class Version20261216095011 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'V2 : duels, amis, créations et signalements';
    }

    /** MySQL valide chaque CREATE TABLE tout de suite. */
    public function isTransactional(): bool
    {
        return false;
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE duel (id INT AUTO_INCREMENT NOT NULL, code VARCHAR(12) NOT NULL, puzzles JSON NOT NULL, scoring_version SMALLINT NOT NULL, created_at DATETIME NOT NULL, owner_id INT DEFAULT NULL, UNIQUE INDEX UNIQ_9BB4A76277153098 (code), INDEX IDX_9BB4A7627E3C61F9 (owner_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE duel_player (id INT AUTO_INCREMENT NOT NULL, joined_at DATETIME NOT NULL, duel_id INT NOT NULL, user_id INT NOT NULL, UNIQUE INDEX UNIQ_F61C290D58875EA76ED395 (duel_id, user_id), INDEX IDX_F61C290D58875E (duel_id), INDEX IDX_F61C290DA76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE friendship (id INT AUTO_INCREMENT NOT NULL, accepted TINYINT NOT NULL, created_at DATETIME NOT NULL, requester_id INT NOT NULL, addressee_id INT NOT NULL, UNIQUE INDEX UNIQ_7234A45FED442CF42261B4C3 (requester_id, addressee_id), INDEX IDX_7234A45FED442CF4 (requester_id), INDEX IDX_7234A45F2261B4C3 (addressee_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE puzzle_report (id INT AUTO_INCREMENT NOT NULL, reason VARCHAR(12) NOT NULL, created_at DATETIME NOT NULL, puzzle_id INT NOT NULL, user_id INT NOT NULL, UNIQUE INDEX UNIQ_76A340D2D9816812A76ED395 (puzzle_id, user_id), INDEX IDX_76A340D2D9816812 (puzzle_id), INDEX IDX_76A340D2A76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('ALTER TABLE duel ADD CONSTRAINT FK_9BB4A7627E3C61F9 FOREIGN KEY (owner_id) REFERENCES `user` (id) ON DELETE SET NULL');
        $this->addSql('ALTER TABLE duel_player ADD CONSTRAINT FK_F61C290D58875E FOREIGN KEY (duel_id) REFERENCES duel (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE duel_player ADD CONSTRAINT FK_F61C290DA76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE friendship ADD CONSTRAINT FK_7234A45FED442CF4 FOREIGN KEY (requester_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE friendship ADD CONSTRAINT FK_7234A45F2261B4C3 FOREIGN KEY (addressee_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE puzzle_report ADD CONSTRAINT FK_76A340D2D9816812 FOREIGN KEY (puzzle_id) REFERENCES puzzle (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE puzzle_report ADD CONSTRAINT FK_76A340D2A76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE puzzle ADD status VARCHAR(10) DEFAULT \'private\' NOT NULL');
        $this->addSql('ALTER TABLE puzzle_result ADD solutions_seen TINYINT DEFAULT 0 NOT NULL');
    }

    public function down(Schema $schema): void
    {
        // Efface des données de joueurs : jamais en production
        $this->addSql('ALTER TABLE duel DROP FOREIGN KEY FK_9BB4A7627E3C61F9');
        $this->addSql('ALTER TABLE duel_player DROP FOREIGN KEY FK_F61C290D58875E');
        $this->addSql('ALTER TABLE duel_player DROP FOREIGN KEY FK_F61C290DA76ED395');
        $this->addSql('ALTER TABLE friendship DROP FOREIGN KEY FK_7234A45FED442CF4');
        $this->addSql('ALTER TABLE friendship DROP FOREIGN KEY FK_7234A45F2261B4C3');
        $this->addSql('ALTER TABLE puzzle_report DROP FOREIGN KEY FK_76A340D2D9816812');
        $this->addSql('ALTER TABLE puzzle_report DROP FOREIGN KEY FK_76A340D2A76ED395');
        $this->addSql('DROP TABLE duel');
        $this->addSql('DROP TABLE duel_player');
        $this->addSql('DROP TABLE friendship');
        $this->addSql('DROP TABLE puzzle_report');
        $this->addSql('ALTER TABLE puzzle DROP status');
        $this->addSql('ALTER TABLE puzzle_result DROP solutions_seen');
    }
}
