import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { ChevronLeft } from "lucide-react-native";

import { AppText } from "@/shared/ui/AppText";
import { colors } from "@/constants/colors";

import type { Transfer } from "../../../../../shared/types";

type Props = {
  transfer: Transfer;
  onPress: () => void;
};

const statusLabels: Record<Transfer["status"], string> = {
  PENDING: "قيد الانتظار",
  PARTIALLY_PAID: "مدفوعة جزئياً",
  PAID: "مدفوعة",
  CANCELLED: "ملغاة",
};

const statusColors: Record<
  Transfer["status"],
  { text: string; background: string }
> = {
  PENDING: { text: "#B7791F", background: "#FFFBEB" },
  PARTIALLY_PAID: { text: "#0284C7", background: "#EFF6FF" },
  PAID: { text: "#059669", background: "#ECFDF5" },
  CANCELLED: { text: "#DC2626", background: "#FEF2F2" },
};

export function TransferListItem({ transfer, onPress }: Props) {
  const senderName =
    transfer.senderFullName ||
    transfer.senderPersonParty?.name ||
    transfer.senderParty.name;

  const receiverName =
    transfer.receiverFullName ||
    transfer.receiverPersonParty?.name ||
    transfer.receiverParty.name;

  const statusStyle = statusColors[transfer.status];

  return (
    <Pressable style={styles.card} onPress={onPress}>
      <View style={styles.header}>
        <View style={styles.reference}>
          <AppText style={styles.referenceText}>{transfer.referenceNo}</AppText>
          <AppText style={styles.date}>
            {new Date(transfer.recordedAt).toLocaleDateString("ar")}
          </AppText>
        </View>

        <View
          style={[styles.status, { backgroundColor: statusStyle.background }]}
        >
          <AppText style={[styles.statusText, { color: statusStyle.text }]}>
            {statusLabels[transfer.status]}
          </AppText>
        </View>
      </View>

      <View style={styles.parties}>
        {/* المرسل - يمين */}
        <View style={styles.party}>
          <AppText style={styles.partyLabel}>من المرسل</AppText>
          <AppText style={styles.partyName}>{senderName}</AppText>
        </View>

        {/* المستلم - بالنص */}
        <View style={styles.party}>
          <AppText style={styles.partyLabel}>إلى المستلم</AppText>
          <AppText style={styles.partyName}>{receiverName}</AppText>
        </View>

        {/* السهم - أقصى اليسار */}
        <View style={styles.arrow}>
          <ChevronLeft size={20} color={colors.muted} />
        </View>
      </View>
      <View style={styles.footer}>
        <AppText style={styles.amount}>
          {transfer.amount} {transfer.currency.symbol}
        </AppText>

        <AppText style={styles.detailsLink}>التفاصيل</AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.cardBackground,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 15,
    marginBottom: 12,
    gap: 14,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  reference: {
    alignItems: "flex-start",
    gap: 4,
  },
  referenceText: {
    color: colors.text,
    fontWeight: "700",
    fontSize: 14,
  },
  date: {
    color: colors.muted,
    fontSize: 11,
  },
  status: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  statusText: {
    fontSize: 11,
    fontWeight: "600",
  },
  parties: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
    gap: 10,
  },

  party: {
    flex: 1,
    minWidth: 0,
    alignItems: "stretch",
    gap: 6,
  },

  partyLabel: {
    color: colors.muted,
    fontSize: 12,
    textAlign: "right",
  },

  partyName: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
    textAlign: "right",
  },

  arrow: {
    width: 24,
    alignItems: "center",
    justifyContent: "center",
  },

  footer: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  amount: {
    color: colors.primary,
    fontWeight: "700",
    fontSize: 15,
  },
  detailsLink: {
    color: colors.muted,
    fontSize: 12,
  },
});
