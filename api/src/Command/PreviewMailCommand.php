<?php

namespace App\Command;

use App\Service\MailSender;
use App\Service\NewsMail;
use App\Service\WeeklyBug;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;

/** Tous les e-mails avec des données d'exemple, sans toucher aux joueurs : dans des fichiers HTML, ou envoyés à sa propre adresse. */
#[AsCommand(name: 'app:mail:preview', description: "Aperçu des e-mails (fichiers HTML ou envoi à une adresse)")]
final class PreviewMailCommand extends Command
{
    private const ACCOUNT = ['verify', 'reset', 'changed', 'deleted'];
    private const NEWS = ['welcome', 'stuck', 'reminder1', 'reminder2', 'gift', 'reminder3', 'reminder4', 'reminder5', 'almost', 'streak', 'daily', 'expedition', 'weekend', 'bug', 'news', 'duel', 'versus', 'turn', 'helpAsked', 'friendAsked', 'friendAccepted', 'recap', 'world'];

    public function __construct(
        private readonly NewsMail $news,
        private readonly MailSender $sender,
        private readonly WeeklyBug $bug,
    ) {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this->addOption('to', null, InputOption::VALUE_REQUIRED, 'Adresse qui reçoit les aperçus')
            ->addOption('out', null, InputOption::VALUE_REQUIRED, 'Dossier où écrire les fichiers HTML')
            ->addOption('locale', null, InputOption::VALUE_REQUIRED, 'fr ou en', 'fr')
            ->addOption('only', null, InputOption::VALUE_REQUIRED, 'Types séparés par des virgules');
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        [$to, $dir, $lang] = [$input->getOption('to'), $input->getOption('out'), $input->getOption('locale') === 'en' ? 'en' : 'fr'];
        $only = $input->getOption('only') ? explode(',', $input->getOption('only')) : [...self::ACCOUNT, ...self::NEWS];
        $failed = 0;
        foreach ($only as $kind) {
            $account = \in_array($kind, self::ACCOUNT, true);
            $mail = $account
                ? ['params' => ['%name%' => 'Lina'], 'screen' => 'home', 'hero' => null, 'blocks' => []]
                : $this->news->compose($kind, $lang, $this->sample($kind, $lang));
            $args = [$kind, $mail['params'], $kind === 'deleted' ? null : $this->sender->link($mail['screen']), $lang, $account ? null : $this->sender->link('home')];
            if ($dir) {
                @mkdir($dir, 0o777, true);
                file_put_contents("$dir/$kind-$lang.html", $this->sender->inlineHtml(...[...$args, $mail['hero'], $mail['blocks']]));
                $output->writeln("$dir/$kind-$lang.html");
            }
            if ($to) {
                $ok = $this->sender->send($to, ...[...$args, null, $mail['hero'], $mail['blocks'], $lang === 'fr' ? '[Aperçu] ' : '[Preview] ']);
                $failed += $ok ? 0 : 1;
                $output->writeln(($ok ? 'envoyé : ' : 'ÉCHEC : ').$kind);
                sleep(1);
            }
        }

        return $failed ? Command::FAILURE : Command::SUCCESS;
    }

    private function sample(string $kind, string $lang): array
    {
        $fr = $lang === 'fr';
        $orbit = ['id' => 'world1', 'name' => $fr ? 'Station Orbite' : 'Orbit Station', 'color' => '#5FD3FF'];
        $data = [
            'name' => 'Lina', 'avatar' => 'cat', 'streak' => 4, 'days' => [true, true, false, true, true, false, false], 'stats' => [9, 21],
            'world' => $orbit, 'done' => $kind === 'almost' ? 9 : 4, 'total' => 11,
            'mission' => ['slug' => 'w1-code', 'name' => $fr ? 'La porte à code' : 'The code door', 'concept' => $fr ? 'Variable' : 'Variable',
                'hint' => $fr ? 'Commence par ranger le premier chiffre dans une variable.' : 'Start by storing the first digit in a variable.',
                'hint2' => null, 'idea' => $fr ? ['Une variable, c\'est une boîte', 'Elle a un nom (son étiquette) et garde une valeur. Ton programme peut la relire plus tard, autant de fois qu\'il veut.'] : ['A variable is a box', 'It has a name (its label) and keeps a value. Your program can read it again later, as often as it likes.']],
            'stuck' => ['fails' => 4, 'reason' => 'wrongCode'],
            'rival' => 'Noé', 'duel' => 'EXEMPLE', 'versus' => $this->news->versusMap('EXEMPLE', 'heart', $lang),
            'expedition' => ['name' => $fr ? 'Le signal perdu' : 'The lost signal', 'story' => $fr ? 'Un vieux satellite répète le même message. Aide Bip à le capter.' : 'An old satellite keeps repeating the same message. Help Bip pick it up.',
                'objectives' => [['tag' => 'any', 'current' => 2, 'target' => 5], ['tag' => 'loop', 'current' => 1, 'target' => 3], ['tag' => 'daily', 'current' => 0, 'target' => 1]]],
        ];
        if ($kind === 'bug') {
            $data['bug'] = $this->bug->show($this->bug->of(new \DateTimeImmutable()));
        }
        if ($kind === 'news') {
            $text = $fr ? ['title' => '☄️ Les comètes débarquent !', 'body' => "Attention au-dessus de ta tête : des comètes tombent sur la Comète Cargo.\nHeureusement, Bip a un nouveau bloc : le bouclier. À toi de le lever au bon moment !", 'button' => 'Essayer le bouclier']
                : ['title' => '☄️ Comets are coming!', 'body' => "Watch out above: comets are falling on Comet Cargo.\nLuckily, Bip has a new block: the shield. Raise it at the right moment!", 'button' => 'Try the shield'];
            $data['post'] = ['texts' => [$lang => $text], 'hero' => 'news', 'screen' => 'map'];
        }
        if ($kind === 'welcome') {
            $data = ['done' => 0, 'total' => 8, 'world' => ['id' => 'tutorial', 'name' => $fr ? 'Tutoriel' : 'Tutorial', 'color' => '#B6F36B'],
                'mission' => ['slug' => 'tuto-pas', 'name' => $fr ? 'Le réveil de Bip' : 'Bip wakes up', 'concept' => $fr ? 'Séquence' : 'Sequence']] + $data;
        }
        if ($kind === 'world') {
            $data = ['next' => $orbit, 'done' => 0, 'world' => ['id' => 'tutorial', 'name' => $fr ? 'Tutoriel' : 'Tutorial', 'color' => '#B6F36B'],
                'mission' => ['slug' => 'w1-code', 'name' => $fr ? 'Bienvenue à bord' : 'Welcome aboard', 'concept' => $fr ? 'Boucle' : 'Loop']] + $data;
        }

        return $data;
    }
}
