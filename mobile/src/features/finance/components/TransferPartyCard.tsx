import React from "react";
import { Pressable, TextInput, View } from "react-native";
import { AppText } from "@/shared/ui/AppText";
import { colors } from "@/constants/colors";
import styles from "../screens/NewTransferScreen.styles";
import type { Party } from "../../../../../shared/types";
import { ChevronDown } from "lucide-react-native";

type Props = {
  title: string;
  kind: "OFFICE" | "PERSON";
  onKindChange: (v: "OFFICE" | "PERSON") => void;
  selectedOffice?: Party;
  selectedPerson?: Party;
  officeChoices: Party[];
  personChoices: Party[];
  onSelectOffice: () => void;
  onSelectPerson: () => void;
  personSource: "NONE" | "SYSTEM" | "WALK_IN";
  onPersonSourceChange: (v: "NONE" | "SYSTEM" | "WALK_IN") => void;
  fullName: string;
  onFullNameChange: (v: string) => void;
  phone: string;
  onPhoneChange: (v: string) => void;
  nationalId: string;
  onNationalIdChange: (v: string) => void;
  errors?: Record<string, string>;
  allowNone?: boolean;
};

export function TransferPartyCard(props: Props) {
  const isOffice = props.kind === "OFFICE";
  const selected = isOffice ? props.selectedOffice : props.selectedPerson;
  const personOptions = props.allowNone
    ? (["WALK_IN", "SYSTEM", "NONE"] as const)
    : (["WALK_IN", "SYSTEM"] as const);
  return (
    <View style={styles.section}>
      <View style={styles.partyHeader}>
        <AppText style={styles.sectionTitle}>{props.title}</AppText>
        <View style={styles.segmentRow}>
          <Pressable
            onPress={() => props.onKindChange("OFFICE")}
            style={[styles.segment, isOffice && styles.segmentActive]}
          >
            <AppText
              style={[styles.segmentText, isOffice && styles.segmentTextActive]}
            >
              مكتب
            </AppText>
          </Pressable>
          <Pressable
            onPress={() => props.onKindChange("PERSON")}
            style={[styles.segment, !isOffice && styles.segmentActive]}
          >
            <AppText
              style={[
                styles.segmentText,
                !isOffice && styles.segmentTextActive,
              ]}
            >
              شخص
            </AppText>
          </Pressable>
        </View>
      </View>
      <AppText style={styles.label}>
        {isOffice ? "المكتب *" : "الشخص *"}
      </AppText>
      <Pressable
        style={styles.select}
        onPress={isOffice ? props.onSelectOffice : props.onSelectPerson}
      >
        <AppText style={[styles.selectText, !selected && styles.placeholder]}>
          {selected ? `${selected.name} (${selected.code})` : "اختر"}
        </AppText>
       <ChevronDown size={18} color={colors.muted} strokeWidth={2} />
      </Pressable>
      {isOffice && (
        <>
          <AppText style={[styles.label, styles.spacedLabel]}>
            الشخص (اختياري)
          </AppText>
          <View style={styles.segmentRowWide}>
            {personOptions.map((source) => {
              const labels = { WALK_IN: "خارجي", SYSTEM: "مسجل", NONE: "بدون" };
              const active = props.personSource === source;
              return (
                <Pressable
                  key={source}
                  onPress={() => props.onPersonSourceChange(source)}
                  style={[
                    styles.segment,
                    styles.segmentGrow,
                    active && styles.segmentActive,
                  ]}
                >
                  <AppText
                    style={[
                      styles.segmentText,
                      active && styles.segmentTextActive,
                    ]}
                  >
                    {labels[source]}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          {props.personSource === "SYSTEM" && (
            <>
              <AppText style={[styles.label, styles.spacedLabel]}>
                اختيار الشخص *
              </AppText>
              <Pressable style={styles.select} onPress={props.onSelectPerson}>
                <AppText
                  style={[
                    styles.selectText,
                    !props.selectedPerson && styles.placeholder,
                  ]}
                >
                  {props.selectedPerson?.name ?? "اختر الشخص"}
                </AppText>
              <ChevronDown size={18} color={colors.muted} strokeWidth={2} />
              </Pressable>
            </>
          )}
          {props.personSource === "WALK_IN" && (
            <>
              <Field
                label="الاسم *"
                value={props.fullName}
                onChangeText={props.onFullNameChange}
                error={props.errors?.fullName}
              />
              <View style={styles.twoColumns}>
                <View style={styles.column}>
                  <Field
                    label="الهاتف *"
                    value={props.phone}
                    onChangeText={props.onPhoneChange}
                    keyboardType="phone-pad"
                    error={props.errors?.phone}
                  />
                </View>
                <View style={styles.column}>
                  <Field
                    label="الرقم الوطني *"
                    value={props.nationalId}
                    onChangeText={props.onNationalIdChange}
                    error={props.errors?.nationalId}
                  />
                </View>
              </View>
            </>
          )}
        </>
      )}
      {!isOffice && (
        <AppText style={styles.helper}>
          سيتم استخدام الشخص المحدد كطرف مباشر في الحوالة.
        </AppText>
      )}
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  keyboardType = "default",
  error,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  keyboardType?: "default" | "phone-pad";
  error?: string;
}) {
  return (
    <View style={styles.field}>
      <AppText style={styles.label}>{label}</AppText>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        style={[styles.input, { writingDirection: "rtl" }]}
        placeholderTextColor={colors.placeholder}
      />
      {!!error && <AppText style={styles.error}>{error}</AppText>}
    </View>
  );
}
