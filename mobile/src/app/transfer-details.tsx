import React from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import TransferDetailsScreen from '@/features/finance/screens/TransferDetailsScreen';

export default function TransferDetailsRoute() {
  const router = useRouter();

  return (
    <TransferDetailsScreen
      onBack={() => router.back()}
      onAddPayment={() => Alert.alert('تسجيل دفعة', 'سيتم ربط تسجيل الدفعات لاحقاً.')}
      onShareReceipt={() => Alert.alert('الإيصال', 'سيتم تفعيل مشاركة الإيصال لاحقاً.')}
      onCancelTransfer={() => Alert.alert('إلغاء الحوالة', 'سيتم ربط إلغاء الحوالة لاحقاً.')}
    />
  );
}