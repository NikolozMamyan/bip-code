<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * V2 : XP, badges acquis, régularité, événements, puzzles (Infinite, défi du jour), interrupteurs.
 * Seulement des tables nouvelles : l'ancienne version du code continue de fonctionner avec ce schéma.
 */
final class Version20261216092659 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'V2 : tables additives et reprise des acquis (XP, jours pratiqués)';
    }

    /** MySQL valide chaque CREATE TABLE tout de suite : une transaction autour n'aurait aucun effet. */
    public function isTransactional(): bool
    {
        return false;
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE admin_action (id INT AUTO_INCREMENT NOT NULL, action VARCHAR(40) NOT NULL, target VARCHAR(80) NOT NULL, detail VARCHAR(120) DEFAULT NULL, created_at DATETIME NOT NULL, admin_id INT DEFAULT NULL, INDEX IDX_1A04BD6B8B8E8428 (created_at), INDEX IDX_1A04BD6B642B8210 (admin_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE daily_challenge (id INT AUTO_INCREMENT NOT NULL, day DATE NOT NULL, tier VARCHAR(12) NOT NULL, puzzle_id INT NOT NULL, UNIQUE INDEX UNIQ_560D904BD9816812 (puzzle_id), UNIQUE INDEX UNIQ_560D904BE5A02990249E978A (day, tier), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE feature_flag (name VARCHAR(40) NOT NULL, enabled TINYINT NOT NULL, PRIMARY KEY (name)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE game_event (id INT AUTO_INCREMENT NOT NULL, event_id VARCHAR(36) DEFAULT NULL, name VARCHAR(40) NOT NULL, session_id VARCHAR(36) DEFAULT NULL, mode VARCHAR(20) DEFAULT NULL, ref VARCHAR(60) DEFAULT NULL, detail VARCHAR(40) DEFAULT NULL, value INT DEFAULT NULL, created_at DATETIME NOT NULL, user_id INT DEFAULT NULL, UNIQUE INDEX UNIQ_99D732871F7E88B (event_id), INDEX IDX_99D73285E237E068B8E8428 (name, created_at), INDEX IDX_99D7328A76ED3958B8E8428 (user_id, created_at), INDEX IDX_99D7328613FECDF (session_id), INDEX IDX_99D73288B8E8428 (created_at), INDEX IDX_99D7328A76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE player_activity (id INT AUTO_INCREMENT NOT NULL, day DATE NOT NULL, kind VARCHAR(20) NOT NULL, ref VARCHAR(60) NOT NULL, tags VARCHAR(160) NOT NULL, created_at DATETIME NOT NULL, user_id INT NOT NULL, UNIQUE INDEX UNIQ_AAA348BAA76ED395E5A02990146F3EA3 (user_id, day, ref), INDEX IDX_AAA348BAA76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE puzzle (id INT AUTO_INCREMENT NOT NULL, code VARCHAR(12) NOT NULL, source VARCHAR(12) NOT NULL, mode VARCHAR(12) DEFAULT NULL, family VARCHAR(20) DEFAULT NULL, difficulty SMALLINT NOT NULL, seed BIGINT DEFAULT NULL, generator_version SMALLINT DEFAULT NULL, engine_version SMALLINT NOT NULL, optimal_blocks INT NOT NULL, max_blocks INT DEFAULT NULL, definition JSON NOT NULL, reference JSON NOT NULL, content JSON DEFAULT NULL, created_at DATETIME NOT NULL, owner_id INT DEFAULT NULL, UNIQUE INDEX UNIQ_22A6DFDF77153098 (code), INDEX IDX_22A6DFDF5F8A7F738B8E8428 (source, created_at), INDEX IDX_22A6DFDF7E3C61F9 (owner_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE puzzle_result (id INT AUTO_INCREMENT NOT NULL, stars SMALLINT NOT NULL, blocks INT NOT NULL, cost INT NOT NULL, program JSON NOT NULL, ranked_blocks INT DEFAULT NULL, ranked_cost INT DEFAULT NULL, completions INT NOT NULL, first_completed_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, user_id INT NOT NULL, puzzle_id INT NOT NULL, INDEX IDX_A1E6F645D9816812A5692ABC2306EEBF (puzzle_id, ranked_blocks, ranked_cost), UNIQUE INDEX UNIQ_A1E6F645A76ED395D9816812 (user_id, puzzle_id), INDEX IDX_A1E6F645A76ED395 (user_id), INDEX IDX_A1E6F645D9816812 (puzzle_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE survival_run (id INT AUTO_INCREMENT NOT NULL, score INT NOT NULL, active TINYINT NOT NULL, started_at DATETIME NOT NULL, ended_at DATETIME DEFAULT NULL, user_id INT NOT NULL, current_id INT NOT NULL, INDEX IDX_355EFE34A76ED3954B1EFC02 (user_id, active), INDEX IDX_355EFE34A76ED395 (user_id), INDEX IDX_355EFE34F58A7A5C (current_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE user_badge (id INT AUTO_INCREMENT NOT NULL, badge VARCHAR(40) NOT NULL, earned_at DATETIME NOT NULL, user_id INT NOT NULL, UNIQUE INDEX UNIQ_1C32B345A76ED395FEF0481D (user_id, badge), INDEX IDX_1C32B345A76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE xp_event (id INT AUTO_INCREMENT NOT NULL, kind VARCHAR(20) NOT NULL, dedupe_key VARCHAR(100) NOT NULL, amount INT NOT NULL, created_at DATETIME NOT NULL, user_id INT NOT NULL, INDEX IDX_F6ABC2FF8B8E8428 (created_at), UNIQUE INDEX UNIQ_F6ABC2FFA76ED3957BCCC1E9 (user_id, dedupe_key), INDEX IDX_F6ABC2FFA76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('ALTER TABLE admin_action ADD CONSTRAINT FK_1A04BD6B642B8210 FOREIGN KEY (admin_id) REFERENCES `user` (id) ON DELETE SET NULL');
        $this->addSql('ALTER TABLE daily_challenge ADD CONSTRAINT FK_560D904BD9816812 FOREIGN KEY (puzzle_id) REFERENCES puzzle (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE game_event ADD CONSTRAINT FK_99D7328A76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE SET NULL');
        $this->addSql('ALTER TABLE player_activity ADD CONSTRAINT FK_AAA348BAA76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE puzzle ADD CONSTRAINT FK_22A6DFDF7E3C61F9 FOREIGN KEY (owner_id) REFERENCES `user` (id) ON DELETE SET NULL');
        $this->addSql('ALTER TABLE puzzle_result ADD CONSTRAINT FK_A1E6F645A76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE puzzle_result ADD CONSTRAINT FK_A1E6F645D9816812 FOREIGN KEY (puzzle_id) REFERENCES puzzle (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE survival_run ADD CONSTRAINT FK_355EFE34A76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE survival_run ADD CONSTRAINT FK_355EFE34F58A7A5C FOREIGN KEY (current_id) REFERENCES puzzle (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE user_badge ADD CONSTRAINT FK_1C32B345A76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE xp_event ADD CONSTRAINT FK_F6ABC2FFA76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');

        // Reprise des acquis : mêmes montants et mêmes clés que ProgressService (40 par niveau réussi, 20 par étoile)
        $this->addSql("INSERT INTO xp_event (user_id, kind, dedupe_key, amount, created_at) SELECT p.user_id, 'adventure', CONCAT('level:', l.slug), 40, p.first_completed_at FROM level_progress p JOIN level l ON l.id = p.level_id");
        $this->addSql("INSERT INTO xp_event (user_id, kind, dedupe_key, amount, created_at) SELECT p.user_id, 'adventure', CONCAT('star:', l.slug, ':', n.s), 20, p.updated_at FROM level_progress p JOIN level l ON l.id = p.level_id JOIN (SELECT 1 AS s UNION SELECT 2 UNION SELECT 3) n ON n.s <= p.stars");
        $this->addSql("INSERT INTO player_activity (user_id, day, kind, ref, tags, created_at) SELECT p.user_id, DATE(p.first_completed_at), 'adventure', l.slug, 'adventure', p.first_completed_at FROM level_progress p JOIN level l ON l.id = p.level_id");
    }

    public function down(Schema $schema): void
    {
        // Supprime des données de joueurs (XP, puzzles) : ne jamais lancer en production
        $this->addSql('ALTER TABLE admin_action DROP FOREIGN KEY FK_1A04BD6B642B8210');
        $this->addSql('ALTER TABLE daily_challenge DROP FOREIGN KEY FK_560D904BD9816812');
        $this->addSql('ALTER TABLE game_event DROP FOREIGN KEY FK_99D7328A76ED395');
        $this->addSql('ALTER TABLE player_activity DROP FOREIGN KEY FK_AAA348BAA76ED395');
        $this->addSql('ALTER TABLE puzzle DROP FOREIGN KEY FK_22A6DFDF7E3C61F9');
        $this->addSql('ALTER TABLE puzzle_result DROP FOREIGN KEY FK_A1E6F645A76ED395');
        $this->addSql('ALTER TABLE puzzle_result DROP FOREIGN KEY FK_A1E6F645D9816812');
        $this->addSql('ALTER TABLE survival_run DROP FOREIGN KEY FK_355EFE34A76ED395');
        $this->addSql('ALTER TABLE survival_run DROP FOREIGN KEY FK_355EFE34F58A7A5C');
        $this->addSql('ALTER TABLE user_badge DROP FOREIGN KEY FK_1C32B345A76ED395');
        $this->addSql('ALTER TABLE xp_event DROP FOREIGN KEY FK_F6ABC2FFA76ED395');
        $this->addSql('DROP TABLE admin_action');
        $this->addSql('DROP TABLE daily_challenge');
        $this->addSql('DROP TABLE feature_flag');
        $this->addSql('DROP TABLE game_event');
        $this->addSql('DROP TABLE player_activity');
        $this->addSql('DROP TABLE puzzle');
        $this->addSql('DROP TABLE puzzle_result');
        $this->addSql('DROP TABLE survival_run');
        $this->addSql('DROP TABLE user_badge');
        $this->addSql('DROP TABLE xp_event');
    }
}
