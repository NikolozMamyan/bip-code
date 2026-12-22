<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** E-mail d'animation envoyé : jamais deux fois le même (type + référence), et jamais plus que `user.news_per_week`. */
#[ORM\Entity]
#[ORM\UniqueConstraint(columns: ['user_id', 'kind', 'ref'])]
#[ORM\Index(columns: ['user_id', 'sent_at'])]
class MailLog
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    public function __construct(
        #[ORM\ManyToOne]
        #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
        private User $user,
        #[ORM\Column(length: 20)]
        private string $kind,
        #[ORM\Column(length: 60)]
        private string $ref,
        #[ORM\Column]
        private \DateTimeImmutable $sentAt,
    ) {}
}
