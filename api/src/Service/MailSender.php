<?php

namespace App\Service;

use Psr\Log\LoggerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;
use Symfony\Component\Mailer\MailerInterface;
use Symfony\Component\Mime\Address;
use Symfony\Component\Mime\Email;
use Symfony\Contracts\Translation\TranslatorInterface;

/**
 * Envoi de tous les e-mails du jeu, habillés par MailTemplate. Textes : `mail.<type>.subject|preheader|title|body|button`
 * (une ligne de `body` = un paragraphe). Images jointes au message : aucune image distante ni pixel de suivi.
 */
final class MailSender
{
    /** Illustration des e-mails du compte ; ceux d'animation donnent la leur. */
    private const HEROES = ['verify' => 'hello', 'reset' => 'shield', 'changed' => 'shield', 'deleted' => 'bye'];

    public function __construct(
        private readonly MailerInterface $mailer,
        private readonly TranslatorInterface $translator,
        private readonly LoggerInterface $logger,
        private readonly MailTemplate $template,
        #[Autowire('%kernel.project_dir%/assets/mail')] private readonly string $assets,
        #[Autowire('%env(APP_PUBLIC_URL)%')] private readonly string $publicUrl,
    ) {}

    /**
     * Adresse d'un écran du jeu. `campaign` : la visite est comptée avec la source « email » dans l'admin.
     */
    public function link(string $hash, ?string $campaign = null): string
    {
        $query = $campaign !== null ? '?utm_source=email&utm_medium=email&utm_campaign='.rawurlencode($campaign) : '';

        return rtrim($this->publicUrl, '/').'/'.$query.'#'.$hash;
    }

    public function text(string $key, string $locale): string
    {
        return $this->translator->trans($key, [], null, $locale);
    }

    public function apiUrl(string $path): string
    {
        return rtrim($this->publicUrl, '/').'/api'.$path;
    }

    /**
     * @param array<string, string|int> $params
     * @param string|null $unsubscribe page de désinscription (e-mails d'animation) ; `$oneClick` : adresse POST pour Gmail et Yahoo
     *
     * @param array<int, array> $blocks voir MailTemplate
     *
     * @return bool envoyé ; un échec est noté sans interrompre l'appelant
     */
    public function send(string $to, string $kind, array $params, ?string $link, ?string $locale = null, ?string $unsubscribe = null, ?string $oneClick = null, ?string $hero = null, array $blocks = [], string $subjectPrefix = ''): bool
    {
        $email = $this->build($kind, $params, $link, $locale, $unsubscribe, $hero, $blocks)->to(new Address($to));
        $email->subject($subjectPrefix.$email->getSubject());
        if ($oneClick !== null) {
            $email->getHeaders()->addTextHeader('List-Unsubscribe', "<$oneClick>");
            $email->getHeaders()->addTextHeader('List-Unsubscribe-Post', 'List-Unsubscribe=One-Click');
        }
        try {
            $this->mailer->send($email);

            return true;
        } catch (TransportExceptionInterface $e) {
            $this->logger->error('E-mail « {kind} » non envoyé : {error}', ['kind' => $kind, 'error' => $e->getMessage()]);

            return false;
        }
    }

    /** L'e-mail en une seule page, images comprises : pour l'aperçu. */
    public function inlineHtml(string $kind, array $params, ?string $link, ?string $locale = null, ?string $unsubscribe = null, ?string $hero = null, array $blocks = []): string
    {
        return (string) preg_replace_callback('/cid:([\w.-]+)/', fn (array $m) => 'data:'.(str_ends_with($m[1], 'gif') ? 'image/gif' : 'image/png').';base64,'.base64_encode((string) file_get_contents("$this->assets/$m[1]")),
            (string) $this->build($kind, $params, $link, $locale, $unsubscribe, $hero, $blocks)->getHtmlBody());
    }

    public function build(string $kind, array $params, ?string $link, ?string $locale = null, ?string $unsubscribe = null, ?string $hero = null, array $blocks = []): Email
    {
        $t = fn (string $key) => $this->translator->trans($key, $params, null, $locale);
        $lines = array_values(array_filter(array_map(trim(...), explode("\n", $t("mail.$kind.body")))));
        $button = $link !== null ? $t("mail.$kind.button") : null;
        $footer = $t($unsubscribe === null ? (str_starts_with($kind, 'admin') ? 'mail.footerAdmin' : 'mail.footer') : (\in_array($kind, NewsMail::ALERTS, true) ? 'mail.footerAlerts' : 'mail.footerNews'));
        $hero ??= self::HEROES[$kind];
        $email = (new Email())
            ->subject($t("mail.$kind.subject"))
            ->text(implode("\n\n", [...$lines, ...$this->template->text($blocks), ...($link ? [$button.' : '.$link] : []), $footer, ...($unsubscribe ? [$t('mail.unsubscribe').' : '.$unsubscribe] : [])]))
            ->html($this->template->html($locale ?? $this->translator->getLocale(), $hero, $t("mail.$kind.preheader"), $t("mail.$kind.title"), $lines, $blocks, $button, $link, $footer, $unsubscribe ? [$t('mail.unsubscribe'), $unsubscribe] : null, $t('mail.copy')));
        foreach (["$hero.gif", ...MailTemplate::images($blocks)] as $file) {
            $email->embedFromPath("$this->assets/$file", $file);
        }

        return $email;
    }
}
