import { AppText as Text } from "@/shared/ui/AppText";
import React from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppBar } from "@/shared/ui/AppBar";
import { ScrollView, TouchableOpacity, View } from "react-native";
import { colors } from "../../../constants/colors";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Share2,
  XCircle,
  Plus,
  UserRound,
} from "lucide-react-native";
import styles from "./TransferDetailsScreen.styles";
import { logInfo, logWarn } from "@/core/logging/logger";

type Props = {
  onBack?: () => void;
  onAddPayment?: () => void;
  onShareReceipt?: () => void;
  onCancelTransfer?: () => void;
  senderFullName?: string;
  receiverFullName?: string;
};

const payments = [
  {
    id: "PAY-001",
    date: "29 ديسمبر 2026 - 10:30 ص",
    amount: "500.00 USD",
    status: "مدفوعة",
  },
  {
    id: "PAY-002",
    date: "28 ديسمبر 2026 - 02:15 م",
    amount: "250.00 USD",
    status: "مدفوعة",
  },
];

export default function TransferDetailsScreen({
  onBack,
  onAddPayment,
  onShareReceipt,
  onCancelTransfer,
  senderFullName,
  receiverFullName,
}: Props) {
  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <AppBar title="تفاصيل الحوالة" subtitle="TR-2026-001" onBack={onBack} />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <TouchableOpacity style={styles.back} onPress={onBack}>
            <ArrowRight size={21} color={colors.text} />
          </TouchableOpacity>
          <View>
            <Text style={styles.title}>تفاصيل الحوالة</Text>
            <Text style={styles.subtitle}>TR-2026-001</Text>
          </View>
        </View>

        <View style={styles.statusCard}>
          <View style={styles.statusIcon}>
            <Clock3 size={23} color={colors.warning} />
          </View>
          <Text style={styles.statusTitle}>مدفوعة جزئياً</Text>
          <Text style={styles.statusDescription}>
            تم تسجيل جزء من قيمة الحوالة
          </Text>
          <Text style={styles.reference}>الرقم المرجعي: TR-2026-001</Text>
        </View>

        <View style={styles.amountCard}>
          <View style={styles.amountColumn}>
            <Text style={styles.label}>مبلغ الاستلام</Text>
            <Text style={styles.amount}>10,125,000</Text>
            <Text style={styles.currency}>SYP</Text>
          </View>
          <View style={styles.amountDivider} />
          <View style={styles.amountColumn}>
            <Text style={styles.label}>مبلغ الإرسال</Text>
            <Text style={styles.amount}>750.00</Text>
            <Text style={styles.currency}>USD</Text>
          </View>
          <View style={styles.exchange}>
            <Text style={styles.exchangeText}>سعر الصرف: 13,500</Text>
            <Text style={styles.exchangeText}>العمولة: 5 USD</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>أطراف الحوالة</Text>
          <View style={styles.partyRow}>
            <View style={styles.partyIcon}>
              <UserRound size={19} color={colors.success} />
            </View>
            <View style={styles.partyInfo}>
              <Text style={styles.partyLabel}>المرسل</Text>
              <Text style={styles.partyName}>{senderFullName || "—"}</Text>
              <Text style={styles.partyPhone}>09XXXXXXXX</Text>
            </View>
          </View>
          <View style={styles.divider} />
          <View style={styles.partyRow}>
            <View style={styles.partyIcon}>
              <UserRound size={19} color="#34B98A" />
            </View>
            <View style={styles.partyInfo}>
              <Text style={styles.partyLabel}>المستلم</Text>
              <Text style={styles.partyName}>{receiverFullName || "—"}</Text>
              <Text style={styles.partyPhone}>09XXXXXXXX</Text>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>تقدم الدفع</Text>
          <View style={styles.progressLabels}>
            <Text style={styles.progressPercent}>75%</Text>
            <Text style={styles.progressCaption}>المدفوع من قيمة الحوالة</Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={styles.progressFill} />
          </View>
          <View style={styles.progressNumbers}>
            <Text style={styles.remaining}>المتبقي: 250 USD</Text>
            <Text style={styles.paid}>المدفوع: 750 USD</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>الدفعات المسجلة</Text>
          {payments.map((payment) => (
            <View key={payment.id} style={styles.paymentRow}>
              <View style={styles.paymentIcon}>
                <CheckCircle2 size={18} color={colors.success} />
              </View>
              <View style={styles.paymentInfo}>
                <Text style={styles.paymentAmount}>{payment.amount}</Text>
                <Text style={styles.paymentDate}>{payment.date}</Text>
                <Text style={styles.paymentId}>{payment.id}</Text>
              </View>
              <Text style={styles.paidStatus}>{payment.status}</Text>
            </View>
          ))}
          <TouchableOpacity
            style={styles.addPayment}
            onPress={() => {
              logInfo("TRANSFER.DETAILS.ADD_PAYMENT");
              onAddPayment?.();
            }}
          >
            <Plus size={18} color={colors.onPrimary} />
            <Text style={styles.addPaymentText}>تسجيل دفعة جديدة</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.shareButton}
          onPress={() => {
            logInfo("TRANSFER.DETAILS.SHARE_RECEIPT");
            onShareReceipt?.();
          }}
        >
          <Share2 size={18} color={colors.primary} />
          <Text style={styles.shareText}>مشاركة الإيصال</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.cancelButton}
          onPress={() => {
            logWarn("TRANSFER.DETAILS.CANCEL_REQUESTED");
            onCancelTransfer?.();
          }}
        >
          <XCircle size={18} color={colors.error} />
          <Text style={styles.cancelText}>إلغاء الحوالة</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}
