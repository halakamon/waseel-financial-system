import React from "react";
import { Alert } from "react-native";
import { useRouter } from "expo-router";
import NewTransferScreen from "@/features/finance/screens/NewTransferScreen";
import { api } from "@/core/api";
import type { CreateTransferFormValues } from "../../../shared/schemas/transfer.schema";

export default function NewTransferRoute() {
  const router = useRouter();

  const handleCreate = async (data: CreateTransferFormValues) => {
    if (!data.senderPartyId || !data.receiverPartyId) {
      throw new Error("يجب اختيار المرسل والمستلم أولاً.");
    }
    const transfer = await api.transfers.create({
      senderPartyId: data.senderPartyId,
      receiverPartyId: data.receiverPartyId,
      ...(data.senderPersonPartyId
        ? { senderPersonPartyId: data.senderPersonPartyId }
        : {}),
      ...(data.receiverPersonPartyId
        ? { receiverPersonPartyId: data.receiverPersonPartyId }
        : {}),
      ...(data.senderFullName ? { senderFullName: data.senderFullName } : {}),
      ...(data.senderPhone ? { senderPhone: data.senderPhone } : {}),
      ...(data.senderNationalId
        ? { senderNationalId: data.senderNationalId }
        : {}),
      ...(data.receiverFullName
        ? { receiverFullName: data.receiverFullName }
        : {}),
      ...(data.receiverPhone ? { receiverPhone: data.receiverPhone } : {}),
      ...(data.receiverNationalId
        ? { receiverNationalId: data.receiverNationalId }
        : {}),
      currencyId: data.currencyId,
      amount: data.amount,
      ...(data.receiverCurrencyId
        ? { receiverCurrencyId: data.receiverCurrencyId }
        : {}),
      ...(data.payoutExchangeRate
        ? { payoutExchangeRate: data.payoutExchangeRate }
        : {}),
      senderFeeAmount: data.senderFeeAmount,
      ...(data.senderFeeCurrencyId
        ? { senderFeeCurrencyId: data.senderFeeCurrencyId }
        : {}),
      senderFeeDirection: data.senderFeeDirection,
      receiverFeeAmount: data.receiverFeeAmount,
      ...(data.receiverFeeCurrencyId
        ? { receiverFeeCurrencyId: data.receiverFeeCurrencyId }
        : {}),
      receiverFeeDirection: data.receiverFeeDirection,
      ...(data.notes ? { notes: data.notes } : {}),
    });

    Alert.alert("تم إنشاء الحوالة", `رقم الحوالة: ${transfer.referenceNo}`);
    router.replace({
      pathname: "/transfer-details",
      params: {
        transferId: transfer.id,
      },
    });
  };

  return (
    <NewTransferScreen onBack={() => router.back()} onSubmit={handleCreate} />
  );
}
