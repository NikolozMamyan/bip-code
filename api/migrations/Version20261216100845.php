<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Auto-generated Migration: Please modify to your needs!
 */
final class Version20261216100845 extends AbstractMigration
{
    public function getDescription(): string
    {
        return '';
    }

    public function up(Schema $schema): void
    {
        // this up() migration is auto-generated, please modify it to your needs
        $this->addSql('CREATE TABLE certificate_share (id INT AUTO_INCREMENT NOT NULL, code VARCHAR(12) NOT NULL, badge VARCHAR(40) NOT NULL, created_at DATETIME NOT NULL, user_id INT NOT NULL, UNIQUE INDEX UNIQ_C6A14DFF77153098 (code), UNIQUE INDEX UNIQ_C6A14DFFA76ED395FEF0481D (user_id, badge), INDEX IDX_C6A14DFFA76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE class_student (id INT AUTO_INCREMENT NOT NULL, alias VARCHAR(30) NOT NULL, classroom_id INT NOT NULL, user_id INT NOT NULL, UNIQUE INDEX UNIQ_7256C8CF6278D5A8A76ED395 (classroom_id, user_id), INDEX IDX_7256C8CF6278D5A8 (classroom_id), INDEX IDX_7256C8CFA76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE classroom (id INT AUTO_INCREMENT NOT NULL, name VARCHAR(60) NOT NULL, code VARCHAR(8) NOT NULL, assignments JSON NOT NULL, school_id INT NOT NULL, teacher_id INT NOT NULL, UNIQUE INDEX UNIQ_497D309D77153098 (code), INDEX IDX_497D309DC32A47EE (school_id), INDEX IDX_497D309D41807E1D (teacher_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE entitlement (id INT AUTO_INCREMENT NOT NULL, plan VARCHAR(20) NOT NULL, source VARCHAR(20) NOT NULL, ends_at DATETIME DEFAULT NULL, created_at DATETIME NOT NULL, user_id INT NOT NULL, INDEX IDX_FA448021A76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE monthly_event (id INT AUTO_INCREMENT NOT NULL, month VARCHAR(7) NOT NULL, goal INT NOT NULL, reward INT NOT NULL, texts JSON NOT NULL, UNIQUE INDEX UNIQ_F836D32F8EB61006 (month), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE premium_interest (id INT AUTO_INCREMENT NOT NULL, offer VARCHAR(20) NOT NULL, created_at DATETIME NOT NULL, user_id INT NOT NULL, UNIQUE INDEX UNIQ_66C6A454A76ED39529D6873E (user_id, offer), INDEX IDX_66C6A454A76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE project (id INT AUTO_INCREMENT NOT NULL, code VARCHAR(10) NOT NULL, name VARCHAR(40) NOT NULL, terrain VARCHAR(20) NOT NULL, program JSON NOT NULL, updated_at DATETIME NOT NULL, user_id INT NOT NULL, UNIQUE INDEX UNIQ_2FB3D0EE77153098 (code), INDEX IDX_2FB3D0EEA76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE school (id INT AUTO_INCREMENT NOT NULL, name VARCHAR(80) NOT NULL, seats INT NOT NULL, ends_at DATETIME DEFAULT NULL, PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE school_teacher (id INT AUTO_INCREMENT NOT NULL, school_id INT NOT NULL, user_id INT NOT NULL, UNIQUE INDEX UNIQ_22D9944DC32A47EEA76ED395 (school_id, user_id), INDEX IDX_22D9944DC32A47EE (school_id), INDEX IDX_22D9944DA76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE ship_layout (id INT AUTO_INCREMENT NOT NULL, items JSON NOT NULL, user_id INT NOT NULL, UNIQUE INDEX UNIQ_CC8234EAA76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('ALTER TABLE certificate_share ADD CONSTRAINT FK_C6A14DFFA76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE class_student ADD CONSTRAINT FK_7256C8CF6278D5A8 FOREIGN KEY (classroom_id) REFERENCES classroom (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE class_student ADD CONSTRAINT FK_7256C8CFA76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE classroom ADD CONSTRAINT FK_497D309DC32A47EE FOREIGN KEY (school_id) REFERENCES school (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE classroom ADD CONSTRAINT FK_497D309D41807E1D FOREIGN KEY (teacher_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE entitlement ADD CONSTRAINT FK_FA448021A76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE premium_interest ADD CONSTRAINT FK_66C6A454A76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE project ADD CONSTRAINT FK_2FB3D0EEA76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE school_teacher ADD CONSTRAINT FK_22D9944DC32A47EE FOREIGN KEY (school_id) REFERENCES school (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE school_teacher ADD CONSTRAINT FK_22D9944DA76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE ship_layout ADD CONSTRAINT FK_CC8234EAA76ED395 FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE');
    }

    public function down(Schema $schema): void
    {
        // this down() migration is auto-generated, please modify it to your needs
        $this->addSql('ALTER TABLE certificate_share DROP FOREIGN KEY FK_C6A14DFFA76ED395');
        $this->addSql('ALTER TABLE class_student DROP FOREIGN KEY FK_7256C8CF6278D5A8');
        $this->addSql('ALTER TABLE class_student DROP FOREIGN KEY FK_7256C8CFA76ED395');
        $this->addSql('ALTER TABLE classroom DROP FOREIGN KEY FK_497D309DC32A47EE');
        $this->addSql('ALTER TABLE classroom DROP FOREIGN KEY FK_497D309D41807E1D');
        $this->addSql('ALTER TABLE entitlement DROP FOREIGN KEY FK_FA448021A76ED395');
        $this->addSql('ALTER TABLE premium_interest DROP FOREIGN KEY FK_66C6A454A76ED395');
        $this->addSql('ALTER TABLE project DROP FOREIGN KEY FK_2FB3D0EEA76ED395');
        $this->addSql('ALTER TABLE school_teacher DROP FOREIGN KEY FK_22D9944DC32A47EE');
        $this->addSql('ALTER TABLE school_teacher DROP FOREIGN KEY FK_22D9944DA76ED395');
        $this->addSql('ALTER TABLE ship_layout DROP FOREIGN KEY FK_CC8234EAA76ED395');
        $this->addSql('DROP TABLE certificate_share');
        $this->addSql('DROP TABLE class_student');
        $this->addSql('DROP TABLE classroom');
        $this->addSql('DROP TABLE entitlement');
        $this->addSql('DROP TABLE monthly_event');
        $this->addSql('DROP TABLE premium_interest');
        $this->addSql('DROP TABLE project');
        $this->addSql('DROP TABLE school');
        $this->addSql('DROP TABLE school_teacher');
        $this->addSql('DROP TABLE ship_layout');
    }
}
