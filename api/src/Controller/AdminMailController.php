<?php

namespace App\Controller;

use App\Entity\AdminAction;
use App\Entity\NewsPost;
use App\Entity\User;
use App\Exception\ApiException;
use App\Service\MailSender;
use App\Service\NewsMail;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\MapQueryParameter;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Security\Http\Attribute\IsGranted;

/** « Quoi de neuf » (admins) : écrire une nouvelle, la voir, se l'envoyer, puis l'envoyer aux joueurs qui ont accepté les e-mails. */
#[IsGranted('ROLE_ADMIN')]
#[Route('/api/admin/news', format: 'json')]
final class AdminMailController extends AbstractController
{
    private const LIMITS = ['title' => 70, 'body' => 800, 'button' => 30];

    public function __construct(private readonly EntityManagerInterface $em, private readonly NewsMail $news, private readonly MailSender $sender) {}

    #[Route('', methods: ['GET'])]
    public function list(): JsonResponse
    {
        $db = $this->em->getConnection();
        $sent = $db->fetchAllKeyValue("SELECT ref, COUNT(*) FROM mail_log WHERE kind = 'news' GROUP BY ref");

        return $this->json([
            'posts' => array_map(static fn (NewsPost $p) => [
                'id' => $p->getId(), 'texts' => $p->getTexts(), 'hero' => $p->getHero(), 'screen' => $p->getScreen(),
                'status' => $p->getPublishedAt() === null ? 'draft' : ($p->getStoppedAt() !== null ? 'stopped' : ($p->getPublishedAt() < new \DateTimeImmutable('-'.NewsMail::NEWS_DAYS.' days') ? 'done' : 'sending')),
                'publishedAt' => $p->getPublishedAt()?->format(\DATE_ATOM), 'sent' => (int) ($sent[$p->getId()] ?? 0),
            ], $this->em->getRepository(NewsPost::class)->findBy([], ['id' => 'DESC'], 30)),
            'audience' => $this->news->audience(new \DateTimeImmutable()),
            'heroes' => NewsPost::HEROES,
            'screens' => NewsPost::SCREENS,
            // Ce qui est parti sur 30 jours, tous e-mails d'animation confondus
            'kinds' => array_map('intval', $db->fetchAllKeyValue('SELECT kind, COUNT(*) AS n FROM mail_log WHERE sent_at > ? GROUP BY kind ORDER BY n DESC', [(new \DateTimeImmutable('-30 days'))->format('Y-m-d H:i:s')])),
        ]);
    }

    #[Route('', methods: ['POST'])]
    #[Route('/{id}', methods: ['PUT'], requirements: ['id' => '\d+'])]
    public function save(Request $request, ?int $id = null): JsonResponse
    {
        $post = $id === null ? new NewsPost() : $this->draft($id);
        $post->update(...self::fields($request->toArray()));
        $this->em->persist($post);
        $this->em->flush();

        return $this->json(['id' => $post->getId()]);
    }

    #[Route('/{id}', methods: ['DELETE'], requirements: ['id' => '\d+'])]
    public function delete(int $id): JsonResponse
    {
        $this->em->remove($this->draft($id));
        $this->em->flush();

        return $this->list();
    }

    /** L'e-mail tel qu'il partira, images comprises (affiché dans un cadre isolé). */
    #[Route('/{id}/preview', methods: ['GET'], requirements: ['id' => '\d+'])]
    public function preview(int $id, #[CurrentUser] User $admin, #[MapQueryParameter] string $lang = 'fr'): JsonResponse
    {
        $lang = $lang === 'en' ? 'en' : 'fr';
        $mail = $this->news->compose('news', $lang, $this->data($this->post($id), $admin));

        return $this->json(['html' => $this->sender->inlineHtml('news', $mail['params'], $this->sender->link($mail['screen']), $lang, $this->sender->link('home'), $mail['hero'], $mail['blocks'])]);
    }

    /** Envoi d'essai, dans les deux langues, à l'adresse de l'admin connecté seulement. */
    #[Route('/{id}/test', methods: ['POST'], requirements: ['id' => '\d+'])]
    public function test(int $id, #[CurrentUser] User $admin): JsonResponse
    {
        $post = $this->post($id);
        $ok = $admin->getEmail() !== null;
        foreach ($ok ? ['fr' => '[Essai] ', 'en' => '[Test] '] : [] as $lang => $prefix) {
            $mail = $this->news->compose('news', $lang, $this->data($post, $admin));
            $ok = $this->sender->send($admin->getEmail(), 'news', $mail['params'], $this->sender->link($mail['screen']), $lang, $this->sender->link('home'), null, $mail['hero'], $mail['blocks'], $prefix) && $ok;
        }

        return $this->json(['sent' => $ok]);
    }

    #[Route('/{id}/{action}', methods: ['POST'], requirements: ['id' => '\d+', 'action' => 'publish|stop'])]
    public function change(int $id, string $action, #[CurrentUser] User $admin): JsonResponse
    {
        if ($action === 'publish') {
            $this->draft($id)->publish();
        } else {
            $this->post($id)->stop();
        }
        $this->em->persist(new AdminAction($admin, 'news', (string) $id, $action === 'publish' ? 'on' : 'off'));
        $this->em->flush();

        return $this->list();
    }

    private function post(int $id): NewsPost
    {
        return $this->em->find(NewsPost::class, $id) ?? throw new ApiException(404, 'not_found', 'error.not_found');
    }

    /** Une nouvelle déjà partie ne change plus : tous les joueurs reçoivent la même. */
    private function draft(int $id): NewsPost
    {
        $post = $this->post($id);

        return $post->getPublishedAt() === null ? $post : throw new ApiException(422, 'validation_failed', 'error.validation_failed');
    }

    private function data(NewsPost $post, User $admin): array
    {
        return ['name' => $admin->getDisplayName(), 'avatar' => $admin->getAvatar(), 'post' => ['texts' => $post->getTexts(), 'hero' => $post->getHero(), 'screen' => $post->getScreen()]];
    }

    /** @return array{0: array, 1: string, 2: string} */
    private static function fields(array $body): array
    {
        $valid = \in_array($body['hero'] ?? null, NewsPost::HEROES, true) && \in_array($body['screen'] ?? null, NewsPost::SCREENS, true);
        $texts = [];
        foreach (['fr', 'en'] as $l) {
            foreach (self::LIMITS as $k => $max) {
                $v = $body['texts'][$l][$k] ?? null;
                $v = \is_string($v) ? trim($k === 'body' ? str_replace("\r", '', $v) : (string) preg_replace('/\s+/u', ' ', $v)) : '';
                $texts[$l][$k] = $v;
                $valid = $valid && $v !== '' && mb_strlen($v) <= $max;
            }
        }
        if (!$valid) {
            throw new ApiException(422, 'validation_failed', 'error.validation_failed');
        }

        return [$texts, $body['hero'], $body['screen']];
    }
}
