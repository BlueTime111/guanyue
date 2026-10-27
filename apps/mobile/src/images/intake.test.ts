import { IMAGE_ADD_FAILED, PLACEHOLDER_WITHIN_MS, createImageIntake, type IntakeAsset } from '@/images/intake';
import type { DraftImage } from '@/image';

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  let reject: (error: unknown) => void = () => {};
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const assets: IntakeAsset[] = [
  { uri: 'file:///a.jpg', width: 4000, height: 3000 },
  { uri: 'file:///b.jpg', width: 3000, height: 4000 },
  { uri: 'file:///c.jpg', width: 1000, height: 1000 },
];

describe('选图占位', () => {
  it('picker 返回后 300ms 内先放占位格，存储还没完成', async () => {
    const gate = deferred<DraftImage>();
    const intake = createImageIntake({
      store: () => gate.promise,
      removeFiles: async () => {},
      now: () => 1_000,
      id: () => 'slot-1',
    });
    const placed = intake.accept([assets[0]!], 1_000);
    expect(placed.elapsed).toBeLessThan(PLACEHOLDER_WITHIN_MS);
    expect(intake.slots()).toEqual([{ id: 'slot-1', phase: 'pending' }]);
    expect(intake.hasPending()).toBe(true);
    gate.resolve({ path: 'images/tmp/a.jpg', width: 1920, height: 1440 });
    await intake.waitIdle();
    expect(intake.slots()).toEqual([{ id: 'slot-1', phase: 'ready', image: { path: 'images/tmp/a.jpg', width: 1920, height: 1440 } }]);
  });

  it('完成时按选图顺序替换，慢的那张也不会插队', async () => {
    const gates = [deferred<DraftImage>(), deferred<DraftImage>(), deferred<DraftImage>()];
    let cursor = 0;
    const intake = createImageIntake({
      store: () => {
        const gate = gates[cursor];
        cursor += 1;
        return gate!.promise;
      },
      removeFiles: async () => {},
      id: (() => {
        let n = 0;
        return () => `s${n++}`;
      })(),
    });
    intake.accept(assets, 0);
    gates[1]!.resolve({ path: 'images/tmp/b.jpg', width: 2, height: 2 });
    gates[2]!.resolve({ path: 'images/tmp/c.jpg', width: 3, height: 3 });
    await Promise.resolve();
    gates[0]!.resolve({ path: 'images/tmp/a.jpg', width: 1, height: 1 });
    await intake.waitIdle();
    expect(intake.readyImages().map((image) => image.path)).toEqual(['images/tmp/a.jpg', 'images/tmp/b.jpg', 'images/tmp/c.jpg']);
  });

  it('失败后拿掉占位格，并提示换一张', async () => {
    const failed: string[] = [];
    const gate = deferred<DraftImage>();
    const intake = createImageIntake({
      store: () => gate.promise,
      removeFiles: async () => {},
      onFailed: (message) => failed.push(message),
      id: () => 'bad',
    });
    intake.seed([{ path: 'images/e/keep.jpg', width: 8, height: 8 }]);
    intake.accept([assets[0]!], 0);
    expect(intake.slots()).toHaveLength(2);
    gate.reject(new Error('read'));
    await intake.waitIdle();
    expect(intake.readyImages().map((image) => image.path)).toEqual(['images/e/keep.jpg']);
    expect(failed).toEqual([IMAGE_ADD_FAILED]);
    expect(IMAGE_ADD_FAILED).toBe('这张图没能添加，换一张试试');
  });

  it('占位格算进 3 张上限', () => {
    const intake = createImageIntake({
      store: () => new Promise(() => {}),
      removeFiles: async () => {},
      id: (() => {
        let n = 0;
        return () => `p${n++}`;
      })(),
    });
    intake.seed([
      { path: 'images/e/1.jpg', width: 1, height: 1 },
      { path: 'images/e/2.jpg', width: 1, height: 1 },
    ]);
    const placed = intake.accept([assets[0]!, assets[1]!], 0);
    expect(placed.overflow).toBe(true);
    expect(intake.slots()).toHaveLength(3);
    expect(intake.slots()[2]).toMatchObject({ phase: 'pending' });
  });

  function intakeWithTwoPending() {
    const gates = [deferred<DraftImage>(), deferred<DraftImage>()];
    let cursor = 0;
    const failed: string[] = [];
    const intake = createImageIntake({
      store: () => {
        const gate = gates[cursor];
        cursor += 1;
        return gate!.promise;
      },
      removeFiles: async () => {},
      onFailed: (message) => failed.push(message),
      id: (() => {
        let n = 0;
        return () => `s${n++}`;
      })(),
    });
    intake.seed([{ path: 'images/e/keep.jpg', width: 8, height: 8 }]);
    intake.accept([assets[0]!, assets[1]!], 0);
    return { gates, failed, intake };
  }

  it('保存等待期间有一张失败就不写库', async () => {
    const { gates, intake } = intakeWithTwoPending();
    const commits: DraftImage[][] = [];
    const lock = { current: false };
    const saving = intake.saveReady(lock, async (images) => {
      commits.push(images);
    });
    gates[0]!.resolve({ path: 'images/tmp/ok.jpg', width: 2, height: 2 });
    gates[1]!.reject(new Error('read'));
    await expect(saving).resolves.toBe('aborted');
    expect(commits).toEqual([]);
  });

  it('保存等待期间失败后，草稿和其他图还在，失败的占位格消失', async () => {
    const { gates, failed, intake } = intakeWithTwoPending();
    const lock = { current: false };
    const saving = intake.saveReady(lock, async () => {});
    gates[0]!.resolve({ path: 'images/tmp/ok.jpg', width: 2, height: 2 });
    gates[1]!.reject(new Error('read'));
    await saving;
    expect(intake.readyImages().map((image) => image.path)).toEqual(['images/e/keep.jpg', 'images/tmp/ok.jpg']);
    expect(intake.slots().some((slot) => slot.phase === 'pending')).toBe(false);
    expect(failed).toEqual([IMAGE_ADD_FAILED]);
  });

  it('失败之后再点保存，只存已经成功的图', async () => {
    const { gates, intake } = intakeWithTwoPending();
    const commits: DraftImage[][] = [];
    const lock = { current: false };
    const first = intake.saveReady(lock, async (images) => {
      commits.push(images);
    });
    gates[0]!.resolve({ path: 'images/tmp/ok.jpg', width: 2, height: 2 });
    gates[1]!.reject(new Error('read'));
    await first;
    const second = intake.saveReady(lock, async (images) => {
      commits.push(images);
    });
    await expect(second).resolves.toBe('saved');
    expect(commits).toEqual([[{ path: 'images/e/keep.jpg', width: 8, height: 8 }, { path: 'images/tmp/ok.jpg', width: 2, height: 2 }]]);
  });

  it('处理中保存会等真实路径，连点只保存一次', async () => {
    const gate = deferred<DraftImage>();
    const intake = createImageIntake({
      store: () => gate.promise,
      removeFiles: async () => {},
      id: () => 'wait',
    });
    intake.accept([assets[0]!], 0);
    const seen: DraftImage[][] = [];
    const lock = { current: false };
    const first = intake.saveReady(lock, async (images) => {
      seen.push(images);
    });
    const second = intake.saveReady(lock, async (images) => {
      seen.push(images);
    });
    expect(intake.hasPending()).toBe(true);
    gate.resolve({ path: 'images/tmp/real.jpg', width: 1920, height: 1440 });
    await expect(first).resolves.toBe('saved');
    await expect(second).resolves.toBe('ignored');
    expect(seen).toEqual([[{ path: 'images/tmp/real.jpg', width: 1920, height: 1440 }]]);
  });

  it('离开后迟到的文件会被删掉，不留在草稿里', async () => {
    const removed: string[][] = [];
    const gate = deferred<DraftImage>();
    const intake = createImageIntake({
      store: () => gate.promise,
      removeFiles: async (paths) => {
        removed.push(paths.slice());
      },
      id: () => 'late',
    });
    intake.accept([assets[0]!], 0);
    const pending = intake.discard();
    gate.resolve({ path: 'images/tmp/orphan.jpg', width: 10, height: 10 });
    await pending;
    await intake.waitIdle();
    expect(removed).toEqual([['images/tmp/orphan.jpg']]);
    expect(intake.readyImages()).toEqual([]);
    expect(intake.slots()).toEqual([]);
  });
});
