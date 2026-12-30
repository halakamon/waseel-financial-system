import React from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import HomeScreen from '@/features/finance/screens/HomeScreen';

export default function HomeRoute() {
  const router = useRouter();

  return (
    <HomeScreen
      userName="مستخدم وصّل"
      onNewTransfer={() => router.push('/new-transfer')}
      onReceive={() => Alert.alert('قبض دفعة', 'سيتم تفعيل تسجيل الدفعات قريباً.')}
      onPay={() => Alert.alert('دفع دفعة', 'سيتم تفعيل تسجيل الدفعات قريباً.')}
      onNotificationsPress={() => Alert.alert('الإشعارات', 'لا توجد إشعارات جديدة حالياً.')}
      onViewAllTransfers={() => router.push('/party-statement')}
      onTransferPress={() => router.push('/transfer-details')}
    />
  );
}