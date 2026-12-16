<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Élève d'une classe, sous le prénom ou surnom choisi pour la classe. Ni e-mail ni nom complet demandé. */
#[ORM\Entity]
#[ORM\UniqueConstraint(columns: ['classroom_id', 'user_id'])]
class ClassStudent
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

    #[ORM\Column(length: 30)]
    private string $alias;

    public function __construct(Classroom $classroom, User $user, string $alias)
    {
        $this->classroom = $classroom;
        $this->user = $user;
        $this->alias = $alias;
    }

    public function getClassroom(): Classroom { return $this->classroom; }
    public function getUser(): User { return $this->user; }
    public function getAlias(): string { return $this->alias; }
    public function getId(): ?int { return $this->id; }
}
