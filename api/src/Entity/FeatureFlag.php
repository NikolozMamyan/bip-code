<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Réglage d'un interrupteur par un admin ; sans ligne, la valeur par défaut de FeatureFlags s'applique. */
#[ORM\Entity]
class FeatureFlag
{
    #[ORM\Id]
    #[ORM\Column(length: 40)]
    private string $name;

    #[ORM\Column]
    private bool $enabled;

    public function __construct(string $name, bool $enabled)
    {
        $this->name = $name;
        $this->enabled = $enabled;
    }

    public function getName(): string { return $this->name; }
    public function isEnabled(): bool { return $this->enabled; }
    public function setEnabled(bool $enabled): void { $this->enabled = $enabled; }
}
