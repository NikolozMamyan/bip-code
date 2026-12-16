<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Classe d'un établissement. On y entre avec son code. */
#[ORM\Entity]
class Classroom
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private School $school;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $teacher;

    #[ORM\Column(length: 60)]
    private string $name;

    #[ORM\Column(length: 8, unique: true)]
    private string $code;

    /** missions demandées : slugs de niveaux */
    #[ORM\Column]
    private array $assignments = [];

    public function __construct(School $school, User $teacher, string $name, string $code)
    {
        $this->school = $school;
        $this->teacher = $teacher;
        $this->name = $name;
        $this->code = $code;
    }

    public function getSchool(): School { return $this->school; }
    public function getTeacher(): User { return $this->teacher; }
    public function getName(): string { return $this->name; }
    public function getCode(): string { return $this->code; }
    public function getAssignments(): array { return $this->assignments; }
    public function setAssignments(array $slugs): void { $this->assignments = $slugs; }
    public function getId(): ?int { return $this->id; }
}
