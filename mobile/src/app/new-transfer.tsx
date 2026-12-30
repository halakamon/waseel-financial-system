import React from 'react';
import { useRouter } from 'expo-router';
import NewTransferScreen from '@/features/finance/screens/NewTransferScreen';

export default function NewTransferRoute() {
  const router = useRouter();

  return (
    <NewTransferScreen
      onBack={() => router.back()}
      onReview={(data) => router.push({ pathname: '/transfer-details', params: { senderFullName: data.senderFullName, receiverFullName: data.receiverFullName } })}
    />
  );
}