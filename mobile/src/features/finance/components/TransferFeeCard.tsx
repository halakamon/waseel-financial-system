import React from "react";
import { Pressable, TextInput, View } from "react-native";
import { AppText } from "@/shared/ui/AppText";
import { colors } from "@/constants/colors";
import styles from "../screens/NewTransferScreen.styles";
import type { Currency } from "../../../../../shared/types";
import { ChevronDown } from "lucide-react-native";

type Props = {
  title: string;
  amount: string;
  onAmountChange: (v: string) => void;
  currency?: Currency;
  onSelectCurrency: () => void;
  direction: "FOR_SYSTEM" | "BY_SYSTEM";
  onDirectionChange: (v: "FOR_SYSTEM" | "BY_SYSTEM") => void;
};
export function TransferFeeCard({
  title,
  amount,
  onAmountChange,
  currency,
  onSelectCurrency,
  direction,
  onDirectionChange,
}: Props) {
  return (
    <View style={styles.feeCard}>
      <AppText style={styles.feeTitle}>{title}</AppText>
      <View style={styles.twoColumns}>
        <View style={styles.column}>
          <AppText style={styles.label}>العملة</AppText>
          <Pressable style={styles.select} onPress={onSelectCurrency}>
            <AppText style={styles.selectText}>
              {currency?.symbol
                ? `${currency.symbol} ${currency.code}`
                : (currency?.code ?? "اختر")}
            </AppText>
            <ChevronDown size={18} color={colors.muted} strokeWidth={2} />
          </Pressable>
        </View>
        <View style={styles.column}>
          <AppText style={styles.label}>القيمة *</AppText>
          <TextInput
            value={amount}
            onChangeText={onAmountChange}
            keyboardType="decimal-pad"
            style={styles.input}
            textAlign="right"
            placeholder="0"
            placeholderTextColor={colors.placeholder}
          />
        </View>
      </View>
      <View style={styles.segmentRowWide}>
        <Pressable
          onPress={() => onDirectionChange("BY_SYSTEM")}
          style={[
            styles.segment,
            styles.segmentGrow,
            direction === "BY_SYSTEM" && styles.segmentActive,
          ]}
        >
          <AppText
            style={[
              styles.segmentText,
              direction === "BY_SYSTEM" && styles.segmentTextActive,
            ]}
          >
            تُخصم من الطرف
          </AppText>
        </Pressable>
        <Pressable
          onPress={() => onDirectionChange("FOR_SYSTEM")}
          style={[
            styles.segment,
            styles.segmentGrow,
            direction === "FOR_SYSTEM" && styles.segmentActive,
          ]}
        >
          <AppText
            style={[
              styles.segmentText,
              direction === "FOR_SYSTEM" && styles.segmentTextActive,
            ]}
          >
            يدفعها الطرف
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}
