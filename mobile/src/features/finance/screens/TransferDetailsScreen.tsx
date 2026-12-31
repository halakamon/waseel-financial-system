import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import { CheckCircle2, Clock3, XCircle, UserRound } from "lucide-react-native";

import { AppText } from "@/shared/ui/AppText";
import { AppBar } from "@/shared/ui/AppBar";
import { api } from "@/core/api";
import { colors } from "@/constants/colors";

import type { Transfer } from "../../../../../shared/types";
import styles from "./TransferDetailsScreen.styles";

type Props = {
  transferId?: string;
  onBack?: () => void;
};

const STATUS_LABELS: Record<Transfer["status"], string> = {
  PENDING: "قيد الانتظار",
  PARTIALLY_PAID: "مدفوعة جزئياً",
  PAID: "مدفوعة بالكامل",
  CANCELLED: "ملغاة",
};

function amount(value?: string | number | null) {
  if (value === undefined || value === null || value === "") return "—";

  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return String(value);

  return parsed.toLocaleString("en-US", {
    maximumFractionDigits: 2,
  });
}

function date(value?: string | null) {
  if (!value) return "—";

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;

  return parsed.toLocaleString("ar", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function TransferDetailsScreen({ transferId, onBack }: Props) {
  const [transfer, setTransfer] = useState<Transfer | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadTransfer = useCallback(
    async (isRefresh = false) => {
      if (!transferId) {
        setError("رقم الحوالة غير موجود.");
        setLoading(false);
        return;
      }

      try {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);

        setError("");
        const result = await api.transfers.getById(transferId);
        setTransfer(result);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "تعذر تحميل تفاصيل الحوالة.",
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [transferId],
  );

  useEffect(() => {
    void loadTransfer();
  }, [loadTransfer]);

  const statusColor =
    transfer?.status === "PAID"
      ? colors.success
      : transfer?.status === "CANCELLED"
        ? colors.error
        : colors.warning;

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
        <AppText style={styles.message}>جاري تحميل تفاصيل الحوالة...</AppText>
      </View>
    );
  }

  if (error || !transfer) {
    return (
      <View style={styles.safeArea}>
        <AppBar title="تفاصيل الحوالة" onBack={onBack} />
        <View style={styles.center}>
          <AppText style={styles.error}>
            {error || "الحوالة غير موجودة."}
          </AppText>
          <AppText style={styles.retry} onPress={() => void loadTransfer()}>
            إعادة المحاولة
          </AppText>
        </View>
      </View>
    );
  }

  const senderName =
    transfer.senderFullName ||
    transfer.senderPersonParty?.name ||
    transfer.senderParty?.name ||
    "—";

  const receiverName =
    transfer.receiverFullName ||
    transfer.receiverPersonParty?.name ||
    transfer.receiverParty?.name ||
    "—";

  return (
    <View style={styles.safeArea}>
      <AppBar
        title="تفاصيل الحوالة"
        subtitle={transfer.referenceNo}
        onBack={onBack}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadTransfer(true)}
            tintColor={colors.primary}
          />
        }
      >
        <View style={styles.statusCard}>
          {transfer.status === "PAID" ? (
            <CheckCircle2 size={26} color={statusColor} />
          ) : transfer.status === "CANCELLED" ? (
            <XCircle size={26} color={statusColor} />
          ) : (
            <Clock3 size={26} color={statusColor} />
          )}

          <AppText style={[styles.statusTitle, { color: statusColor }]}>
            {STATUS_LABELS[transfer.status]}
          </AppText>

          <AppText style={styles.reference}>
            الرقم المرجعي: {transfer.referenceNo}
          </AppText>
        </View>

        <View style={styles.amountCard}>
          <View style={styles.amountColumn}>
            <AppText style={styles.label}>مبلغ الإرسال</AppText>
            <AppText style={styles.amount}>{amount(transfer.amount)}</AppText>
            <AppText style={styles.currency}>
              {transfer.currency?.code || "—"}
            </AppText>
          </View>

          <View style={styles.amountDivider} />

          <View style={styles.amountColumn}>
            <AppText style={styles.label}>مبلغ الاستلام</AppText>
            <AppText style={styles.amount}>
              {amount(transfer.receiverAmount ?? transfer.amount)}
            </AppText>
            <AppText style={styles.currency}>
              {transfer.receiverCurrency?.code ||
                transfer.currency?.code ||
                "—"}
            </AppText>
          </View>

          <View style={styles.exchange}>
            <AppText style={styles.exchangeText}>
              سعر الصرف:{" "}
              {amount(
                transfer.payoutExchangeRate || transfer.appliedRateToBase,
              )}
            </AppText>
            <AppText style={styles.exchangeText}>
              العمولة: {amount(transfer.feeAmount)}{" "}
              {transfer.feeCurrency?.code || transfer.currency?.code || ""}
            </AppText>
          </View>
        </View>

        <View style={styles.section}>
          <AppText style={styles.sectionTitle}>أطراف الحوالة</AppText>

          <View style={styles.partyRow}>
            <View style={styles.partyIcon}>
              <UserRound size={19} color={colors.success} />
            </View>
            <View style={styles.partyInfo}>
              <AppText style={styles.partyLabel}>المرسل</AppText>
              <AppText style={styles.partyName}>{senderName}</AppText>
              <AppText style={styles.partyPhone}>
                {transfer.senderPhone || "—"}
              </AppText>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.partyRow}>
            <View style={styles.partyIcon}>
              <UserRound size={19} color={colors.success} />
            </View>
            <View style={styles.partyInfo}>
              <AppText style={styles.partyLabel}>المستلم</AppText>
              <AppText style={styles.partyName}>{receiverName}</AppText>
              <AppText style={styles.partyPhone}>
                {transfer.receiverPhone || "—"}
              </AppText>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <AppText style={styles.sectionTitle}>معلومات الحوالة</AppText>

          <View style={styles.infoRow}>
            <AppText style={styles.infoLabel}>تاريخ التسجيل</AppText>
            <AppText style={styles.infoValue}>
              {date(transfer.recordedAt)}
            </AppText>
          </View>

          <View style={styles.infoRow}>
            <AppText style={styles.infoLabel}>حالة التسوية</AppText>
            <AppText style={styles.infoValue}>
              {transfer.settlementSummary?.isSettled
                ? "تمت التسوية"
                : "غير مكتملة"}
            </AppText>
          </View>

          {!!transfer.notes && (
            <View style={styles.notes}>
              <AppText style={styles.infoLabel}>ملاحظات</AppText>
              <AppText style={styles.infoValue}>{transfer.notes}</AppText>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <AppText style={styles.sectionTitle}>الدفعات المرتبطة</AppText>

          {!transfer.paymentAllocations?.length ? (
            <AppText style={styles.empty}>
              لا توجد دفعات مسجلة لهذه الحوالة.
            </AppText>
          ) : (
            transfer.paymentAllocations.map((allocation) => (
              <View key={allocation.id} style={styles.paymentRow}>
                <View style={styles.paymentIcon}>
                  <CheckCircle2 size={18} color={colors.success} />
                </View>

                <View style={styles.paymentInfo}>
                  <AppText style={styles.paymentAmount}>
                    {amount(allocation.allocatedAmount)}{" "}
                    {transfer.currency?.code || ""}
                  </AppText>
                  <AppText style={styles.paymentDate}>
                    {date(allocation.payment.paidAt)}
                  </AppText>
                  <AppText style={styles.paymentId}>
                    {allocation.payment.referenceNo}
                  </AppText>
                </View>
              </View>
            ))
          )}
        </View>

        <View style={styles.section}>
          <AppText style={styles.sectionTitle}>سجل حالة الحوالة</AppText>

          {!transfer.statusHistory?.length ? (
            <AppText style={styles.empty}>لا يوجد سجل تغييرات.</AppText>
          ) : (
            transfer.statusHistory.map((item) => (
              <View key={item.id} style={styles.historyRow}>
                <AppText style={styles.historyStatus}>
                  {STATUS_LABELS[item.toStatus]}
                </AppText>
                <AppText style={styles.paymentDate}>
                  {date(item.changedAt)}
                </AppText>
                {!!item.reason && (
                  <AppText style={styles.paymentDate}>
                    السبب: {item.reason}
                  </AppText>
                )}
                {!!item.changedBy?.fullName && (
                  <AppText style={styles.paymentDate}>
                    بواسطة: {item.changedBy.fullName}
                  </AppText>
                )}
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}
