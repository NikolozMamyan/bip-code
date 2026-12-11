<?php

// Point d'entrée de l'API dans la racine web : charge le Symfony du dépôt (chemin écrit par deploy.sh).
use App\Kernel;

require_once '__API_DIR__/vendor/autoload_runtime.php';

return static function (array $context) {
    return new Kernel($context['APP_ENV'], (bool) $context['APP_DEBUG']);
};
