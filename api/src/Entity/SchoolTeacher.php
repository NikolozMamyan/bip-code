<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Enseignant·e d'un établissement. */
#[ORM\Entity]
#[ORM\UniqueConstraint(columns: ['school_id', 'user_id'])]
class SchoolTeacher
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
    private User $user;

    public function __construct(School $school, User $user)
    {
        $this->school = $school;
        $this->user = $user;
    }

    public function getSchool(): School { return $this->school; }
    public function getUser(): User { return $this->user; }
    public function getId(): ?int { return $this->id; }
}
