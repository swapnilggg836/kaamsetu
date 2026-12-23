import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { DESIGN_TOKENS, TranslationDictionary } from '@kaamsetu/shared';

interface OfflineBannerProps {
  isOffline: boolean;
  pendingCount: number;
  t: TranslationDictionary;
  onRetrySync: () => void;
}

export const OfflineBanner = React.memo(function OfflineBanner({
  isOffline,
  pendingCount,
  t,
  onRetrySync,
}: OfflineBannerProps) {
  if (!isOffline && pendingCount === 0) {
    return null;
  }

  return (
    <View style={styles.banner} accessibilityRole="alert">
      {isOffline && <Text style={styles.text}>{t.offline.offlineBanner}</Text>}
      {pendingCount > 0 && (
        <Text style={styles.text}>
          {t.offline.pendingSyncCount}: {pendingCount}
        </Text>
      )}
      <TouchableOpacity
        style={styles.btn}
        onPress={onRetrySync}
        accessibilityRole="button"
        accessibilityLabel={pendingCount > 0 ? t.offline.syncNow : t.offline.retryAction}
      >
        <Text style={styles.btnText}>
          {pendingCount > 0 ? t.offline.syncNow : t.offline.retryAction}
        </Text>
      </TouchableOpacity>
    </View>
  );
});

const styles = StyleSheet.create({
  banner: {
    backgroundColor: DESIGN_TOKENS.colors.paleYellow,
    borderColor: DESIGN_TOKENS.colors.warmYellow,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  text: {
    color: DESIGN_TOKENS.colors.primaryNavy,
    fontSize: 13,
    fontWeight: '600',
  },
  btn: {
    minHeight: DESIGN_TOKENS.touchTarget.minPx,
    backgroundColor: DESIGN_TOKENS.colors.primaryNavy,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  btnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
});
