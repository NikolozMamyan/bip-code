<?php

namespace App\Entity;

use App\Repository\PuzzleRepository;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/**
 * Duel coup par coup : même carte de l'arène (content/catalog/versus.json), un Bip chacun, un bloc par tour.
 * Le joueur 0 a créé le duel et joue en premier ; le joueur 1 l'a rejoint par le lien, ou a été défié par son nom
 * (il est alors connu dès la création, et le duel reste « open » jusqu'à ce qu'il accepte).
 */
#[ORM\Entity]
#[ORM\Index(columns: ['status', 'updated_at'])]
class Versus
{
    public const OPEN = 'open';
    public const PLAYING = 'playing';
    public const DONE = 'done';
    /** Résultat : le joueur 0 ou 1 a gagné, ou match nul. */
    public const DRAW = 2;

    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column(length: 12, unique: true)]
    private string $code;

    #[ORM\Column(length: 20)]
    private string $map;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: 'SET NULL')]
    private ?User $playerA;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: 'SET NULL')]
    private ?User $playerB = null;

    /** @var list<array{p: int, b: array}> coups dans l'ordre : joueur, bloc (App\Game\Duel les rejoue) */
    #[ORM\Column(type: Types::JSON)]
    private array $moves = [];

    #[ORM\Column(length: 10)]
    private string $status = self::OPEN;

    #[ORM\Column(type: Types::SMALLINT, nullable: true)]
    private ?int $winner = null;

    /** Comment le duel s'est fini : ko, gems, limit, forfeit, timeout, cancel, declined. */
    #[ORM\Column(length: 10, nullable: true)]
    private ?string $ending = null;

    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $seenA = null;

    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $seenB = null;

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    /** Dernier coup joué (ou création) : sert au délai de 3 jours pour jouer. */
    #[ORM\Column]
    private \DateTimeImmutable $updatedAt;

    public function __construct(User $owner, string $map, ?User $invited = null)
    {
        $this->code = PuzzleRepository::newCode();
        $this->playerA = $owner;
        $this->playerB = $invited;
        $this->map = $map;
        $this->createdAt = $this->updatedAt = new \DateTimeImmutable();
    }

    public function getId(): ?int { return $this->id; }
    public function getCode(): string { return $this->code; }
    public function getMap(): string { return $this->map; }
    public function getPlayerA(): ?User { return $this->playerA; }
    public function getPlayerB(): ?User { return $this->playerB; }
    public function getMoves(): array { return $this->moves; }
    public function getStatus(): string { return $this->status; }
    public function getWinner(): ?int { return $this->winner; }
    public function getEnding(): ?string { return $this->ending; }
    public function getSeenA(): ?\DateTimeImmutable { return $this->seenA; }
    public function getSeenB(): ?\DateTimeImmutable { return $this->seenB; }
    public function getCreatedAt(): \DateTimeImmutable { return $this->createdAt; }
    public function getUpdatedAt(): \DateTimeImmutable { return $this->updatedAt; }

    /** Place du joueur : 0, 1, ou null s'il n'est pas dans ce duel. */
    public function seatOf(User $user): ?int
    {
        return match (true) {
            $this->playerA?->getId() === $user->getId() => 0,
            $this->playerB?->getId() === $user->getId() => 1,
            default => null,
        };
    }

    /** À qui de jouer : les tours alternent, le joueur 0 commence. */
    public function turn(): int
    {
        return \count($this->moves) % 2;
    }

    public function join(User $user): void
    {
        $this->playerB = $user;
        $this->status = self::PLAYING;
        $this->updatedAt = new \DateTimeImmutable();
    }

    public function addMove(int $seat, array $block): void
    {
        $this->moves[] = ['p' => $seat, 'b' => $block];
        $this->updatedAt = new \DateTimeImmutable();
    }

    public function finish(?int $winner, string $ending): void
    {
        $this->status = self::DONE;
        $this->winner = $winner;
        $this->ending = $ending;
    }

    public function seen(int $seat): void
    {
        if ($seat === 0) {
            $this->seenA = new \DateTimeImmutable();
        } else {
            $this->seenB = new \DateTimeImmutable();
        }
    }

}
