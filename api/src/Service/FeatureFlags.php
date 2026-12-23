<?php

namespace App\Service;

use App\Entity\FeatureFlag;
use App\Exception\ApiException;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Contracts\Service\ResetInterface;

/** Interrupteurs des modes. Un mode éteint disparaît de l'interface ET son API répond 404. */
final class FeatureFlags implements ResetInterface
{
    /** Valeurs par défaut : seuls les modes terminés et testés sont allumés. */
    public const DEFAULTS = [
        'daily' => true,
        'expeditions' => true,
        'infinite' => true,
        'arena' => true,
        'lab' => true,
        'creator' => true,
        // Vaisseau de Bip
        'home' => true,
        'review' => true,
        'founder_interest' => false,
        // En vente seulement si une clé Stripe est aussi posée dans .env.local
        'payments' => false,
        'parents' => false,
        'education' => false,
        // « Vrai Python » et saisons, avec l'offre Famille (premières missions gratuites)
        'courses' => false,
        // E-mails d'animation (app:mail:send), aux seuls joueurs qui ont coché la case
        'emails' => true,
    ];

    /** Modes construits : les seuls qu'un admin peut allumer ou éteindre. */
    public const READY = ['daily', 'expeditions', 'infinite', 'arena', 'creator', 'lab', 'home', 'review', 'founder_interest', 'payments', 'parents', 'education', 'courses', 'emails'];

    /** @var array<string, bool>|null */
    private ?array $all = null;

    public function __construct(private readonly EntityManagerInterface $em) {}

    public function reset(): void
    {
        $this->all = null;
    }

    /** @return array<string, bool> */
    public function all(): array
    {
        if ($this->all === null) {
            $this->all = self::DEFAULTS;
            foreach ($this->em->getRepository(FeatureFlag::class)->findAll() as $f) {
                if (isset(self::DEFAULTS[$f->getName()])) {
                    $this->all[$f->getName()] = $f->isEnabled();
                }
            }
        }

        return $this->all;
    }

    public function isOn(string $name): bool
    {
        return $this->all()[$name] ?? false;
    }

    public function require(string $name): void
    {
        if (!$this->isOn($name)) {
            throw new ApiException(404, 'feature_disabled', 'error.feature_disabled');
        }
    }

    public function set(string $name, bool $enabled): void
    {
        $flag = $this->em->find(FeatureFlag::class, $name) ?? new FeatureFlag($name, $enabled);
        $flag->setEnabled($enabled);
        $this->em->persist($flag);
        $this->em->flush();
        $this->all = null;
    }
}
