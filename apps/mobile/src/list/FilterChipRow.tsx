import { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Chip } from '@/components/ui';

import { filterChipScrollX, filterChipsOverflow } from './filterChips';

const GAP = 8;
const PAD = 16;

export function FilterChipRow<T extends string>({
  items,
  selectedId,
  onSelect,
}: {
  items: { id: T; label: string }[];
  selectedId: T;
  onSelect: (id: T) => void;
}) {
  const scroller = useRef<ScrollView>(null);
  const widths = useRef<number[]>([]);
  const viewport = useRef(0);
  const [scrollable, setScrollable] = useState(false);
  const selected = Math.max(0, items.findIndex((item) => item.id === selectedId));

  function sync() {
    if (viewport.current <= 0 || widths.current.length !== items.length || widths.current.some((width) => width <= 0)) return;
    setScrollable(filterChipsOverflow(widths.current, GAP, viewport.current, PAD));
    const x = filterChipScrollX(widths.current, GAP, viewport.current, selected, PAD);
    scroller.current?.scrollTo({ x, animated: false });
  }

  useEffect(() => {
    sync();
  }, [selectedId, items]);

  return (
    <ScrollView
      ref={scroller}
      horizontal
      scrollEnabled={scrollable}
      showsHorizontalScrollIndicator={false}
      onLayout={(event) => {
        viewport.current = event.nativeEvent.layout.width;
        sync();
      }}
      contentContainerStyle={{ flexDirection: 'row', alignItems: 'center', gap: GAP, paddingHorizontal: PAD, paddingTop: 12 }}>
      {items.map((item, index) => (
        <View
          key={item.id}
          onLayout={(event) => {
            widths.current[index] = event.nativeEvent.layout.width;
            sync();
          }}>
          <Chip label={item.label} selected={item.id === selectedId} onPress={() => onSelect(item.id)} numberOfLines={1} />
        </View>
      ))}
    </ScrollView>
  );
}
