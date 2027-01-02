import { beforeEach, describe, expect, it } from 'vitest';
import { personalRepository } from '$lib/services/personal/personalRepository';
import {
  beginLearningPath,
  initializeLearningPathProgress,
  learningPathProgress,
  setLearningPathStepComplete,
} from './learning-paths';
import { get } from 'svelte/store';

const pathId = 'understanding-bhagavad-gita';
const stepIds = ['self-knowledge', 'discernment', 'purpose-of-life'];

beforeEach(async () => {
  await personalRepository.clearAll();
  await initializeLearningPathProgress();
});

describe('private learning-path progress', () => {
  it('starts a path, advances through available steps, and reopens an unchecked step', async () => {
    const started = await beginLearningPath(pathId, stepIds);
    expect(started).toMatchObject({
      id: `path:${pathId}`,
      pathId,
      currentStep: 'self-knowledge',
      completedSteps: [],
      status: 'active',
    });

    const advanced = await setLearningPathStepComplete(pathId, 'self-knowledge', stepIds, true);
    expect(advanced).toMatchObject({ currentStep: 'discernment', completedSteps: ['self-knowledge'], status: 'active' });

    const completed = await setLearningPathStepComplete(pathId, 'discernment', stepIds, true);
    const finished = await setLearningPathStepComplete(pathId, 'purpose-of-life', stepIds, true);
    expect(finished).toMatchObject({
      currentStep: null,
      completedSteps: stepIds,
      status: 'completed',
    });
    expect(finished?.completedAt).toEqual(expect.any(Number));
    expect(completed?.currentStep).toBe('purpose-of-life');

    const reopened = await setLearningPathStepComplete(pathId, 'self-knowledge', stepIds, false);
    expect(reopened).toMatchObject({
      currentStep: 'self-knowledge',
      completedSteps: ['discernment', 'purpose-of-life'],
      status: 'active',
    });
    expect(get(learningPathProgress)).toEqual([reopened]);
    await expect(personalRepository.listLearningProgress()).resolves.toEqual([reopened]);
  });

  it('ignores invalid paths and steps that are not in the published step list', async () => {
    await expect(beginLearningPath('not a path', stepIds)).resolves.toBeNull();
    await expect(beginLearningPath(pathId, [])).resolves.toBeNull();
    await expect(setLearningPathStepComplete(pathId, 'not-a-published-step', stepIds, true)).resolves.toBeNull();
  });
});
