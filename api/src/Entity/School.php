<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Établissement : sa licence (places, date de fin) est réglée par un admin. */
#[ORM\Entity]
class School
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column(length: 80)]
    private string $name;

    #[ORM\Column]
    private int $seats;

    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $endsAt;

    public function __construct(string $name) { $this->name = $name; }

    public function getName(): string { return $this->name; }
    public function getSeats(): int { return $this->seats; }
    public function getEndsAt(): ?\DateTimeImmutable { return $this->endsAt; }
    public function isOpen(): bool { return $this->endsAt === null || $this->endsAt > new \DateTimeImmutable(); }
    public function update(string $name, int $seats, ?\DateTimeImmutable $endsAt): void
    {
        $this->name = $name;
        $this->seats = $seats;
        $this->endsAt = $endsAt;
    }
    public function getId(): ?int { return $this->id; }
}
