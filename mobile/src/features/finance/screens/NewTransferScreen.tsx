import { AppText as Text } from '@/shared/ui/AppText';
import React, { useMemo, useState } from "react";
import { logInfo, logWarn } from "@/core/logging/logger";
import {
  SafeAreaView,
  ScrollView,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  ArrowRight,
  UserRound,
  AlertTriangle,
  ChevronDown,
} from "lucide-react-native";
import { colors } from "../../../constants/colors";
import styles from "./NewTransferScreen.styles";

type Props = {
  onBack?: () => void;
  onReview?: (data: {
    senderFullName: string;
    receiverFullName: string;
    amount: string;
    sendCurrency: string;
    receiveCurrency: string;
    rate: string;
    fee: string;
  }) => void;
};

export default function NewTransferScreen({ onBack, onReview }: Props) {
  const [sender, setSender] = useState("");
  const [receiver, setReceiver] = useState("");
  const [amount, setAmount] = useState("1000");
  const [fee, setFee] = useState("5");
  const [sendCurrency, setSendCurrency] = useState("USD");
  const [receiveCurrency, setReceiveCurrency] = useState("SYP");
  const [rate, setRate] = useState("13500");

  const samePerson =
    sender.trim().length > 0 &&
    sender.trim().toLowerCase() === receiver.trim().toLowerCase();

  const received = useMemo(() => {
    const value = Number(amount) * Number(rate);
    return Number.isFinite(value)
      ? value.toLocaleString("en-US", { maximumFractionDigits: 2 })
      : "0";
  }, [amount, rate]);

  const field = (
    label: string,
    value: string,
    setter: (v: string) => void,
    placeholder: string,
    keyboardType: "default" | "numeric" = "default",
  ) => (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={setter}
        placeholder={placeholder}
        placeholderTextColor={colors.placeholder}
        keyboardType={keyboardType}
        style={styles.input}
        textAlign="left"
      />
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <TouchableOpacity onPress={onBack} style={styles.backButton}>
            <ArrowRight size={21} color={colors.text} />
          </TouchableOpacity>
          <View>
            <Text style={styles.title}>حوالة جديدة</Text>
            <Text style={styles.subtitle}>أدخل بيانات الحوالة المالية</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>أطراف الحوالة</Text>

          <View style={styles.personField}>
            <UserRound size={18} color={colors.success} />
            <View style={styles.personInput}>
              {field("اسم المرسل", sender, setSender, "أدخل اسم المرسل")}
            </View>
          </View>

          <View style={styles.personField}>
            <UserRound size={18} color={colors.success} />
            <View style={styles.personInput}>
              {field("اسم المستلم", receiver, setReceiver, "أدخل اسم المستلم")}
            </View>
          </View>

          {samePerson && (
            <View style={styles.warning}>
              <AlertTriangle size={17} color={colors.warning} />
              <Text style={styles.warningText}>
                المرسل والمستلم يحملان الاسم نفسه. يرجى التأكد من البيانات.
              </Text>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>تفاصيل المبلغ</Text>

          {field("مبلغ الحوالة", amount, setAmount, "أدخل المبلغ", "numeric")}

          <View style={styles.currencyRow}>
            <View style={styles.currencyField}>
              <Text style={styles.label}>عملة الإرسال</Text>
              <TouchableOpacity
                style={styles.select}
                onPress={() => {
                  const next = sendCurrency === "USD" ? "SYP" : "USD";
                  setSendCurrency(next);

                  if (receiveCurrency === next) {
                    setReceiveCurrency(sendCurrency);
                  }

                  logInfo("TRANSFER.CREATE.SEND_CURRENCY_CHANGED", {
                    currency: next,
                  });
                }}
              >
                <Text style={styles.selectText}>{sendCurrency}</Text>
                <ChevronDown size={17} color={colors.muted} />
              </TouchableOpacity>
            </View>

            <View style={styles.currencyField}>
              <Text style={styles.label}>عملة الاستلام</Text>
              <TouchableOpacity
                style={styles.select}
                onPress={() => {
                  const next = receiveCurrency === "SYP" ? "USD" : "SYP";
                  logInfo("TRANSFER.CREATE.RECEIVE_CURRENCY_CHANGED", {
                    currency: next,
                  });
                  setReceiveCurrency(next);
                }}
              >
                <Text style={styles.selectText}>{receiveCurrency}</Text>
                <ChevronDown size={17} color={colors.muted} />
              </TouchableOpacity>
            </View>
          </View>

          {field("سعر الصرف", rate, setRate, "أدخل سعر الصرف", "numeric")}
          {field("العمولة", fee, setFee, "أدخل العمولة", "numeric")}
        </View>

        <View style={styles.summary}>
          <Text style={styles.summaryTitle}>ملخص الحوالة</Text>

          <View style={styles.summaryLine}>
            <Text style={styles.summaryValue}>
              {amount || "0"} {sendCurrency}
            </Text>
            <Text style={styles.summaryLabel}>مبلغ الإرسال</Text>
          </View>

          <View style={styles.summaryLine}>
            <Text style={styles.summaryValue}>
              {fee || "0"} {sendCurrency}
            </Text>
            <Text style={styles.summaryLabel}>العمولة</Text>
          </View>

          <View style={styles.summaryDivider} />

          <View style={styles.summaryLine}>
            <Text style={styles.total}>
              {received} {receiveCurrency}
            </Text>
            <Text style={styles.summaryLabel}>المبلغ المتوقع استلامه</Text>
          </View>
        </View>

        <TouchableOpacity
          style={[
            styles.submit,
            (!sender.trim() ||
              !receiver.trim() ||
              samePerson ||
              Number(amount) <= 0 ||
              Number(rate) <= 0) &&
              styles.submitDisabled,
          ]}
          disabled={
            !sender.trim() ||
            !receiver.trim() ||
            samePerson ||
            Number(amount) <= 0 ||
            Number(rate) <= 0
          }
          onPress={() => {
            if (
              !sender.trim() ||
              !receiver.trim() ||
              samePerson ||
              Number(amount) <= 0 ||
              Number(rate) <= 0
            ) {
              logWarn("TRANSFER.CREATE.VALIDATION_FAILED");
              return;
            }

            logInfo("TRANSFER.CREATE.REVIEW", {
              amountProvided: Boolean(amount),
              feeProvided: Boolean(fee),
              currenciesProvided: Boolean(sendCurrency && receiveCurrency),
            });

            onReview?.({
              senderFullName: sender,
              receiverFullName: receiver,
              amount,
              sendCurrency,
              receiveCurrency,
              rate,
              fee,
            });
          }}
        >
          <Text style={styles.submitText}>مراجعة الحوالة وتأكيدها</Text>
          <ArrowRight size={19} color={colors.onPrimary} />
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}


