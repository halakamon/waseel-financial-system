import React from 'react';
import { Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import TransferDetailsScreen from '@/features/finance/screens/TransferDetailsScreen';

export default function TransferDetailsRoute() {
  const router = useRouter();
  const { senderFullName, receiverFullName } = useLocalSearchParams<{ senderFullName?: string; receiverFullName?: string }>();

  return (
    <TransferDetailsScreen
      senderFullName={senderFullName}
      receiverFullName={receiverFullName}
      onBack={() => router.back()}
      onAddPayment={() => Alert.alert('تسجيل دفعة', 'سيتم ربط تسجيل الدفعات لاحقاً.')}
      onShareReceipt={() => Alert.alert('الإيصال', 'سيتم تفعيل مشاركة الإيصال لاحقاً.')}
      onCancelTransfer={() => Alert.alert('إلغاء الحوالة', 'سيتم ربط إلغاء الحوالة لاحقاً.')}
    />
  );
}