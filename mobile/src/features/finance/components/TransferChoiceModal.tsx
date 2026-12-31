import React from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { AppText } from "@/shared/ui/AppText";
import { colors } from "@/constants/colors";

type Choice = { id: string; label: string; description?: string };
type Props = {
  visible: boolean;
  title: string;
  choices: Choice[];
  selectedId?: string;
  onSelect: (id: string) => void;
  onClose: () => void;
  emptyText?: string;
};

export function TransferChoiceModal({
  visible,
  title,
  choices,
  selectedId,
  onSelect,
  onClose,
  emptyText = "لا توجد خيارات متاحة",
}: Props) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={s.backdrop} onPress={onClose}>
        <Pressable style={s.sheet} onPress={() => undefined}>
          <View style={s.handle} />
          <AppText style={s.title}>{title}</AppText>
          <ScrollView keyboardShouldPersistTaps="handled">
            {choices.length === 0 ? (
              <AppText style={s.empty}>{emptyText}</AppText>
            ) : (
              choices.map((item) => (
                <Pressable
                  key={item.id}
                  style={[s.choice, item.id === selectedId && s.selected]}
                  onPress={() => onSelect(item.id)}
                >
                  <View style={s.choiceText}>
                    <AppText style={s.label}>{item.label}</AppText>
                    {!!item.description && (
                      <AppText style={s.description}>
                        {item.description}
                      </AppText>
                    )}
                  </View>
                  {item.id === selectedId && <View style={s.dot} />}
                </Pressable>
              ))
            )}
          </ScrollView>
          <Pressable style={s.cancel} onPress={onClose}>
            <AppText style={s.cancelText}>إغلاق</AppText>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(17,24,39,0.35)",
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: "78%",
    backgroundColor: colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    paddingBottom: 28,
  },
  handle: {
    alignSelf: "center",
    width: 42,
    height: 4,
    borderRadius: 4,
    backgroundColor: colors.border,
    marginBottom: 16,
  },
  title: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
    marginBottom: 12,
  },
  choice: {
    minHeight: 54,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
  },
  selected: { backgroundColor: colors.primaryContainer, borderRadius: 10 },
  choiceText: {
    flex: 1,
    alignItems: "flex-end",
    paddingVertical: 8,
  },
  label: {
    color: colors.text,
    fontSize: 14,

    writingDirection: "rtl",
  },
  description: {
    color: colors.muted,
    fontSize: 11,
    marginTop: 2,

    writingDirection: "rtl",
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
    marginLeft: 8,
  },
  empty: { color: colors.muted, textAlign: "center", padding: 24 },
  cancel: {
    marginTop: 14,
    height: 46,
    borderRadius: 12,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: { color: colors.text, fontWeight: "600" },
});
