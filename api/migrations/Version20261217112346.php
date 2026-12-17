<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Auto-generated Migration: Please modify to your needs!
 */
final class Version20261217112346 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Portfolio, collections, concours de création et classes à plusieurs enseignants (tables ajoutées seulement)';
    }

    public function up(Schema $schema): void
    {
        // this up() migration is auto-generated, please modify it to your needs
        $this->addSql('CREATE TABLE class_teacher (id INT AUTO_INCREMENT NOT NULL, classroom_id INT NOT NULL, user_id INT NOT NULL, UNIQUE INDEX UNIQ_7583C1296278D5A8A76ED395 (classroom_id, user_id), INDEX IDX_7583C1296278D5A8 (classroom_id), INDEX IDX_7583C129A76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE contest (id INT AUTO_INCREMENT NOT NULL, texts JSON NOT NULL, needs JSON NOT NULL, starts_on DATE NOT NULL, ends_on DATE NOT NULL, reward INT NOT NULL, winner_id INT DEFAULT NULL, INDEX IDX_1A95CB55DFCD4B8 (winner_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE contest_entry (id INT AUTO_INCREMENT NOT NULL, contest_id INT NOT NULL, user_id INT NOT NULL, puzzle_id INT NOT NULL, UNIQUE INDEX UNIQ_275CED581CD0F0DEA76ED395 (contest_id, user_id), INDEX IDX_275CED581CD0F0DE (contest_id), INDEX IDX_275CED58A76ED395 (user_id), INDEX IDX_275CED58D9816812 (puzzle_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE portfolio (id INT AUTO_INCREMENT NOT NULL, code VARCHAR(12) NOT NULL, created_at DATETIME NOT NULL, user_id INT NOT NULL, UNIQUE INDEX UNIQ_A9ED106277153098 (code), UNIQUE INDEX UNIQ_A9ED1062A76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE puzzle_collection (id INT AUTO_INCREMENT NOT NULL, code VARCHAR(10) NOT NULL, name VARCHAR(40) NOT NULL, puzzles JSON NOT NULL, created_at DATETIME NOT NULL, owner_id INT NOT NULL, UNIQUE INDEX UNIQ_8156C3BE77153098 (code), INDEX IDX_8156C3BE7E3C61F9 (owner_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('ALTER TABLE class_teacher ADD CONSTRAINT FK_7583C1296278D5A8 FOREIGN KEY (classroom_id) REFERENCES classroom (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE class_teacher ADD CONSTRAINT FK_7583C129A76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE contest ADD CONSTRAINT FK_1A95CB55DFCD4B8 FOREIGN KEY (winner_id) REFERENCES puzzle (id) ON DELETE SET NULL');
        $this->addSql('ALTER TABLE contest_entry ADD CONSTRAINT FK_275CED581CD0F0DE FOREIGN KEY (contest_id) REFERENCES contest (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE contest_entry ADD CONSTRAINT FK_275CED58A76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE contest_entry ADD CONSTRAINT FK_275CED58D9816812 FOREIGN KEY (puzzle_id) REFERENCES puzzle (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE portfolio ADD CONSTRAINT FK_A9ED1062A76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE puzzle_collection ADD CONSTRAINT FK_8156C3BE7E3C61F9 FOREIGN KEY (owner_id) REFERENCES `user` (id) ON DELETE CASCADE');
    }

    public function down(Schema $schema): void
    {
        // this down() migration is auto-generated, please modify it to your needs
        $this->addSql('ALTER TABLE class_teacher DROP FOREIGN KEY FK_7583C1296278D5A8');
        $this->addSql('ALTER TABLE class_teacher DROP FOREIGN KEY FK_7583C129A76ED395');
        $this->addSql('ALTER TABLE contest DROP FOREIGN KEY FK_1A95CB55DFCD4B8');
        $this->addSql('ALTER TABLE contest_entry DROP FOREIGN KEY FK_275CED581CD0F0DE');
        $this->addSql('ALTER TABLE contest_entry DROP FOREIGN KEY FK_275CED58A76ED395');
        $this->addSql('ALTER TABLE contest_entry DROP FOREIGN KEY FK_275CED58D9816812');
        $this->addSql('ALTER TABLE portfolio DROP FOREIGN KEY FK_A9ED1062A76ED395');
        $this->addSql('ALTER TABLE puzzle_collection DROP FOREIGN KEY FK_8156C3BE7E3C61F9');
        $this->addSql('DROP TABLE class_teacher');
        $this->addSql('DROP TABLE contest');
        $this->addSql('DROP TABLE contest_entry');
        $this->addSql('DROP TABLE portfolio');
        $this->addSql('DROP TABLE puzzle_collection');
    }
}
