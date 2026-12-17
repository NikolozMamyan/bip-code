<?php

namespace App\Service;

use App\Entity\Classroom;
use App\Entity\ClassStudent;
use App\Entity\ClassTeacher;
use App\Entity\School;
use App\Entity\SchoolTeacher;
use App\Entity\User;
use App\Exception\ApiException;
use App\Repository\PuzzleRepository;
use App\Repository\UserRepository;
use Doctrine\ORM\EntityManagerInterface;

/**
 * Classes. Cloisonnement : un enseignant ne voit que les classes qu'il a créées ou qu'un collègue partage avec lui, et seulement tant qu'il fait partie de l'établissement ;
 * un élève ne voit que les missions demandées, jamais les autres élèves.
 */
final class SchoolService
{
    private const MAX_CLASSES = 30;
    private const MAX_ASSIGNMENTS = 30;
    private const MAX_CO_TEACHERS = 5;

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly UserRepository $users,
    ) {}

    /** Ce que le joueur peut faire : établissements où il enseigne, classes où il est élève. */
    public function overview(User $me): array
    {
        $teaches = $this->em->getRepository(SchoolTeacher::class)->findBy(['user' => $me]);
        $classes = [
            ...$this->em->getRepository(Classroom::class)->findBy(['teacher' => $me], ['id' => 'DESC']),
            ...array_map(static fn (ClassTeacher $t) => $t->getClassroom(), $this->em->getRepository(ClassTeacher::class)->findBy(['user' => $me], ['id' => 'DESC'])),
        ];

        return [
            'schools' => array_map(fn (SchoolTeacher $t) => $this->school($t->getSchool()), $teaches),
            'teaching' => array_values(array_map(fn (Classroom $c) => [
                'code' => $c->getCode(), 'name' => $c->getName(), 'school' => $c->getSchool()->getName(),
                'students' => $this->em->getRepository(ClassStudent::class)->count(['classroom' => $c]),
            ], array_filter($classes, fn (Classroom $c) => $this->teaches($c->getSchool(), $me)))),
            'learning' => array_map(fn (ClassStudent $s) => [
                'code' => $s->getClassroom()->getCode(), 'name' => $s->getClassroom()->getName(), 'alias' => $s->getAlias(),
                'assignments' => array_map(fn (string $slug) => ['level' => $slug, 'stars' => $this->stars($me, $slug)], $s->getClassroom()->getAssignments()),
            ], $this->em->getRepository(ClassStudent::class)->findBy(['user' => $me])),
        ];
    }

    public function createClass(User $me, int $schoolId, string $name): Classroom
    {
        $school = $this->em->find(School::class, $schoolId);
        if ($school === null || !$this->teaches($school, $me)) {
            throw $this->gone();
        }
        $this->requireOpen($school);
        if ($this->em->getRepository(Classroom::class)->count(['teacher' => $me]) >= self::MAX_CLASSES) {
            throw new ApiException(409, 'class_full', 'error.class_full');
        }
        $class = new Classroom($school, $me, $name, PuzzleRepository::newCode(8));
        $this->em->persist($class);
        $this->em->flush();

        return $class;
    }

    /** Classe créée ou partagée avec cet enseignant, sinon « introuvable » : l'existence d'une autre classe ne se devine pas. */
    public function owned(User $me, string $code): Classroom
    {
        $class = $this->byCode($code);

        return $class !== null && $this->leads($class, $me) && $this->teaches($class->getSchool(), $me) ? $class : throw $this->gone();
    }

    /** Collègue du même établissement, désigné par son code ami. Seule la personne qui a créé la classe compose l'équipe. */
    public function shareClass(User $me, Classroom $class, string $code): void
    {
        $this->requireOpen($class->getSchool());
        $user = $this->users->findOneBy(['inviteCode' => strtoupper(trim($code))]);
        if ($class->getTeacher() !== $me || $user === null || !$this->teaches($class->getSchool(), $user)) {
            throw new ApiException(404, 'colleague_not_found', 'error.colleague_not_found');
        }
        if ($this->leads($class, $user)) {
            return;
        }
        if ($this->em->getRepository(ClassTeacher::class)->count(['classroom' => $class]) >= self::MAX_CO_TEACHERS) {
            throw new ApiException(409, 'class_teachers_full', 'error.class_teachers_full');
        }
        if ($seat = $this->seat($class, $user)) {
            $this->em->remove($seat);
        }
        $this->em->persist(new ClassTeacher($class, $user));
        $this->em->flush();
    }

    /** Retirer un collègue (créateur de la classe) ou quitter l'équipe soi-même. */
    public function unshareClass(User $me, Classroom $class, int $id): void
    {
        $t = $this->em->getRepository(ClassTeacher::class)->findOneBy(['id' => $id, 'classroom' => $class]);
        if ($t === null || ($class->getTeacher() !== $me && $t->getUser() !== $me)) {
            throw $this->gone();
        }
        $this->em->remove($t);
        $this->em->flush();
    }

    public function join(User $me, string $code, string $alias): void
    {
        $class = $this->byCode($code);
        if ($class === null || $this->leads($class, $me)) {
            throw $this->gone();
        }
        $school = $class->getSchool();
        $this->requireOpen($school);
        $this->em->wrapInTransaction(function () use ($class, $school, $me, $alias): void {
            $db = $this->em->getConnection();
            // Deux élèves ne prennent pas la dernière place en même temps
            $db->fetchOne('SELECT id FROM school WHERE id = ? FOR UPDATE', [$school->getId()]);
            $students = array_map('intval', $db->fetchFirstColumn('SELECT DISTINCT s.user_id FROM class_student s JOIN classroom c ON c.id = s.classroom_id WHERE c.school_id = ?', [$school->getId()]));
            if (!\in_array($me->getId(), $students, true) && \count($students) >= $school->getSeats()) {
                throw new ApiException(409, 'class_full', 'error.class_full');
            }
            if ($this->seat($class, $me) === null) {
                $this->em->persist(new ClassStudent($class, $me, $alias));
            }
        });
    }

    public function leave(User $me, string $code): void
    {
        $class = $this->byCode($code);
        $this->em->remove(($class ? $this->seat($class, $me) : null) ?? throw $this->gone());
        $this->em->flush();
    }

    public function removeStudent(Classroom $class, int $id): void
    {
        $this->em->remove($this->em->getRepository(ClassStudent::class)->findOneBy(['id' => $id, 'classroom' => $class]) ?? throw $this->gone());
        $this->em->flush();
    }

    public function assign(Classroom $class, mixed $slugs): void
    {
        $this->requireOpen($class->getSchool());
        $known = $this->em->getConnection()->fetchFirstColumn('SELECT slug FROM level');
        if (!\is_array($slugs) || \count($slugs) > self::MAX_ASSIGNMENTS || array_filter($slugs, static fn ($s) => !\in_array($s, $known, true))) {
            throw new ApiException(422, 'validation_failed', 'error.validation_failed');
        }
        $class->setAssignments(array_values(array_unique($slugs)));
        $this->em->flush();
    }

    /** Suivi d'une classe : avancement des élèves sous leur surnom de classe, sans leur compte ni leurs programmes. */
    public function report(Classroom $class, User $me): array
    {
        $db = $this->em->getConnection();
        $rows = $db->fetchAllAssociative(<<<'SQL'
            SELECT s.id, s.alias,
                   (SELECT COUNT(*) FROM level_progress p WHERE p.user_id = s.user_id) AS levels,
                   (SELECT COALESCE(SUM(p.stars), 0) FROM level_progress p WHERE p.user_id = s.user_id) AS stars,
                   (SELECT MAX(a.day) FROM player_activity a WHERE a.user_id = s.user_id) AS last_day
            FROM class_student s WHERE s.classroom_id = ? ORDER BY s.alias, s.id
            SQL, [$class->getId()]);
        $done = [];
        foreach ($db->fetchAllAssociative('SELECT s.id, l.slug, p.stars FROM class_student s JOIN level_progress p ON p.user_id = s.user_id JOIN level l ON l.id = p.level_id WHERE s.classroom_id = ?', [$class->getId()]) as $r) {
            $done[$r['id']][$r['slug']] = (int) $r['stars'];
        }

        return [
            'code' => $class->getCode(), 'name' => $class->getName(), 'school' => $class->getSchool()->getName(), 'open' => $class->getSchool()->isOpen(),
            'mine' => $class->getTeacher() === $me,
            'teacher' => $class->getTeacher()->getDisplayName(),
            'colleagues' => array_map(static fn (ClassTeacher $t) => ['id' => $t->getId(), 'name' => $t->getUser()->getDisplayName(), 'me' => $t->getUser() === $me], $this->em->getRepository(ClassTeacher::class)->findBy(['classroom' => $class], ['id' => 'ASC'])),
            'assignments' => $class->getAssignments(),
            'students' => array_map(static fn (array $r) => [
                'id' => (int) $r['id'], 'alias' => $r['alias'], 'levels' => (int) $r['levels'], 'stars' => (int) $r['stars'], 'lastDay' => $r['last_day'],
                'assigned' => array_map(static fn (string $slug) => $done[$r['id']][$slug] ?? null, $class->getAssignments()),
            ], $rows),
        ];
    }

    /* ---------- Admin ---------- */

    public function schools(): array
    {
        return array_map($this->school(...), $this->em->getRepository(School::class)->findBy([], ['id' => 'DESC']));
    }

    public function saveSchool(?int $id, string $name, int $seats, ?\DateTimeImmutable $endsAt): School
    {
        $school = $id === null ? new School($name) : ($this->em->find(School::class, $id) ?? throw $this->gone());
        $school->update($name, $seats, $endsAt);
        $this->em->persist($school);
        $this->em->flush();

        return $school;
    }

    /** L'enseignant est un compte inscrit, désigné par son code ami. */
    public function addTeacher(int $schoolId, string $code): void
    {
        $school = $this->em->find(School::class, $schoolId) ?? throw $this->gone();
        $user = $this->users->findOneBy(['inviteCode' => strtoupper(trim($code))]);
        if ($user === null || $user->isGuest()) {
            throw new ApiException(404, 'teacher_not_found', 'error.teacher_not_found');
        }
        if (!$this->teaches($school, $user)) {
            $this->em->persist(new SchoolTeacher($school, $user));
            $this->em->flush();
        }
    }

    private function school(School $s): array
    {
        $db = $this->em->getConnection();

        return [
            'id' => $s->getId(), 'name' => $s->getName(), 'seats' => $s->getSeats(), 'endsAt' => $s->getEndsAt()?->format('Y-m-d'), 'open' => $s->isOpen(),
            'used' => (int) $db->fetchOne('SELECT COUNT(DISTINCT s.user_id) FROM class_student s JOIN classroom c ON c.id = s.classroom_id WHERE c.school_id = ?', [$s->getId()]),
            'teachers' => (int) $db->fetchOne('SELECT COUNT(*) FROM school_teacher WHERE school_id = ?', [$s->getId()]),
        ];
    }

    private function byCode(string $code): ?Classroom
    {
        return $this->em->getRepository(Classroom::class)->findOneBy(['code' => strtoupper(trim($code))]);
    }

    private function seat(Classroom $class, User $user): ?ClassStudent
    {
        return $this->em->getRepository(ClassStudent::class)->findOneBy(['classroom' => $class, 'user' => $user]);
    }

    private function leads(Classroom $class, User $user): bool
    {
        return $class->getTeacher() === $user || $this->em->getRepository(ClassTeacher::class)->count(['classroom' => $class, 'user' => $user]) > 0;
    }

    private function teaches(School $school, User $user): bool
    {
        return $this->em->getRepository(SchoolTeacher::class)->count(['school' => $school, 'user' => $user]) > 0;
    }

    private function stars(User $user, string $slug): ?int
    {
        $n = $this->em->getConnection()->fetchOne('SELECT p.stars FROM level_progress p JOIN level l ON l.id = p.level_id WHERE p.user_id = ? AND l.slug = ?', [$user->getId(), $slug]);

        return $n === false ? null : (int) $n;
    }

    private function requireOpen(School $school): void
    {
        if (!$school->isOpen()) {
            throw new ApiException(403, 'license_ended', 'error.license_ended');
        }
    }

    private function gone(): ApiException
    {
        return new ApiException(404, 'class_gone', 'error.class_gone');
    }
}
