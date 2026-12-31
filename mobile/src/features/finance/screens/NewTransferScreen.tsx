import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import { ChevronDown } from "lucide-react-native";
import { ArrowRight } from "lucide-react-native";
import { AppText } from "@/shared/ui/AppText";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "@/constants/colors";
import { useReferenceStore } from "@/core/api";
import { useTransferPreview } from "../../../../../shared/hooks/useTransferPreview";
import {
  createTransferSchema,
  type CreateTransferFormValues,
} from "../../../../../shared/schemas/transfer.schema";
import type { Currency, Party } from "../../../../../shared/types";
import { TransferChoiceModal } from "../components/TransferChoiceModal";
import { TransferPartyCard } from "../components/TransferPartyCard";
import { TransferFeeCard } from "../components/TransferFeeCard";
import styles from "./NewTransferScreen.styles";
import { AppBar } from "@/shared/ui/AppBar";

type Props = {
  onBack?: () => void;
  onSubmit: (data: CreateTransferFormValues) => Promise<void>;
};
type PartyKind = "OFFICE" | "PERSON";
type PersonSource = "NONE" | "SYSTEM" | "WALK_IN";
type Picker =
  | "senderOffice"
  | "senderPerson"
  | "receiverOffice"
  | "receiverPerson"
  | "currency"
  | "receiverCurrency"
  | "senderFeeCurrency"
  | "receiverFeeCurrency"
  | null;

export default function NewTransferScreen({ onBack, onSubmit }: Props) {
  const currencies = useReferenceStore((s) => s.currencies);
  const latestRates = useReferenceStore((s) => s.latestRates);
  const parties = useReferenceStore((s) => s.parties);
  const isLoading = useReferenceStore((s) => s.isLoading);
  const refreshAll = useReferenceStore((s) => s.refreshAll);

  const [senderKind, setSenderKind] = useState<PartyKind>("OFFICE");
  const [receiverKind, setReceiverKind] = useState<PartyKind>("OFFICE");
  const [senderOfficeId, setSenderOfficeId] = useState("");
  const [receiverOfficeId, setReceiverOfficeId] = useState("");
  const [senderPersonId, setSenderPersonId] = useState("");
  const [receiverPersonId, setReceiverPersonId] = useState("");
  const [senderSource, setSenderSource] = useState<PersonSource>("NONE");
  const [receiverSource, setReceiverSource] = useState<PersonSource>("WALK_IN");
  const [senderName, setSenderName] = useState("");
  const [senderPhone, setSenderPhone] = useState("");
  const [senderNationalId, setSenderNationalId] = useState("");
  const [receiverName, setReceiverName] = useState("");
  const [receiverPhone, setReceiverPhone] = useState("");
  const [receiverNationalId, setReceiverNationalId] = useState("");
  const [amount, setAmount] = useState("1000");
  const [currencyId, setCurrencyId] = useState("");
  const [receiverCurrencyId, setReceiverCurrencyId] = useState("");
  const [payoutRate, setPayoutRate] = useState("");
  const [senderFeeAmount, setSenderFeeAmount] = useState("0");
  const [senderFeeCurrencyId, setSenderFeeCurrencyId] = useState("");
  const [senderFeeDirection, setSenderFeeDirection] = useState<
    "FOR_SYSTEM" | "BY_SYSTEM"
  >("FOR_SYSTEM");
  const [receiverFeeAmount, setReceiverFeeAmount] = useState("0");
  const [receiverFeeCurrencyId, setReceiverFeeCurrencyId] = useState("");
  const [receiverFeeDirection, setReceiverFeeDirection] = useState<
    "FOR_SYSTEM" | "BY_SYSTEM"
  >("FOR_SYSTEM");
  const [notes, setNotes] = useState("");
  const [picker, setPicker] = useState<Picker>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);
  useEffect(() => {
    if (!currencies.length) return;
    const base = currencies.find((c) => c.isBase) ?? currencies[0];
    setCurrencyId((v) => v || base.id);
    setReceiverCurrencyId((v) => v || base.id);
    setSenderFeeCurrencyId((v) => v || base.id);
    setReceiverFeeCurrencyId((v) => v || base.id);
  }, [currencies]);

  const offices = useMemo(
    () => parties.filter((p) => p.type === "COMPANY" && p.isActive),
    [parties],
  );
  const people = useMemo(
    () => parties.filter((p) => p.type === "INDIVIDUAL" && p.isActive),
    [parties],
  );
  const currency = currencies.find((c) => c.id === currencyId);
  const baseCurrency = currencies.find((c) => c.isBase) ?? currency;
  const receiverCurrency = currencies.find((c) => c.id === receiverCurrencyId);
  const senderFeeCurrency = currencies.find(
    (c) => c.id === senderFeeCurrencyId,
  );
  const receiverFeeCurrency = currencies.find(
    (c) => c.id === receiverFeeCurrencyId,
  );
  const senderOffice = parties.find((p) => p.id === senderOfficeId);
  const receiverOffice = parties.find((p) => p.id === receiverOfficeId);
  const senderPerson = parties.find((p) => p.id === senderPersonId);
  const receiverPerson = parties.find((p) => p.id === receiverPersonId);

  const preview = useTransferPreview({
    amount,
    currencyId,
    receiverCurrencyId: receiverCurrencyId || currencyId,
    payoutExchangeRate: payoutRate || undefined,
    senderFeeAmount,
    senderFeeCurrencyId,
    senderFeeDirection,
    receiverFeeAmount,
    receiverFeeCurrencyId,
    receiverFeeDirection,
    currencies,
    latestRates,
  });

  const senderPartyId =
    senderKind === "PERSON" ? senderPersonId : senderOfficeId;
  const receiverPartyId =
    receiverKind === "PERSON" ? receiverPersonId : receiverOfficeId;
  const choices = useMemo(() => {
    if (picker === "senderOffice" || picker === "receiverOffice")
      return offices.map(toChoice);
    if (picker === "senderPerson" || picker === "receiverPerson")
      return people.map(toChoice);
    return currencies.map((c) => ({
      id: c.id,
      label: `${c.name} (${c.code})`,
      description: c.symbol,
    }));
  }, [picker, offices, people, currencies]);
  const pickerTitle = picker?.includes("Office")
    ? "اختر المكتب"
    : picker?.includes("Person")
      ? "اختر الشخص"
      : "اختر العملة";
  const selectedPickerId =
    picker === "senderOffice"
      ? senderOfficeId
      : picker === "receiverOffice"
        ? receiverOfficeId
        : picker === "senderPerson"
          ? senderPersonId
          : picker === "receiverPerson"
            ? receiverPersonId
            : picker === "currency"
              ? currencyId
              : picker === "receiverCurrency"
                ? receiverCurrencyId
                : picker === "senderFeeCurrency"
                  ? senderFeeCurrencyId
                  : picker === "receiverFeeCurrency"
                    ? receiverFeeCurrencyId
                    : undefined;

  const selectChoice = (id: string) => {
    switch (picker) {
      case "senderOffice":
        setSenderOfficeId(id);
        break;
      case "receiverOffice":
        setReceiverOfficeId(id);
        break;
      case "senderPerson":
        setSenderPersonId(id);
        break;
      case "receiverPerson":
        setReceiverPersonId(id);
        break;
      case "currency":
        setCurrencyId(id);
        break;
      case "receiverCurrency":
        setReceiverCurrencyId(id);
        break;
      case "senderFeeCurrency":
        setSenderFeeCurrencyId(id);
        break;
      case "receiverFeeCurrency":
        setReceiverFeeCurrencyId(id);
        break;
    }
    setPicker(null);
  };

  const handleKindChange = (side: "sender" | "receiver", kind: PartyKind) => {
    if (side === "sender") {
      setSenderKind(kind);
      if (kind === "PERSON") setSenderSource("NONE");
    } else {
      setReceiverKind(kind);
      if (kind === "PERSON") setReceiverSource("WALK_IN");
    }
  };

  const submit = async () => {
    const raw = {
      senderKind,
      receiverKind,
      senderPersonSource: senderKind === "OFFICE" ? senderSource : "NONE",
      receiverPersonSource:
        receiverKind === "OFFICE" ? receiverSource : "WALK_IN",
      senderPartyId,
      receiverPartyId,
      senderPersonPartyId:
        senderKind === "OFFICE" && senderSource === "SYSTEM"
          ? senderPersonId
          : "",
      receiverPersonPartyId:
        receiverKind === "OFFICE" && receiverSource === "SYSTEM"
          ? receiverPersonId
          : "",
      senderFullName:
        senderKind === "OFFICE" && senderSource === "WALK_IN" ? senderName : "",
      senderPhone:
        senderKind === "OFFICE" && senderSource === "WALK_IN"
          ? senderPhone
          : "",
      senderNationalId:
        senderKind === "OFFICE" && senderSource === "WALK_IN"
          ? senderNationalId
          : "",
      receiverFullName:
        receiverKind === "OFFICE" && receiverSource === "WALK_IN"
          ? receiverName
          : "",
      receiverPhone:
        receiverKind === "OFFICE" && receiverSource === "WALK_IN"
          ? receiverPhone
          : "",
      receiverNationalId:
        receiverKind === "OFFICE" && receiverSource === "WALK_IN"
          ? receiverNationalId
          : "",
      currencyId,
      amount,
      receiverCurrencyId,
      payoutExchangeRate: payoutRate,
      senderFeeAmount,
      senderFeeCurrencyId,
      senderFeeDirection,
      receiverFeeAmount,
      receiverFeeCurrencyId,
      receiverFeeDirection,
      notes,
    };
    const parsed = createTransferSchema.safeParse(raw);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      Alert.alert(
        "يرجى مراجعة البيانات",
        first?.message ?? "تأكد من إدخال جميع البيانات المطلوبة.",
      );
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(parsed.data);
    } catch (error) {
      Alert.alert(
        "تعذر إنشاء الحوالة",
        error instanceof Error ? error.message : "حدث خطأ غير متوقع.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const format = (value: string | undefined, curr?: Currency) => {
    const n = Number(value ?? 0);
    return `${Number.isFinite(n) ? n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "0.00"} ${curr?.code ?? ""}`;
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <AppBar title="حوالة جديدة" onBack={onBack} />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {isLoading && !parties.length && (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.primary} />
            <AppText style={styles.helper}>
              جارٍ تحميل المكاتب والعملات...
            </AppText>
          </View>
        )}
        <TransferPartyCard
          title="المرسل"
          kind={senderKind}
          onKindChange={(v) => handleKindChange("sender", v)}
          selectedOffice={senderOffice}
          selectedPerson={senderPerson}
          officeChoices={offices}
          personChoices={people}
          onSelectOffice={() => setPicker("senderOffice")}
          onSelectPerson={() => setPicker("senderPerson")}
          personSource={senderSource}
          onPersonSourceChange={setSenderSource}
          fullName={senderName}
          onFullNameChange={setSenderName}
          phone={senderPhone}
          onPhoneChange={setSenderPhone}
          nationalId={senderNationalId}
          onNationalIdChange={setSenderNationalId}
          allowNone
        />
        <TransferPartyCard
          title="المستلم"
          kind={receiverKind}
          onKindChange={(v) => handleKindChange("receiver", v)}
          selectedOffice={receiverOffice}
          selectedPerson={receiverPerson}
          officeChoices={offices}
          personChoices={people}
          onSelectOffice={() => setPicker("receiverOffice")}
          onSelectPerson={() => setPicker("receiverPerson")}
          personSource={receiverSource}
          onPersonSourceChange={setReceiverSource}
          fullName={receiverName}
          onFullNameChange={setReceiverName}
          phone={receiverPhone}
          onPhoneChange={setReceiverPhone}
          nationalId={receiverNationalId}
          onNationalIdChange={setReceiverNationalId}
        />

        <View style={styles.amountRow}>
          <View style={styles.column}>
            <AppText style={styles.label}>العملة *</AppText>
            <Pressable
              style={styles.selectOnBackground}
              onPress={() => setPicker("currency")}
            >
              <AppText style={styles.selectText}>
                {currency ? `${currency.symbol} ${currency.code}` : "اختر"}
              </AppText>
              <ChevronDown size={18} color={colors.muted} strokeWidth={2} />
            </Pressable>
          </View>
          <View style={styles.column}>
            <AppText style={styles.label}>المبلغ *</AppText>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              style={styles.inputOnBackground}
              textAlign="right"
            />
          </View>
        </View>
        <View style={styles.amountRow}>
          <View style={styles.column}>
            <AppText style={styles.label}>عملة الاستلام</AppText>
            <Pressable
              style={styles.selectOnBackground}
              onPress={() => setPicker("receiverCurrency")}
            >
              <AppText style={styles.selectText}>
                {receiverCurrency?.code ?? "اختر"}
              </AppText>
              <ChevronDown size={18} color={colors.muted} strokeWidth={2} />
            </Pressable>
          </View>
          <View style={styles.column}>
            <AppText style={styles.label}>سعر الصرف</AppText>
            <TextInput
              value={
                payoutRate ||
                (preview.isCrossCurrency ? preview.payoutSystemRate : "1")
              }
              onChangeText={setPayoutRate}
              keyboardType="decimal-pad"
              style={styles.inputOnBackground}
              textAlign="right"
            />
          </View>
        </View>
        <TransferFeeCard
          title="عمولة المرسل"
          amount={senderFeeAmount}
          onAmountChange={setSenderFeeAmount}
          currency={senderFeeCurrency}
          onSelectCurrency={() => setPicker("senderFeeCurrency")}
          direction={senderFeeDirection}
          onDirectionChange={setSenderFeeDirection}
        />
        <TransferFeeCard
          title="عمولة المستلم"
          amount={receiverFeeAmount}
          onAmountChange={setReceiverFeeAmount}
          currency={receiverFeeCurrency}
          onSelectCurrency={() => setPicker("receiverFeeCurrency")}
          direction={receiverFeeDirection}
          onDirectionChange={setReceiverFeeDirection}
        />

        <View style={styles.summary}>
          <AppText style={styles.summaryTitle}>الملخص</AppText>
          <View style={styles.summaryGrid}>
            <Summary
              label={`على المرسل (${currency?.code ?? ""})`}
              value={format(preview.senderTotalDue, currency)}
            />
            <Summary
              label={`المستلم (${receiverCurrency?.code ?? ""})`}
              value={format(preview.receiverTotalDue, receiverCurrency)}
              green
            />
            <Summary
              label="سعر الصرف"
              value={
                preview.isCrossCurrency
                  ? payoutRate || preview.payoutAppliedRate
                  : "1.0000"
              }
            />
            <Summary
              label={`المكافئ الأساسي (${baseCurrency?.code ?? ""})`}
              value={format(preview.baseEquivalentAmount, baseCurrency)}
            />
          </View>
        </View>
        <View style={styles.notesField}>
          <AppText style={styles.label}>ملاحظات</AppText>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            multiline
            textAlignVertical="top"
            placeholder="ملاحظات..."
            placeholderTextColor={colors.placeholder}
            style={styles.notesInput}
          />
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <Pressable
          disabled={submitting}
          onPress={submit}
          style={[styles.submit, submitting && styles.submitDisabled]}
        >
          {submitting ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <AppText style={styles.submitText}>تأكيد الحوالة</AppText>
          )}
        </Pressable>
      </View>
      <TransferChoiceModal
        visible={picker !== null}
        title={pickerTitle}
        choices={choices}
        selectedId={selectedPickerId}
        onSelect={selectChoice}
        onClose={() => setPicker(null)}
      />
    </SafeAreaView>
  );
}

function toChoice(p: Party) {
  return { id: p.id, label: p.name, description: p.code };
}
function Summary({
  label,
  value,
  green = false,
}: {
  label: string;
  value: string;
  green?: boolean;
}) {
  return (
    <View style={styles.summaryItem}>
      <AppText style={styles.summaryLabel}>{label}</AppText>
      <AppText style={[styles.summaryValue, green && styles.summaryGreen]}>
        {value}
      </AppText>
    </View>
  );
}
