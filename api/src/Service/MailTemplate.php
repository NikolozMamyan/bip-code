<?php

namespace App\Service;

/**
 * Habillage des e-mails : tableaux et styles en ligne (Outlook, Gmail), illustrations de `assets/mail/` jointes au message
 * (`cid:`), donc visibles sans « afficher les images » et sans suivi. Redessiner : `marketing/emails/render.mjs`.
 *
 * Blocs (`$blocks`), tous facultatifs, déjà traduits :
 * - ['mission', titre, ligne au-dessus, ligne en dessous, couleur, avatar, fait, total]
 * - ['hint', texte]
 * - ['stats', [[valeur, libellé, couleur], …]]
 * - ['days', titre, [[lettre, joué], …]]
 * - ['goals', titre, texte, [[libellé, fait, total], …], couleur]
 * - ['board', légende, lignes du plateau]
 * - ['code', titre, [[texte, décalage, couleur], …]]
 * - ['list', [[emoji, titre, texte], …]]
 */
final class MailTemplate
{
    private const FONT = "Fredoka,'Trebuchet MS',Verdana,Arial,sans-serif";

    /** @param array{0: string, 1: string}|null $unsubscribe texte et adresse */
    public function html(string $lang, string $hero, string $preheader, string $title, array $lines, array $blocks, ?string $button, ?string $link, string $footer, ?array $unsubscribe, string $copy): string
    {
        $e = self::e(...);
        $body = implode('', array_map(static fn (string $l) => '<p style="margin:0 0 14px;font-size:17px;line-height:1.55;color:#DAD5FF">'.$e($l).'</p>', $lines));
        $body .= implode('', array_map($this->block(...), $blocks));
        if ($button && $link) {
            $body .= '<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:28px auto 6px"><tr>'
                .'<td align="center" bgcolor="#B6F36B" style="background:#B6F36B;border-radius:18px;border-bottom:5px solid #7DBB38">'
                .'<a href="'.$e($link).'" style="display:inline-block;padding:16px 34px;font-family:'.self::FONT.';font-size:19px;font-weight:700;color:#14240A;text-decoration:none">'.$e($button).'&nbsp;&nbsp;&#9654;</a></td></tr></table>';
            if (!$unsubscribe) {
                $body .= '<p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:#9D95D2;text-align:center">'.$e($copy).'<br><a href="'.$e($link).'" style="color:#9D95D2;word-break:break-all">'.$e($link).'</a></p>';
            }
        }
        $out = $unsubscribe ? '<br><a href="'.$e($unsubscribe[1]).'" style="color:#B9A6FF">'.$e($unsubscribe[0]).'</a>' : '';

        return '<!doctype html><html lang="'.$e($lang).'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            .'<meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>'.$e($title).'</title>'
            .'<style>@import url("https://fonts.googleapis.com/css2?family=Fredoka:wght@400;600;700&display=swap");:root{color-scheme:dark}@media(max-width:480px){.pad{padding:4px 20px 28px!important}.h1{font-size:26px!important}}</style></head>'
            .'<body style="margin:0;padding:0;background:#0B0926" bgcolor="#0B0926">'
            // Aperçu dans la liste des messages ; les espaces invisibles empêchent la suite du texte d'y apparaître
            .'<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#0B0926">'.$e($preheader).str_repeat('&#8199;&#847; ', 60).'</div>'
            .'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#0B0926" style="background:#0B0926"><tr><td align="center" style="padding:20px 10px 30px">'
            .'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#1A1744" style="max-width:600px;background:#1A1744;border-radius:26px;overflow:hidden">'
            .'<tr><td style="font-size:0;line-height:0"><img src="cid:'.$e($hero).'.gif" width="600" alt="Bip·Code" style="display:block;width:100%;max-width:600px;height:auto;border:0;border-radius:26px 26px 0 0"></td></tr>'
            .'<tr><td class="pad" style="padding:4px 38px 36px;font-family:'.self::FONT.'">'
            .'<h1 class="h1" style="margin:0 0 16px;font-family:'.self::FONT.';font-size:31px;line-height:1.2;font-weight:700;color:#FFFFFF;text-align:center">'.$e($title).'</h1>'
            .$body.'</td></tr></table>'
            .'<p style="max-width:520px;margin:20px auto 0;font-family:'.self::FONT.';font-size:12px;line-height:1.6;color:#8F87CC;text-align:center">'.$e($footer).$out.'</p>'
            .'</td></tr></table></body></html>';
    }

    /** Les mêmes blocs pour la version texte. @return string[] */
    public function text(array $blocks): array
    {
        return array_map(static fn (array $b): string => match ($b[0]) {
            'mission' => "$b[2]\n$b[1]\n$b[3]",
            'hint' => $b[1],
            'stats' => implode("\n", array_map(static fn (array $s) => "$s[1] : $s[0]", $b[1])),
            'days' => $b[1].' : '.implode(' ', array_map(static fn (array $d) => $d[0].($d[1] ? '✓' : '·'), $b[2])),
            'goals' => "$b[1]\n$b[2]\n".implode("\n", array_map(static fn (array $g) => "- $g[0] : $g[1]/$g[2]", $b[3])),
            'board' => "$b[1]\n".implode("\n", array_map(static fn (string $row) => implode('', array_map(self::cell(...), str_split($row))), $b[2])),
            'code' => "$b[1]\n".implode("\n", array_map(static fn (array $l) => str_repeat('    ', $l[1]).$l[0], $b[2])),
            'list' => implode("\n", array_map(static fn (array $i) => "$i[0] $i[1] : $i[2]", $b[1])),
        }, $blocks);
    }

    /** Illustrations utilisées par ces blocs. @return string[] noms de fichiers */
    public static function images(array $blocks): array
    {
        return array_values(array_unique(array_map(static fn (array $b) => "bip-$b[5].png", array_filter($blocks, static fn (array $b) => $b[0] === 'mission'))));
    }

    private function block(array $b): string
    {
        $e = self::e(...);

        return match ($b[0]) {
            'mission' => $this->box(
                '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
                .'<td width="84" valign="middle"><img src="cid:bip-'.$e($b[5]).'.png" width="72" height="72" alt="" style="display:block;border:0"></td>'
                .'<td valign="middle"><div style="font-size:13px;font-weight:700;color:'.$b[4].'">'.$e($b[2]).'</div>'
                .'<div style="margin:3px 0 4px;font-size:21px;line-height:1.25;font-weight:700;color:#FFFFFF">'.$e($b[1]).'</div>'
                .'<div style="font-size:14px;color:#A9A2DB">'.$e($b[3]).'</div></td></tr></table>'
                .'<div style="height:14px;line-height:14px;font-size:0">&nbsp;</div>'.$this->bar($b[6], $b[7], $b[4]),
                $b[4],
            ),
            'hint' => '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:16px 0 0"><tr>'
                .'<td bgcolor="#3A2F1E" style="background:#3A2F1E;border-radius:18px;padding:15px 18px;font-size:16px;line-height:1.5;color:#FFE9B0">&#128161;&nbsp; '.$e($b[1]).'</td></tr></table>',
            'stats' => '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 0"><tr>'
                .implode('<td width="10" style="font-size:0">&nbsp;</td>', array_map(static fn (array $s) => '<td align="center" valign="top" width="'.intdiv(100, \count($b[1])).'%" bgcolor="#25205C" style="background:#25205C;border-radius:18px;padding:16px 6px">'
                    .'<div style="font-size:34px;line-height:1;font-weight:700;color:'.$s[2].'">'.$e((string) $s[0]).'</div><div style="margin-top:7px;font-size:13px;line-height:1.3;color:#C9C3FF">'.$e($s[1]).'</div></td>', $b[1])).'</tr></table>',
            'days' => $this->box('<div style="margin:0 0 12px;font-size:14px;font-weight:700;color:#C9C3FF;text-align:center">'.$e($b[1]).'</div>'
                .'<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0"><tr>'
                .implode('', array_map(static fn (array $d) => '<td style="padding:0 3px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" width="34" height="34" bgcolor="'.($d[1] ? '#FF9A4D' : '#1A1744').'" style="width:34px;height:34px;border-radius:17px;background:'.($d[1] ? '#FF9A4D' : '#1A1744').';font-size:14px;font-weight:700;color:'.($d[1] ? '#2B1203' : '#7A72B8').'">'.$e($d[0]).'</td></tr></table></td>', $b[2]))
                .'</tr></table>', '#FF9A4D'),
            'goals' => $this->box('<div style="font-size:21px;line-height:1.25;font-weight:700;color:#FFFFFF">'.$e($b[1]).'</div><div style="margin:5px 0 4px;font-size:15px;line-height:1.5;color:#C9C3FF">'.$e($b[2]).'</div>'
                .implode('', array_map(fn (array $g) => '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0 6px"><tr><td style="font-size:14px;color:#E6E2FF">'.$e($g[0]).'</td><td align="right" style="font-size:14px;font-weight:700;color:'.$b[4].'">'.$g[1].' / '.$g[2].'</td></tr></table>'.$this->bar($g[1], $g[2], $b[4]), $b[3])), $b[4]),
            'board' => '<div style="margin:18px 0 10px;font-size:15px;font-weight:700;color:#C9C3FF;text-align:center">'.$e($b[1]).'</div>'
                .'<table role="presentation" align="center" cellpadding="0" cellspacing="3" border="0" style="margin:0 auto">'
                .implode('', array_map(static fn (string $row) => '<tr>'.implode('', array_map(static function (string $c) use ($b): string {
                    // Un plateau large (13 cases) tient aussi sur un téléphone
                    $size = min(34, intdiv(285, \strlen($b[2][0])) - 3);
                    $color = match ($c) { ' ' => '#1A1744', 'R' => '#3F56B8', 'E' => '#4E8A3A', default => '#4A4299' };

                    return '<td align="center" width="'.$size.'" height="'.$size.'" bgcolor="'.$color.'" style="width:'.$size.'px;height:'.$size.'px;border-radius:'.intdiv($size, 4).'px;background:'.$color.';font-size:'.intdiv($size * 11, 20).'px;line-height:'.$size.'px">'.($c === ' ' || $c === '.' ? '&nbsp;' : self::cell($c)).'</td>';
                }, str_split($row))).'</tr>', $b[2])).'</table>',
            'code' => $this->box('<div style="margin:0 0 10px;font-size:14px;font-weight:700;color:#C9C3FF">'.$e($b[1]).'</div>'
                .implode('', array_map(static fn (array $l, int $i) => '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 6px"><tr>'
                    .'<td width="'.(26 + 26 * $l[1]).'" valign="middle" style="font-size:12px;color:#7A72B8">'.($i + 1).'</td><td bgcolor="'.$l[2].'" style="background:'.$l[2].";border-radius:10px;padding:8px 14px;font-family:'JetBrains Mono',Consolas,Menlo,monospace;font-size:16px;font-weight:700;color:#1B1456\">".$e($l[0]).'</td></tr></table>', $b[2], array_keys($b[2]))), '#B9A6FF'),
            'list' => implode('', array_map(static fn (array $i) => '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0 0"><tr>'
                .'<td width="58" align="center" bgcolor="#25205C" style="background:#25205C;border-radius:18px 0 0 18px;font-size:27px">'.$i[0].'</td>'
                .'<td bgcolor="#25205C" style="background:#25205C;border-radius:0 18px 18px 0;padding:13px 16px 13px 4px"><div style="font-size:17px;font-weight:700;color:#FFFFFF">'.$e($i[1]).'</div><div style="margin-top:2px;font-size:14px;line-height:1.45;color:#C9C3FF">'.$e($i[2]).'</div></td></tr></table>', $b[1])),
        };
    }

    private function box(string $inner, string $color): string
    {
        return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 0"><tr>'
            .'<td bgcolor="#25205C" style="background:#25205C;border-radius:20px;border-top:4px solid '.$color.';padding:18px">'.$inner.'</td></tr></table>';
    }

    private function bar(int $done, int $total, string $color): string
    {
        $w = (int) round(100 * min($done, $total) / max(1, $total));
        $cell = static fn (int $width, string $c) => $width === 0 ? '' : '<td width="'.$width.'%" bgcolor="'.$c.'" style="background:'.$c.';height:10px;line-height:10px;font-size:0;border-radius:5px">&nbsp;</td>';

        return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#141136" style="background:#141136;border-radius:5px"><tr>'.$cell($w, $color).$cell(100 - $w, '#141136').'</tr></table>';
    }

    private static function cell(string $c): string
    {
        return match ($c) { 'R' => '🤖', 'E' => '🏁', 'c' => '💎', 'x' => '👾', '.' => '⬜', default => '⬛' };
    }

    private static function e(string $s): string
    {
        // Espaces insécables du français : pas de « ? » seul en début de ligne
        return (string) preg_replace(['/ (?=[?!:;»])/u', '/(?<=«) /u'], '&nbsp;', htmlspecialchars($s, \ENT_QUOTES));
    }
}
