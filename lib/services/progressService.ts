import type Database from 'better-sqlite3';
import { localized } from '../i18n/localizedText';
import type { CefrLevel, Track } from '../types';
import { NEVER_REVIEWED_SQL, type Exercise, type ExerciseType, type Skill } from '../curriculum/types';
import { unsortedMilestoneId } from '../curriculum-admin/unsortedBucket';
import { lessonStatus } from '../tutoring/completion';
import { toExerciseView } from '../tutoring/exerciseView';
import { isAtOrBelow, LEVELS, levelIndex } from '../tutoring/levels';
import type { CurriculumTree, DailyQueue, LessonView } from '../tutoring/progressTypes';
import { computeBranchLayout } from '../tutoring/branchLayout';
import { remainingReviews, selectDueItems } from '../tutoring/queue';
import { isAiAvailable } from './aiService';
import { createContentText } from './contentText';
import { createCurriculumService } from './curriculumService';
import { lessonLock, loadDoneState, loadLevelGating, loadPrerequisites, type DoneState } from './levelGating';
import { createProfileService } from './profileService';
import { testOutStatusFor } from './testOutStatus';
import { resolveAudioGate, type AudioAvailabilityDeps } from '../audio/audioAvailability';
import { loadExamNode } from '../levelExam/examNode';

export interface ProgressDeps {
  // Task 5: the signed-in user; their profile, AI key and (Task 6) lesson rows.
  userId: string;
  // Listening availability (S7): tests inject fakes for the speech service and the audio cache.
  audio?: AudioAvailabilityDeps;
}

interface VisibleLessonRow {
  id: string;
  title: string;
  skill: Skill;
  milestone_id: string;
}

interface DueRow {
  id: string;
  lesson_id: string;
  track: Track | null;
  type: ExerciseType;
  content: string;
  lesson_title: string;
  next_due_at: string;
}

const isDone = (state: DoneState, id: string) => state.completed.has(id) || state.coveredVia.has(id);

export function createProgressService(db: Database.Database, deps: ProgressDeps) {
  const { userId } = deps;
  const profiles = createProfileService(db, { userId: deps.userId });
  const curriculum = createCurriculumService(db);
  const text = createContentText(db);

    // The student-visible lessons of a track+level, in tree order. The Unsorted bucket is admin-only.
  function visibleLessons(track: Track, level: CefrLevel): VisibleLessonRow[] {
    return db
      .prepare(
        `SELECT l.id, l.title, l.skill, p.milestone_id
         FROM milestones m
         JOIN lesson_placements p ON p.milestone_id = m.id
         JOIN lessons l ON l.id = p.lesson_id
         WHERE m.track = ? AND m.level = ? AND m.id != ?
         ORDER BY m.difficulty_rank, m.id, l.title, l.id`
      )
      .all(track, level, unsortedMilestoneId(track, level)) as VisibleLessonRow[];
  }

  function getTree(): CurriculumTree {
    const { activeTrack: track, activeLevel: level, uiLanguage: language } = profiles.getProfile();
    const gating = loadLevelGating(db, userId, track, level);
    const info = new Map(visibleLessons(track, level).map((row) => [row.id, row]));
    const attempted = new Set(
      (db.prepare('SELECT DISTINCT lesson_id FROM lesson_attempts WHERE user_id = ?').all(userId) as { lesson_id: string }[]).map(
        (r) => r.lesson_id
      )
    );
    const now = new Date();
    const statusOpts = { now, aiAvailable: isAiAvailable(db, deps.userId), audioCached: deps.audio?.cached };

    return {
      track,
      level,
      milestones: gating.milestones.map((milestone) => {
        const ids = milestone.lessonIds;
        const edges = ids.flatMap((id) =>
          gating
            .prerequisitesOf(id)
            .filter((p) => ids.includes(p.id))
            .map((p) => ({ from: p.id, to: id }))
        );
        const layout = new Map(computeBranchLayout(ids, edges, { flatOnCycle: true }).map((n) => [n.id, n]));
        return {
          id: milestone.id,
          title: text.milestoneTitle(milestone.id, language),
          description: text.milestoneDescription(milestone.id, language),
          rank: milestone.rank,
          state: gating.states.get(milestone.id)!,
          edges,
          testOut: testOutStatusFor(db, userId, gating, milestone.id, statusOpts),
          lessons: ids.map((id) => {
            const row = info.get(id)!;
            const at = layout.get(id)!;
            return {
              id,
              title: text.lessonTitle(id, language),
              skill: row.skill,
              status: lessonStatus({
                completed: gating.done.completed.has(id),
                covered: gating.done.coveredVia.has(id),
                attempted: attempted.has(id),
              }),
              coveredVia: gating.done.coveredVia.get(id) ?? null,
              locked: gating.isLessonLocked(id),
              earlierPrerequisites: gating
                .prerequisitesOf(id)
                .filter((p) => {
                  const home = gating.milestoneOf(p.id);
                  return home !== undefined && home.id !== milestone.id;
                })
                .map((p) => ({ ...p, title: text.lessonTitle(p.id, language), done: gating.isDone(p.id) })),
              branch: at.branch,
              column: at.column,
              row: at.row,
            };
          }),
        };
      }),
      exam: loadExamNode(db, deps.userId, track, level, now, gating),
    };
  }

  // Spec: Level Unlocking. A level with no visible lessons never counts as finished.
  function isLevelFinished(track: Track, level: CefrLevel): boolean {
    const lessons = visibleLessons(track, level);
    if (lessons.length === 0) return false;
    const done = loadDoneState(db, userId);
    return lessons.every((lesson) => isDone(done, lesson.id));
  }

  function isCompleted(lessonId: string): boolean {
    return !!db.prepare('SELECT 1 FROM lesson_completions WHERE user_id = ? AND lesson_id = ?').get(userId, lessonId);
  }

  // Exercises of the lesson with at least one correct or almost attempt, in exercise order.
  function passedExerciseIds(lessonId: string): string[] {
    const rows = db
      .prepare(
        `SELECT e.id FROM exercises e
         WHERE e.lesson_id = ?
           AND EXISTS (SELECT 1 FROM lesson_attempts a WHERE a.user_id = ? AND a.exercise_id = e.id AND a.result IN ('correct', 'almost'))
         ORDER BY e.rowid`
      )
      .all(lessonId, userId) as { id: string }[];
    return rows.map((r) => r.id);
  }

  // Spec: availability rules. The lesson's exercises that can be served now (listening exercises
  // need cached audio or a running speech service), and the gate used to build their views.
  async function availableExercises(lesson: { id: string; track: Track }) {
    const all = curriculum.getExercises(lesson.id, lesson.track);
    const gate = await resolveAudioGate(db, all, deps.audio);
    return { all, available: all.filter((e) => gate.usable(e.type, e.content)), gate };
  }

  async function getLessonView(lessonId: string): Promise<LessonView | null> {
    const lesson = curriculum.getLesson(lessonId, 'generic'); // getLesson ignores its track argument
    if (!lesson) return null;
    const { highestUnlockedLevel, uiLanguage: language } = profiles.getProfile();
    if (!isAtOrBelow(lesson.sourceLevel, highestUnlockedLevel)) {
      return {
        locked: 'level' as const,
        id: lesson.id,
        title: text.lessonTitle(lesson.id, language),
        level: lesson.sourceLevel,
        unlocksAfter: LEVELS[levelIndex(lesson.sourceLevel) - 1],
      };
    }
    const lock = lessonLock(db, userId, lesson.id);
    if (lock.locked) {
      return {
        locked: 'lesson',
        id: lesson.id,
        title: text.lessonTitle(lesson.id, language),
        level: lesson.sourceLevel,
        reason: lock.reason,
        milestone: { id: lock.milestone.id, title: text.milestoneTitle(lock.milestone.id, language) },
        missingPrerequisites: lock.missingPrerequisites.map((p) => ({ ...p, title: text.lessonTitle(p.id, language) })),
      };
    }
    const done = loadDoneState(db, userId);
    const unsortedStmt = db.prepare(
      `SELECT 1 FROM lesson_placements p JOIN milestones m ON m.id = p.milestone_id
       WHERE p.lesson_id = ? AND m.difficulty_rank IS NULL`
    );
    const inUnsorted = (id: string) => !!unsortedStmt.get(id);
    const { all, available, gate } = await availableExercises(lesson);
    return {
      locked: false,
      id: lesson.id,
      title: localized(lesson.title, lesson.titleDe),
      track: lesson.track,
      level: lesson.sourceLevel,
      skill: lesson.skill,
      explanation: lesson.explanation ? localized(lesson.explanation, lesson.explanationDe) : null,
      examples: lesson.examples ? lesson.examples.map((example, i) => localized(example, lesson.examplesDe?.[i])) : null,
      exercises: available.map((e) => toExerciseView(e, gate.playable)),
      unavailableAudio: all.length - available.length,
      passedExerciseIds: passedExerciseIds(lesson.id),
      completed: done.completed.has(lesson.id),
      // Prerequisites placed in Unsorted are ignored by gating, so the view doesn't list them either.
      prerequisites: (loadPrerequisites(db).get(lesson.id) ?? [])
        .filter((p) => !inUnsorted(p.id))
        .map((p) => ({ ...p, title: text.lessonTitle(p.id, language), done: isDone(done, p.id) })),
    };
  }

  // Spec: Pages and Navigation, `/queue`. Reviews follow what was learned, not where it's
  // filed, so lessons an admin moved into Unsorted still count.
  // S9: a due listening review whose audio can't be played right now is skipped (it stays due).
  async function getDailyQueue(today: string): Promise<DailyQueue> {
    const { activeTrack: track, activeLevel: level, dailyReviewCap: cap, uiLanguage: language } = profiles.getProfile();
    const answeredToday = (
      db.prepare(`SELECT COUNT(*) AS n FROM lesson_attempts WHERE user_id = ? AND source = 'queue' AND answered_on = ?`).get(userId, today) as {
        n: number;
      }
    ).n;
    const rows = db
      .prepare(
        `SELECT e.id, e.lesson_id, e.track, e.type, e.content, l.title AS lesson_title, st.next_due_at
         FROM exercise_srs_state st
         JOIN exercises e ON e.id = st.exercise_id
         JOIN lessons l ON l.id = e.lesson_id
         JOIN lesson_placements p ON p.lesson_id = l.id
         JOIN milestones m ON m.id = p.milestone_id
         WHERE st.user_id = ? AND m.track = ? AND m.level = ? AND st.next_due_at <= ?
           AND NOT (e.type = 'flashcard' AND l.skill = 'vocabulary') -- B1: those live in the vocabulary deck
           AND e.type NOT IN ${NEVER_REVIEWED_SQL} -- a letter task or a spoken response never enters review
           AND NOT EXISTS (
             SELECT 1 FROM lesson_attempts a WHERE a.user_id = st.user_id AND a.exercise_id = e.id AND a.source = 'queue' AND a.answered_on = ?
           )
         ORDER BY st.next_due_at, COALESCE(m.difficulty_rank, 1000000), m.id, e.rowid`
      )
      .all(userId, track, level, today, today) as DueRow[];
    const parsed = rows.map((row) => ({ ...row, parsedContent: JSON.parse(row.content) as unknown }));
    const gate = await resolveAudioGate(
      db,
      parsed.map((r) => ({ type: r.type, content: r.parsedContent })),
      deps.audio
    );
    const due = selectDueItems(
      parsed.filter((r) => gate.usable(r.type, r.parsedContent)).map((row) => ({ ...row, exerciseId: row.id, nextDueAt: row.next_due_at })),
      today,
      remainingReviews(cap, answeredToday)
    );

    const gating = loadLevelGating(db, userId, track, level);
    const suggestedId = gating.lessonsInTreeOrder().find((id) => !gating.isDone(id) && !gating.isLessonLocked(id));
    const suggested = suggestedId
      ? (db.prepare('SELECT id, title FROM lessons WHERE id = ?').get(suggestedId) as { id: string; title: string })
      : undefined;

    return {
      track,
      level,
      cap,
      answeredToday,
      items: due.map((row) => ({
        lessonId: row.lesson_id,
        lessonTitle: text.lessonTitle(row.lesson_id, language),
        exercise: toExerciseView({
          id: row.id,
          lessonId: row.lesson_id,
          track: row.track,
          type: row.type,
          content: row.parsedContent as Exercise['content'],
        }, gate.playable),
      })),
      suggestedLesson: suggested ? { id: suggested.id, title: text.lessonTitle(suggested.id, language) } : null,
    };
  }

  return { getTree, getLessonView, availableExercises, isLevelFinished, isCompleted, passedExerciseIds, getDailyQueue };
}

export type ProgressService = ReturnType<typeof createProgressService>;
