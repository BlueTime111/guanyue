import { useState } from 'react';
import { Image, View } from 'react-native';

import { IMAGE_ASPECT, IMAGE_DISPLAY_RADIUS_DP } from '@/image';
import { imageDisplayUri } from '@/images/files';

/** 正文区全宽，高 = 宽 × 9/16，圆角 12dp，不跟字号放大。 */
export function EntryImages({ paths }: { paths: readonly string[] }) {
  const [width, setWidth] = useState(0);
  if (paths.length === 0) return null;
  const height = width > 0 ? width / IMAGE_ASPECT : 0;
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ marginTop: 8, gap: 8 }}>
      {paths.map((path, index) => (
        <View
          key={`${path}-${index}`}
          style={{ width: '100%', height, borderRadius: IMAGE_DISPLAY_RADIUS_DP, overflow: 'hidden' }}>
          {width > 0 ? (
            <Image
              accessible={false}
              importantForAccessibility="no"
              source={{ uri: imageDisplayUri(path) }}
              resizeMode="cover"
              style={{ width: '100%', height }}
            />
          ) : null}
        </View>
      ))}
    </View>
  );
}
