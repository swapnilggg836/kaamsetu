import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { DESIGN_TOKENS } from '@kaamsetu/shared';

export interface MobileJobCardItem {
  id: string;
  title: string;
  description: string;
  rateAmount: number;
  paymentUnit: string;
  workMode: string;
  remainingSlots: number;
  workerCount: number;
  businessName: string;
  villageCanonicalName: string;
  villageMarathiName: string | null;
}

interface JobCardProps {
  job: MobileJobCardItem;
  onPress: (job: MobileJobCardItem) => void;
}

export const JobCard = React.memo(function JobCard({ job, onPress }: JobCardProps) {
  const locality = job.villageMarathiName ?? job.villageCanonicalName;
  return (
    <TouchableOpacity
      style={styles.card}
      onPress={() => onPress(job)}
      accessibilityRole="button"
      accessibilityLabel={`${job.title}, ${job.businessName}, ${locality}, ₹${job.rateAmount} / ${job.paymentUnit}`}
    >
      <Text style={styles.title}>{job.title}</Text>
      <Text style={styles.subtitle}>
        {job.businessName} • {locality}
      </Text>
      <Text style={styles.rate}>
        ₹{job.rateAmount} / {job.paymentUnit}
      </Text>
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  card: {
    minHeight: DESIGN_TOKENS.touchTarget.recommendedPx,
    padding: 14,
    borderWidth: 1,
    borderColor: DESIGN_TOKENS.colors.border,
    backgroundColor: DESIGN_TOKENS.colors.surface,
    borderRadius: 12,
    gap: 4,
    marginBottom: 10,
  },
  title: {
    fontSize: 16,
    color: DESIGN_TOKENS.colors.textPrimary,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 13,
    color: DESIGN_TOKENS.colors.textMuted,
  },
  rate: {
    fontSize: 15,
    fontWeight: '700',
    color: DESIGN_TOKENS.colors.primaryNavy,
  },
});
