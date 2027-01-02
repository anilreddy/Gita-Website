import { writable } from 'svelte/store';
import { personalRepository, type LearningPathProgress } from '$lib/services/personal/personalRepository';
import { recordPersonalEntityViewed } from '$lib/stores/reading-progress';

export const learningPathProgress = writable<LearningPathProgress[]>([]);
export const learningPathStorageAvailable = writable(true);

let initialized = false;

export async function initializeLearningPathProgress(): Promise<void> {
  try {
    learningPathProgress.set(await personalRepository.listLearningProgress());
    learningPathStorageAvailable.set(true);
    initialized = true;
  } catch {
    learningPathStorageAvailable.set(false);
  }
}

export async function beginLearningPath(pathId: string, availableStepIds: string[]): Promise<LearningPathProgress | null> {
  if (!isPathId(pathId) || availableStepIds.length === 0) return null;
  try {
    const records = await loadProgress();
    const existing = records.find((item) => item.pathId === pathId);
    const now = Date.now();
    const validSteps = uniqueStrings(availableStepIds);
    const completedSteps = (existing?.completedSteps ?? []).filter((step) => validSteps.includes(step));
    const nextStep = validSteps.find((step) => !completedSteps.includes(step)) ?? null;
    const isComplete = validSteps.length > 0 && completedSteps.length === validSteps.length;
    const progress: LearningPathProgress = {
      id: `path:${pathId}`,
      pathId,
      currentStep: nextStep,
      completedSteps,
      status: isComplete ? 'completed' : 'active',
      startedAt: existing?.startedAt ?? now,
      updatedAt: now,
      ...(isComplete ? { completedAt: existing?.completedAt ?? now } : {}),
    };
    await personalRepository.putLearningProgress(progress);
    await recordPathViewed(pathId);
    updateProgress(progress);
    learningPathStorageAvailable.set(true);
    return progress;
  } catch {
    learningPathStorageAvailable.set(false);
    return null;
  }
}

export async function setLearningPathStepComplete(
  pathId: string,
  stepId: string,
  availableStepIds: string[],
  complete: boolean,
): Promise<LearningPathProgress | null> {
  const steps = uniqueStrings(availableStepIds);
  if (!isPathId(pathId) || !isPathId(stepId) || !steps.includes(stepId)) return null;
  try {
    const records = await loadProgress();
    const existing = records.find((item) => item.pathId === pathId);
    const now = Date.now();
    const completed = new Set(existing?.completedSteps ?? []);
    if (complete) completed.add(stepId);
    else completed.delete(stepId);
    const completedSteps = [...completed].filter((step) => steps.includes(step));
    const isComplete = steps.length > 0 && steps.every((step) => completed.has(step));
    const progress: LearningPathProgress = {
      id: `path:${pathId}`,
      pathId,
      currentStep: steps.find((step) => !completed.has(step)) ?? null,
      completedSteps,
      status: isComplete ? 'completed' : 'active',
      startedAt: existing?.startedAt ?? now,
      updatedAt: now,
      ...(isComplete ? { completedAt: now } : {}),
    };
    await personalRepository.putLearningProgress(progress);
    await recordPathViewed(pathId);
    updateProgress(progress);
    learningPathStorageAvailable.set(true);
    return progress;
  } catch {
    learningPathStorageAvailable.set(false);
    return null;
  }
}

export async function clearLearningPathProgress(): Promise<void> {
  try {
    await personalRepository.clearLearningProgress();
    learningPathProgress.set([]);
    learningPathStorageAvailable.set(true);
  } catch {
    learningPathStorageAvailable.set(false);
    throw new Error('Learning-path progress could not be cleared.');
  }
}

function readCurrent(): LearningPathProgress[] {
  let records: LearningPathProgress[] = [];
  learningPathProgress.subscribe((value) => { records = value; })();
  return records;
}

async function loadProgress(): Promise<LearningPathProgress[]> {
  if (initialized) return readCurrent();
  const records = await personalRepository.listLearningProgress();
  learningPathProgress.set(records);
  initialized = true;
  return records;
}

function updateProgress(item: LearningPathProgress): void {
  let records: LearningPathProgress[] = [];
  learningPathProgress.subscribe((value) => { records = value; })();
  learningPathProgress.set([...records.filter((entry) => entry.pathId !== item.pathId), item]);
  initialized = true;
}

async function recordPathViewed(pathId: string): Promise<void> {
  await recordPersonalEntityViewed('learning_path', pathId);
}

function isPathId(value: string): boolean {
  return typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values.filter((value) => typeof value === 'string' && isPathId(value)))];
}
