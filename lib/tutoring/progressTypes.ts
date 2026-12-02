import type { CefrLevel, Track } from '../types';
import type { LocalizedText } from '../i18n/localizedText';
import type { Skill } from '../curriculum/types';
import type { LessonStatus } from './completion';
import type { ExerciseView } from './exerciseView';
import type { MilestoneState } from './gating';
import type { TestOutStatus } from './testOutViews';
import type { ExamNodeState } from '../levelExam/rules';

export interface TreeLesson {
  id: string;
  title: string;
  skill: Skill;
  status: LessonStatus;
  coveredVia: Track | null;
  locked: boolean;
  // prerequisites that sit in a lower-rank milestone: shown as "builds on" chips
  earlierPrerequisites: { id: string; title: string; done: boolean }[];
  branch: number;
  column: number;
  row: number;
}

export interface TreeMilestone {
  id: string;
  title: string;
  description: string | null;
  rank: number;
  state: MilestoneState;
  lessons: TreeLesson[];
  // prerequisite → dependent, inside this milestone
  edges: { from: string; to: string }[];
  testOut: TestOutStatus;
}

export interface CurriculumTree {
  track: Track;
  level: CefrLevel;
  milestones: TreeMilestone[];
  // Spec: the level's formal exam, shown after the last milestone (S20).
  exam: ExamNodeState;
}

export type LessonView =
  | { locked: 'level'; id: string; title: string; level: CefrLevel; unlocksAfter: CefrLevel }
  | {
      locked: 'lesson';
      id: string;
      title: string;
      level: CefrLevel;
      reason: 'milestone' | 'prerequisites';
      milestone: { id: string; title: string };
      missingPrerequisites: { id: string; title: string }[];
    }
  | {
      locked: false;
      id: string;
      title: LocalizedText;
      track: Track;
      level: CefrLevel;
      skill: Skill;
      explanation: LocalizedText | null;
      examples: LocalizedText[] | null;
      // Spec: listening exercises whose audio can't be played right now are left out and counted here.
      exercises: ExerciseView[];
      unavailableAudio: number;
      passedExerciseIds: string[];
      completed: boolean;
      prerequisites: { id: string; title: string; done: boolean }[];
    };

export interface QueueItem {
  lessonId: string;
  lessonTitle: string;
  exercise: ExerciseView;
}

export interface DailyQueue {
  track: Track;
  level: CefrLevel;
  cap: number;
  answeredToday: number;
  items: QueueItem[];
  suggestedLesson: { id: string; title: string } | null;
}
