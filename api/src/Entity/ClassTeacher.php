<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Autre enseignant·e d'une classe : mêmes droits que la personne qui l'a créée, sauf gérer l'équipe. */
#[ORM\Entity]
#[ORM\UniqueConstraint(columns: ['classroom_id', 'user_id'])]
class ClassTeacher
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private Classroom $classroom;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $user;

    public function __construct(Classroom $classroom, User $user)
    {
        $this->classroom = $classroom;
        $this->user = $user;
    }

    public function getId(): ?int { return $this->id; }
    public function getClassroom(): Classroom { return $this->classroom; }
    public function getUser(): User { return $this->user; }
}
