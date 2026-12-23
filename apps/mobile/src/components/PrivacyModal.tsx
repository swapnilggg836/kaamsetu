import React from 'react';
import {
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { DESIGN_TOKENS, TranslationDictionary } from '@kaamsetu/shared';

interface PrivacyModalProps {
  visible: boolean;
  t: TranslationDictionary;
  onClose: () => void;
}

export function PrivacyModal({ visible, t, onClose }: PrivacyModalProps) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root}>
        <ScrollView contentContainerStyle={styles.container}>
          <Text style={styles.title}>{t.privacy.pageTitle}</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{t.privacy.reviewFlag}</Text>
          </View>
          <Text style={styles.item}>{t.privacy.summary1}</Text>
          <Text style={styles.item}>{t.privacy.summary2}</Text>
          <Text style={styles.item}>{t.privacy.summary3}</Text>
          <Text style={styles.item}>{t.privacy.summary4}</Text>
          <Text style={styles.item}>{t.privacy.summary5}</Text>

          <TouchableOpacity
            style={styles.closeBtn}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t.common.back}
          >
            <Text style={styles.closeBtnText}>{t.common.back}</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: DESIGN_TOKENS.colors.background },
  container: { padding: 20, gap: 14 },
  title: { fontSize: 22, fontWeight: '700', color: DESIGN_TOKENS.colors.primaryNavy },
  badge: {
    backgroundColor: DESIGN_TOKENS.colors.paleYellow,
    borderColor: DESIGN_TOKENS.colors.warmYellow,
    borderWidth: 1,
    padding: 10,
    borderRadius: 8,
  },
  badgeText: { color: DESIGN_TOKENS.colors.primaryNavy, fontSize: 13, fontWeight: '600' },
  item: { fontSize: 15, lineHeight: 22, color: DESIGN_TOKENS.colors.textPrimary },
  closeBtn: {
    marginTop: 12,
    minHeight: DESIGN_TOKENS.touchTarget.recommendedPx,
    backgroundColor: DESIGN_TOKENS.colors.primaryNavy,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
