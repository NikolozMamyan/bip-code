<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Auto-generated Migration: Please modify to your needs!
 */
final class Version20261211154744 extends AbstractMigration
{
    public function getDescription(): string
    {
        return '';
    }

    public function up(Schema $schema): void
    {
        // this up() migration is auto-generated, please modify it to your needs
        $this->addSql('CREATE TABLE auth_session (id INT AUTO_INCREMENT NOT NULL, access_token_hash VARCHAR(64) NOT NULL, access_expires_at DATETIME NOT NULL, refresh_token_hash VARCHAR(64) NOT NULL, refresh_expires_at DATETIME NOT NULL, device_name VARCHAR(80) DEFAULT NULL, created_at DATETIME NOT NULL, last_used_at DATETIME NOT NULL, user_id INT NOT NULL, UNIQUE INDEX UNIQ_9E60F5279982CF5B (access_token_hash), UNIQUE INDEX UNIQ_9E60F5277288F9EC (refresh_token_hash), INDEX IDX_9E60F527A76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE level (id INT AUTO_INCREMENT NOT NULL, slug VARCHAR(60) NOT NULL, track VARCHAR(20) NOT NULL, position INT NOT NULL, optimal_blocks INT NOT NULL, max_blocks INT DEFAULT NULL, definition JSON NOT NULL, content JSON NOT NULL, UNIQUE INDEX UNIQ_9AEACC13989D9B62 (slug), UNIQUE INDEX UNIQ_9AEACC13D6E3F8A6462CE4F5 (track, position), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE level_progress (id INT AUTO_INCREMENT NOT NULL, stars SMALLINT NOT NULL, best_block_count SMALLINT NOT NULL, best_program JSON NOT NULL, completions INT NOT NULL, first_completed_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, user_id INT NOT NULL, level_id INT NOT NULL, UNIQUE INDEX UNIQ_AFA85796A76ED3955FB14BA7 (user_id, level_id), INDEX IDX_AFA85796A76ED395 (user_id), INDEX IDX_AFA857965FB14BA7 (level_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE `user` (id INT AUTO_INCREMENT NOT NULL, uuid BINARY(16) NOT NULL, email VARCHAR(180) DEFAULT NULL, password VARCHAR(255) DEFAULT NULL, display_name VARCHAR(40) NOT NULL, guest TINYINT NOT NULL, created_at DATETIME NOT NULL, registered_at DATETIME DEFAULT NULL, last_seen_at DATETIME DEFAULT NULL, tutorial_completed_at DATETIME DEFAULT NULL, UNIQUE INDEX UNIQ_8D93D649D17F50A6 (uuid), UNIQUE INDEX UNIQ_8D93D649E7927C74 (email), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('ALTER TABLE auth_session ADD CONSTRAINT FK_9E60F527A76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE level_progress ADD CONSTRAINT FK_AFA85796A76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE level_progress ADD CONSTRAINT FK_AFA857965FB14BA7 FOREIGN KEY (level_id) REFERENCES level (id) ON DELETE CASCADE');
    }

    public function down(Schema $schema): void
    {
        // this down() migration is auto-generated, please modify it to your needs
        $this->addSql('ALTER TABLE auth_session DROP FOREIGN KEY FK_9E60F527A76ED395');
        $this->addSql('ALTER TABLE level_progress DROP FOREIGN KEY FK_AFA85796A76ED395');
        $this->addSql('ALTER TABLE level_progress DROP FOREIGN KEY FK_AFA857965FB14BA7');
        $this->addSql('DROP TABLE auth_session');
        $this->addSql('DROP TABLE level');
        $this->addSql('DROP TABLE level_progress');
        $this->addSql('DROP TABLE `user`');
    }
}
