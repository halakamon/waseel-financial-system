import React from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import PartyStatementScreen from '@/features/finance/screens/PartyStatementScreen';

export default function PartyStatementRoute() {
  const router = useRouter();

  return (
    <PartyStatementScreen
      onBack={() => router.back()}
      onSettle={() => Alert.alert('تسوية الحساب', 'سيتم ربط التسوية لاحقاً.')}
      onTransactionPress={() => router.push('/transfer-details')}
    />
  );
}