import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import TransferDetailsScreen from '@/features/finance/screens/TransferDetailsScreen';

export default function TransferDetailsRoute() {
  const router = useRouter();
  const { transferId } = useLocalSearchParams<{ transferId?: string }>();

  return (
    <TransferDetailsScreen
      transferId={transferId}
      onBack={() => router.back()}
    />
  );
}