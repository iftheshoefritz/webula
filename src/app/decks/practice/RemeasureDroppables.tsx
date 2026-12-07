import { useEffect } from 'react';
import { useDndContext } from '@dnd-kit/core';

// Measures every droppable again while the attempt layout is parked (#1342). The full table mounts
// mid-drag, and dnd-kit measures each droppable as it registers, before the mission scale and the
// bottom row size themselves, so it measures again on each change of the sizes, a frame after it
// commits.
export function RemeasureDroppables({ sizes }: { sizes: unknown[] }) {
  const { measureDroppableContainers } = useDndContext();
  const key = JSON.stringify(sizes);
  useEffect(() => {
    const frame = requestAnimationFrame(() => measureDroppableContainers([]));
    return () => cancelAnimationFrame(frame);
  }, [key, measureDroppableContainers]);
  return null;
}
