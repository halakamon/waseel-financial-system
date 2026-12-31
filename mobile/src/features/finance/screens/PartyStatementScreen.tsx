import { AppText as Text } from "@/shared/ui/AppText";
import { AppBar } from "@/shared/ui/AppBar";
import { SafeAreaView } from "react-native-safe-area-context";
import React, { useState } from "react";
import { ScrollView, TouchableOpacity, View } from "react-native";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Filter,
  UserRound,
} from "lucide-react-native";
import { colors } from "../../../constants/colors";
import styles from "./PartyStatementScreen.styles";
import { logInfo } from "@/core/logging/logger";

type Props = {
  onBack?: () => void;
  onSettle?: () => void;
  onTransactionPress?: (id: string) => void;
};

const transactions = [
  {
    id: "ST-001",
    title: "حوالة إلى محمد خالد",
    date: "29 ديسمبر 2026",
    amount: "750.00 USD",
    type: "out",
  },
  {
    id: "ST-002",
    title: "دفعة مستلمة",
    date: "27 ديسمبر 2026",
    amount: "300.00 USD",
    type: "in",
  },
  {
    id: "ST-003",
    title: "حوالة إلى محمد خالد",
    date: "24 ديسمبر 2026",
    amount: "450.00 EUR",
    type: "out",
  },
  {
    id: "ST-004",
    title: "دفعة مستلمة",
    date: "20 ديسمبر 2026",
    amount: "200.00 EUR",
    type: "in",
  },
];

export default function PartyStatementScreen({
  onBack,
  onSettle,
  onTransactionPress,
}: Props) {
  const [period, setPeriod] = useState("هذا الشهر");
  const [currency, setCurrency] = useState("الكل");

  const filtered = transactions.filter(
    (item) => currency === "الكل" || item.amount.endsWith(currency),
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <AppBar
        title="كشف حساب الطرف"
        subtitle="الحساب والحركات المالية"
        onBack={() => {
          logInfo("STATEMENT.BACK.PRESS");
          onBack?.();
        }}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.back}
            onPress={() => {
              logInfo("STATEMENT.BACK.PRESS");
              onBack?.();
            }}
          >
            <ArrowRight size={21} color={colors.text} />
          </TouchableOpacity>

          <View>
            <Text style={styles.title}>كشف حساب الطرف</Text>
            <Text style={styles.subtitle}>الحساب والحركات المالية</Text>
          </View>
        </View>

        <View style={styles.partyCard}>
          <View style={styles.partyTop}>
            <View style={styles.avatar}>
              <UserRound size={23} color={colors.success} />
            </View>

            <View style={styles.partyInfo}>
              <Text style={styles.partyName}>محمد خالد</Text>
              <Text style={styles.phone}>09XXXXXXXX</Text>
            </View>
          </View>

          <View style={styles.partyDivider} />

          <View style={styles.balanceHeader}>
            <Text style={styles.balanceTitle}>الأرصدة الحالية</Text>
            <Text style={styles.balanceCaption}>حسب العملة</Text>
          </View>

          <View style={styles.balances}>
            <View style={styles.balanceItem}>
              <Text style={styles.balanceValue}>1,250.00</Text>
              <Text style={styles.balanceCurrency}>USD</Text>
            </View>

            <View style={styles.balanceItem}>
              <Text style={styles.balanceValue}>450.00</Text>
              <Text style={styles.balanceCurrency}>EUR</Text>
            </View>

            <View style={styles.balanceItem}>
              <Text style={styles.balanceValue}>0.00</Text>
              <Text style={styles.balanceCurrency}>SYP</Text>
            </View>
          </View>
        </View>

        <View style={styles.filters}>
          <View style={styles.filterHeading}>
            <Filter size={16} color={colors.success} />
            <Text style={styles.filterTitle}>تصفية الحركات</Text>
          </View>

          <Text style={styles.label}>الفترة الزمنية</Text>

          <View style={styles.chips}>
            {["هذا الشهر", "آخر 3 أشهر", "الكل"].map((item) => (
              <TouchableOpacity
                key={item}
                onPress={() => {
                  logInfo("STATEMENT.PERIOD_CHANGED", { period: item });
                  setPeriod(item);
                }}
                style={[styles.chip, period === item && styles.activeChip]}
              >
                <Text
                  style={[
                    styles.chipText,
                    period === item && styles.activeChipText,
                  ]}
                >
                  {item}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>العملة</Text>

          <View style={styles.chips}>
            {["الكل", "USD", "EUR", "SYP"].map((item) => (
              <TouchableOpacity
                key={item}
                onPress={() => {
                  logInfo("STATEMENT.CURRENCY_CHANGED", {
                    currency: item,
                  });
                  setCurrency(item);
                }}
                style={[styles.chip, currency === item && styles.activeChip]}
              >
                <Text
                  style={[
                    styles.chipText,
                    currency === item && styles.activeChipText,
                  ]}
                >
                  {item}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.transactionsHeader}>
          <Text style={styles.sectionTitle}>الحركات المالية</Text>
          <Text style={styles.resultCount}>{filtered.length} حركة</Text>
        </View>

        {filtered.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={styles.transaction}
            onPress={() => {
              logInfo("STATEMENT.TRANSACTION.PRESS", {
                transactionId: item.id,
              });
              onTransactionPress?.(item.id);
            }}
          >
            <View
              style={[
                styles.transactionIcon,
                item.type === "in" ? styles.inIcon : styles.outIcon,
              ]}
            >
              {item.type === "in" ? (
                <ArrowDownLeft size={19} color={colors.success} />
              ) : (
                <ArrowUpRight size={19} color={colors.warning} />
              )}
            </View>

            <View style={styles.transactionInfo}>
              <Text style={styles.transactionTitle}>{item.title}</Text>

              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                }}
              >
                <CalendarDays size={11} color={colors.muted} />
                <Text style={styles.transactionDate}>{item.date}</Text>
              </View>

              <Text style={styles.transactionId}>{item.id}</Text>
            </View>

            <Text
              style={[
                styles.transactionAmount,
                item.type === "in" ? styles.inAmount : styles.outAmount,
              ]}
            >
              {item.type === "in" ? "+" : "-"}
              {item.amount}
            </Text>
          </TouchableOpacity>
        ))}

        <TouchableOpacity
          style={styles.settleButton}
          onPress={() => {
            logInfo("STATEMENT.SETTLE.PRESS");
            onSettle?.();
          }}
        >
          <Text style={styles.settleText}>تسوية الحساب</Text>
          <ArrowRight size={18} color={colors.onPrimary} />
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}
