import { takeIncomingImages, type DraftImage } from '@/image';
import { leave, tryEnter } from '@/ui/reentry';

export const PLACEHOLDER_WITHIN_MS = 300;
export const IMAGE_ADD_FAILED = '这张图没能添加，换一张试试';

export type IntakeAsset = { uri: string; width: number; height: number };

export type IntakeSlot = { id: string; phase: 'pending' } | { id: string; phase: 'ready'; image: DraftImage };

export function createImageIntake(options: {
  store: (asset: IntakeAsset) => Promise<DraftImage>;
  removeFiles: (paths: string[]) => Promise<void>;
  onFailed?: (message: string) => void;
  onChange?: (slots: IntakeSlot[]) => void;
  now?: () => number;
  id?: () => string;
}) {
  let slots: IntakeSlot[] = [];
  const jobs = new Map<string, Promise<void>>();
  const dropped = new Set<string>();
  let gone = false;
  let failures = 0;
  let sequence = 0;
  const nextId = options.id ?? (() => {
    sequence += 1;
    return `slot-${sequence}`;
  });

  function publish() {
    options.onChange?.(slots.map((slot) => ({ ...slot })));
  }

  function readyImages(): DraftImage[] {
    return slots.flatMap((slot) => (slot.phase === 'ready' ? [slot.image] : []));
  }

  function accept(assets: readonly IntakeAsset[], at: number): { elapsed: number; overflow: boolean } {
    const elapsed = (options.now ?? Date.now)() - at;
    const room = takeIncomingImages(slots.length, assets);
    const added: IntakeSlot[] = room.kept.map((asset) => {
      const id = nextId();
      const job = options
        .store(asset)
        .then(
          (image) => {
            if (gone || dropped.has(id)) {
              void options.removeFiles([image.path]);
              return;
            }
            slots = slots.map((slot) => (slot.id === id && slot.phase === 'pending' ? { id, phase: 'ready', image } : slot));
            publish();
          },
          () => {
            if (gone || dropped.has(id)) return;
            failures += 1;
            slots = slots.filter((slot) => slot.id !== id);
            publish();
            options.onFailed?.(IMAGE_ADD_FAILED);
          },
        )
        .finally(() => {
          jobs.delete(id);
        });
      jobs.set(id, job);
      return { id, phase: 'pending' };
    });
    slots = [...slots, ...added];
    publish();
    return { elapsed, overflow: room.overflow };
  }

  async function waitIdle(): Promise<void> {
    while (jobs.size > 0) {
      await Promise.all([...jobs.values()]);
    }
  }

  async function saveReady(gate: { current: boolean }, commit: (images: DraftImage[]) => Promise<void>): Promise<'saved' | 'ignored' | 'aborted'> {
    if (!tryEnter(gate)) return 'ignored';
    const before = failures;
    try {
      await waitIdle();
      if (gone) return 'ignored';
      if (failures > before) return 'aborted';
      await commit(readyImages());
      return 'saved';
    } finally {
      leave(gate);
    }
  }

  function seed(images: readonly DraftImage[]) {
    slots = images.map((image) => {
      sequence += 1;
      return { id: `seed-${sequence}`, phase: 'ready' as const, image };
    });
    publish();
  }

  async function discard(): Promise<void> {
    gone = true;
    const pending = new Set(slots.filter((slot) => slot.phase === 'pending').map((slot) => slot.id));
    for (const id of pending) dropped.add(id);
    slots = [];
    publish();
    await waitIdle();
  }

  function release() {
    gone = true;
  }

  function removeAt(index: number): DraftImage | null {
    const slot = slots[index];
    if (!slot) return null;
    dropped.add(slot.id);
    slots = slots.filter((item) => item.id !== slot.id);
    publish();
    return slot.phase === 'ready' ? slot.image : null;
  }

  function move(index: number, direction: -1 | 1) {
    const next = index + direction;
    if (index < 0 || next < 0 || index >= slots.length || next >= slots.length) return;
    const copy = slots.slice();
    const item = copy[index];
    if (!item) return;
    copy.splice(index, 1);
    copy.splice(next, 0, item);
    slots = copy;
    publish();
  }

  return {
    slots: () => slots.map((slot) => ({ ...slot })),
    accept,
    waitIdle,
    readyImages,
    hasPending: () => slots.some((slot) => slot.phase === 'pending'),
    failures: () => failures,
    saveReady,
    seed,
    discard,
    release,
    removeAt,
    move,
  };
}
