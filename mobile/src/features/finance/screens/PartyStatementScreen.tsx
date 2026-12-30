import React, { useState } from 'react';
import { SafeAreaView, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { ArrowDownLeft, ArrowRight, ArrowUpRight, CalendarDays, Filter, UserRound } from 'lucide-react-native';
import styles from './PartyStatementScreen.styles';
import { logInfo, logWarn } from "@/core/logging/logger";
type Props = {
  onBack?: () => void;
  onSettle?: () => void;
  onTransactionPress?: (id: string) => void;
};

const transactions = [
  { id: 'ST-001', title: 'حوالة إلى محمد خالد', date: '29 ديسمبر 2026', amount: '750.00 USD', type: 'out' },
  { id: 'ST-002', title: 'دفعة مستلمة', date: '27 ديسمبر 2026', amount: '300.00 USD', type: 'in' },
  { id: 'ST-003', title: 'حوالة إلى محمد خالد', date: '24 ديسمبر 2026', amount: '450.00 EUR', type: 'out' },
  { id: 'ST-004', title: 'دفعة مستلمة', date: '20 ديسمبر 2026', amount: '200.00 EUR', type: 'in' },
];

export default function PartyStatementScreen({ onBack, onSettle, onTransactionPress }: Props) {
  const [period, setPeriod] = useState('هذا الشهر');
  const [currency, setCurrency] = useState('الكل');

  const filtered = transactions.filter((item) => currency === 'الكل' || item.amount.endsWith(currency));

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.back} onPress={onBack}><ArrowRight size={21} color="#E8EEE9" /></TouchableOpacity>
          <View><Text style={styles.title}>كشف حساب الطرف</Text><Text style={styles.subtitle}>الحساب والحركات المالية</Text></View>
        </View>

        <View style={styles.partyCard}>
          <View style={styles.partyTop}>
            <View style={styles.avatar}><UserRound size={23} color="#34B98A" /></View>
            <View style={styles.partyInfo}><Text style={styles.partyName}>محمد خالد</Text><Text style={styles.phone}>09XXXXXXXX</Text></View>
          </View>
          <View style={styles.partyDivider} />
          <View style={styles.balanceHeader}><Text style={styles.balanceTitle}>الأرصدة الحالية</Text><Text style={styles.balanceCaption}>حسب العملة</Text></View>
          <View style={styles.balances}>
            <View style={styles.balanceItem}><Text style={styles.balanceValue}>1,250.00</Text><Text style={styles.balanceCurrency}>USD</Text></View>
            <View style={styles.balanceItem}><Text style={styles.balanceValue}>450.00</Text><Text style={styles.balanceCurrency}>EUR</Text></View>
            <View style={styles.balanceItem}><Text style={styles.balanceValue}>0.00</Text><Text style={styles.balanceCurrency}>SYP</Text></View>
          </View>
        </View>

        <View style={styles.filters}>
          <View style={styles.filterHeading}><Filter size={16} color="#34B98A" /><Text style={styles.filterTitle}>تصفية الحركات</Text></View>
          <Text style={styles.label}>الفترة الزمنية</Text>
          <View style={styles.chips}>
            {['هذا الشهر', 'آخر 3 أشهر', 'الكل'].map((item) => (
              <TouchableOpacity key={item} onPress={() => setPeriod(item)} style={[styles.chip, period === item && styles.activeChip]}>
                <Text style={[styles.chipText, period === item && styles.activeChipText]}>{item}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.label}>العملة</Text>
          <View style={styles.chips}>
            {['الكل', 'USD', 'EUR', 'SYP'].map((item) => (
              <TouchableOpacity key={item} onPress={() => {
  logInfo("STATEMENT.CURRENCY_CHANGED", { currency: item });
  setCurrency(item);
}} style={[styles.chip, currency === item && styles.activeChip]}>
                <Text style={[styles.chipText, currency === item && styles.activeChipText]}>{item}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.transactionsHeader}>
          <Text style={styles.sectionTitle}>الحركات المالية</Text>
          <Text style={styles.resultCount}>{filtered.length} حركة</Text>
        </View>

        {filtered.map((item) => (
          <TouchableOpacity key={item.id} style={styles.transaction} onPress={() => onTransactionPress?.(item.id)}>
            <View style={[styles.transactionIcon, item.type === 'in' ? styles.inIcon : styles.outIcon]}>
              {item.type === 'in' ? <ArrowDownLeft size={19} color="#34B98A" /> : <ArrowUpRight size={19} color="#F0A45D" />}
            </View>
            <View style={styles.transactionInfo}>
              <Text style={styles.transactionTitle}>{item.title}</Text>
              <Text style={styles.transactionDate}><CalendarDays size={11} color="#84928A" /> {item.date}</Text>
              <Text style={styles.transactionId}>{item.id}</Text>
            </View>
            <Text style={[styles.transactionAmount, item.type === 'in' ? styles.inAmount : styles.outAmount]}>{item.type === 'in' ? '+' : '-'}{item.amount}</Text>
          </TouchableOpacity>
        ))}

        <TouchableOpacity style={styles.settleButton} onPress={() => {
  logInfo("STATEMENT.SETTLE.PRESS");
  onSettle?.();
}}>
          <Text style={styles.settleText}>تسوية الحساب</Text>
          <ArrowRight size={18} color="#101412" />
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}