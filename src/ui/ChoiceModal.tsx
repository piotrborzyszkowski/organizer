import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, Pressable } from 'react-native';
import { colors, spacing, radius, typography } from '../theme/tokens';

export type ChoiceVariant = 'destructive' | 'primary' | 'neutral' | 'secondary';

export interface ChoiceAction {
  label: string;
  variant: ChoiceVariant;
  onPress: () => void;
}

interface ChoiceModalProps {
  visible: boolean;
  title: string;
  body?: string;
  actions: ChoiceAction[];
  onRequestClose?: () => void;
}

export function ChoiceModal({ visible, title, body, actions, onRequestClose }: ChoiceModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onRequestClose}>
      <Pressable style={styles.overlay} onPress={onRequestClose}>
        <Pressable style={styles.card} onPress={() => {}}>
          <Text style={styles.title}>{title}</Text>
          {body ? <Text style={styles.body}>{body}</Text> : null}
          <View style={styles.actions}>
            {actions.map((a, i) => (
              <TouchableOpacity
                key={`${i}-${a.label}`}
                style={[styles.btn, btnStyle(a.variant)]}
                onPress={a.onPress}
                activeOpacity={0.8}
              >
                <Text style={[styles.btnLabel, labelStyle(a.variant)]}>{a.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

interface ConfirmationModalProps {
  visible: boolean;
  title: string;
  body?: string;
  primaryLabel: string;
  primaryVariant?: 'destructive' | 'primary';
  secondaryLabel?: string;
  onPrimary: () => void;
  onSecondary: () => void;
}

export function ConfirmationModal({
  visible,
  title,
  body,
  primaryLabel,
  primaryVariant = 'destructive',
  secondaryLabel = 'Cancel',
  onPrimary,
  onSecondary,
}: ConfirmationModalProps) {
  return (
    <ChoiceModal
      visible={visible}
      title={title}
      body={body}
      onRequestClose={onSecondary}
      actions={[
        { label: primaryLabel, variant: primaryVariant, onPress: onPrimary },
        { label: secondaryLabel, variant: 'secondary', onPress: onSecondary },
      ]}
    />
  );
}

function btnStyle(variant: ChoiceVariant) {
  switch (variant) {
    case 'destructive':
      return styles.btnDestructive;
    case 'primary':
      return styles.btnPrimary;
    case 'neutral':
      return styles.btnNeutral;
    case 'secondary':
    default:
      return styles.btnSecondary;
  }
}

function labelStyle(variant: ChoiceVariant) {
  switch (variant) {
    case 'destructive':
      return styles.btnLabelDestructive;
    case 'primary':
      return styles.btnLabelPrimary;
    case 'neutral':
      return styles.btnLabelNeutral;
    case 'secondary':
    default:
      return styles.btnLabelSecondary;
  }
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.md,
  },
  title: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  body: {
    ...typography.body,
    color: colors.textSecondary,
  },
  actions: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  btn: {
    minHeight: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  btnDestructive: {
    backgroundColor: colors.destructive,
  },
  btnPrimary: {
    backgroundColor: colors.accent,
  },
  btnNeutral: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  btnSecondary: {
    backgroundColor: 'transparent',
  },
  btnLabel: {
    ...typography.label,
    fontSize: 16,
    fontWeight: '600',
  },
  btnLabelDestructive: {
    color: colors.white,
  },
  btnLabelPrimary: {
    color: colors.white,
  },
  btnLabelNeutral: {
    color: colors.textPrimary,
  },
  btnLabelSecondary: {
    color: colors.textSecondary,
    fontWeight: '500',
  },
});
