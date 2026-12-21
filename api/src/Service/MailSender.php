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
 * Mise en forme et envoi de tous les e-mails du jeu. Textes : `mail.<type>.subject|title|body|button`
 * (une ligne de `body` = un paragraphe). Aucune image distante ni pixel de suivi.
 */
final class MailSender
{
    public function __construct(
        private readonly MailerInterface $mailer,
        private readonly TranslatorInterface $translator,
        private readonly LoggerInterface $logger,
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

    public function apiUrl(string $path): string
    {
        return rtrim($this->publicUrl, '/').'/api'.$path;
    }

    /**
     * @param array<string, string|int> $params
     * @param string|null $unsubscribe page de désinscription (e-mails d'animation) ; `$oneClick` : adresse POST pour Gmail et Yahoo
     *
     * @return bool envoyé ; un échec est noté sans interrompre l'appelant
     */
    public function send(string $to, string $kind, array $params, ?string $link, ?string $locale = null, ?string $unsubscribe = null, ?string $oneClick = null, array $extraLines = []): bool
    {
        $t = fn (string $key, array $p = []) => $this->translator->trans($key, $p + $params, null, $locale);
        $lines = [...array_values(array_filter(array_map(trim(...), explode("\n", $t("mail.$kind.body"))))), ...$extraLines];
        $button = $link !== null ? $t("mail.$kind.button") : null;
        $footer = $t($unsubscribe !== null ? 'mail.footerNews' : 'mail.footer');
        $email = (new Email())
            ->to(new Address($to))
            ->subject($t("mail.$kind.subject"))
            ->text(implode("\n\n", [...$lines, ...($link ? [$button.' : '.$link] : []), $footer, ...($unsubscribe ? [$t('mail.unsubscribe').' : '.$unsubscribe] : [])]))
            ->html($this->html($t("mail.$kind.title"), $lines, $button, $link, $footer, $unsubscribe ? [$t('mail.unsubscribe'), $unsubscribe] : null, $t('mail.copy')));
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

    /** @param array{0: string, 1: string}|null $unsubscribe */
    private function html(string $title, array $lines, ?string $button, ?string $link, string $footer, ?array $unsubscribe, string $copy): string
    {
        $e = static fn (string $s) => htmlspecialchars($s, \ENT_QUOTES);
        $text = implode('', array_map(static fn (string $l) => '<p style="margin:0 0 14px;font-size:16px;line-height:1.5;color:#E6E2FF">'.$e($l).'</p>', $lines));
        $cta = $button && $link
            ? '<p style="margin:22px 0 8px;text-align:center"><a href="'.$e($link).'" style="display:inline-block;background:#B6F36B;color:#14240A;font-weight:700;font-size:17px;text-decoration:none;padding:14px 26px;border-radius:14px">'.$e($button).'</a></p>'
              .'<p style="margin:12px 0 0;font-size:12px;line-height:1.5;color:#9D95D2;word-break:break-all">'.$e($copy).'<br>'.$e($link).'</p>'
            : '';
        $out = $unsubscribe ? '<br><a href="'.$e($unsubscribe[1]).'" style="color:#B9A6FF">'.$e($unsubscribe[0]).'</a>' : '';

        return '<!doctype html><html><body style="margin:0;padding:24px 12px;background:#0F0D2E;font-family:Arial,Helvetica,sans-serif">'
            .'<div style="max-width:520px;margin:0 auto;background:#1A1744;border:2px solid #3A3577;border-radius:22px;padding:28px 24px">'
            .'<p style="margin:0 0 6px;font-size:14px;font-weight:700;letter-spacing:.08em;color:#B6F36B">BIP·CODE</p>'
            .'<h1 style="margin:0 0 18px;font-size:22px;color:#FFFFFF">'.$e($title).'</h1>'.$text.$cta
            .'</div><p style="max-width:520px;margin:16px auto 0;font-size:12px;line-height:1.5;color:#8F87CC;text-align:center">'.$e($footer).$out.'</p>'
            .'</body></html>';
    }
}
