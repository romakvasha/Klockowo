import { describe, expect, it } from 'vitest';
import { ACCESSORY_WORLDS, MASCOT_STATES } from './poses';
import { taskPoseUrls } from './preloadPoses';

describe('taskPoseUrls', () => {
  it('усі пози провідника в завданні, без повторів; у світі — з його аксесуаром', () => {
    const plain = taskPoseUrls(null);
    expect(new Set(plain).size).toBe(plain.length);
    // idle і talking — одна картинка, решта станів — своя
    expect(plain).toHaveLength(MASCOT_STATES.length - 1);
    for (const world of ACCESSORY_WORLDS) {
      const urls = taskPoseUrls(world);
      expect(urls.filter((u) => u.includes(`${world}-idle`)), world).toHaveLength(1);
      expect(urls.filter((u) => u.includes(`${world}-happy`)), world).toHaveLength(1);
    }
  });
});
