import { AppText as Text } from '@/shared/ui/AppText';
import React from "react";
import { logInfo } from "@/core/logging/logger";
import {

  ScrollView,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  Plus,
  RefreshCw,
  Wallet,
  ChevronLeft,
  Clock3,
} from "lucide-react-native";
import { colors } from "../../../constants/colors";
import styles from "./HomeScreen.styles";

type Props = {
  userName?: string;
  pendingTransfersCount?: number;
  onNewTransfer?: () => void;
  onReceive?: () => void;
  onPay?: () => void;
  onTransferPress?: (id: string) => void;
  onNotificationsPress?: () => void;
  onViewAllTransfers?: () => void;
};

const transfers = [
  {
    id: "TR-2026-001",
    name: "أحمد محمد",
    amount: "1,250.00",
    currency: "USD",
    date: "اليوم، 10:30 ص",
  },
  {
    id: "TR-2026-002",
    name: "محمد خالد",
    amount: "850.00",
    currency: "USD",
    date: "أمس، 04:15 م",
  },
];

const rtlText = {
  writingDirection: "rtl" as const,
  textAlign: "left" as const,
};

export default function HomeScreen({
  userName = "مستخدم وصّل",
  pendingTransfersCount = transfers.length,
  onNewTransfer,
  onReceive,
  onPay,
  onTransferPress,
  onNotificationsPress,
  onViewAllTransfers,
}: Props) {
  return (
    <SafeAreaView style={[styles.safeArea]}>
      <ScrollView
        contentContainerStyle={[styles.content]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.header]}>
          <View style={[styles.profile]}>
            <View style={styles.avatar}>
              <Text style={[styles.avatarText, rtlText]}>
                {userName.trim().charAt(0)}
              </Text>
            </View>
            <View style={{ alignItems: "flex-start" }}>
              <Text style={[styles.userName, rtlText]}>{userName}</Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.notification}
            onPress={() => {
              logInfo("HOME.NOTIFICATIONS.PRESS");
              onNotificationsPress?.();
            }}
            activeOpacity={0.75}
          >
            <Bell size={21} color={colors.text} />
            <View style={styles.notificationDot} />
          </TouchableOpacity>
        </View>

        <View style={[styles.connection]}>
          <CheckCircle2 size={15} color={colors.success} />
          <Text style={[styles.muted, rtlText]}>متصل بالخادم</Text>
          <View style={styles.onlineDot} />
        </View>

        <TouchableOpacity
          style={[styles.primaryButton]}
          onPress={onNewTransfer}
          activeOpacity={0.85}
        >
          <Plus size={23} color={colors.text} />
          <View style={[styles.primaryText, { alignItems: "flex-start" }]}>
            <Text style={[styles.primaryTitle, rtlText]}>حوالة جديدة</Text>
            <Text style={[styles.primarySubtitle, rtlText]}>
              إنشاء وتسجيل حوالة مالية جديدة
            </Text>
          </View>
          <ArrowLeftRight size={22} color={colors.text} />
        </TouchableOpacity>

        <Text style={[styles.sectionTitle, rtlText]}>العمليات السريعة</Text>

        <View style={[styles.quickActions]}>
          <TouchableOpacity
            style={[styles.actionCard]}
            onPress={() => {
              logInfo("HOME.RECEIVE.PRESS");
              onReceive?.();
            }}
            activeOpacity={0.8}
          >
            <View style={[styles.actionIcon, styles.receiveIcon]}>
              <ArrowDownLeft size={22} color={colors.success} />
            </View>
            <Text style={[styles.cardTitle, rtlText]}>قبض</Text>
            <Text style={[styles.cardSubtitle, rtlText]}>
              تسجيل دفعة مستلمة
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionCard]}
            onPress={() => {
              logInfo("HOME.PAY.PRESS");
              onPay?.();
            }}
            activeOpacity={0.8}
          >
            <View style={[styles.actionIcon, styles.payIcon]}>
              <ArrowUpRight size={22} color={colors.warning} />
            </View>
            <Text style={[styles.cardTitle, rtlText]}>دفع</Text>
            <Text style={[styles.cardSubtitle, rtlText]}>
              تسجيل دفعة مدفوعة
            </Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.sectionHeader]}>
          <View style={[styles.titleWithBadge]}>
            <Text style={[styles.sectionTitle, rtlText]}>
              حوالات بانتظار الدفع
            </Text>
            <View style={styles.countBadge}>
              <Text style={styles.countText}>{pendingTransfersCount}</Text>
            </View>
          </View>

          <TouchableOpacity
            onPress={() => {
              logInfo("HOME.TRANSFERS.VIEW_ALL");
              onViewAllTransfers?.();
            }}
            activeOpacity={0.7}
          >
            <Text style={[styles.link, rtlText]}>عرض الكل</Text>
          </TouchableOpacity>
        </View>

        {transfers.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={[styles.transferCard]}
            onPress={() => {
              logInfo("HOME.TRANSFER.PRESS", {
                transferId: item.id,
              });
              onTransferPress?.(item.id);
            }}
            activeOpacity={0.8}
          >
            <View style={[styles.transferTop]}>
              <View style={styles.transferIcon}>
                <Wallet size={19} color={colors.success} />
              </View>
              <View style={[styles.transferInfo, { alignItems: "flex-start" }]}>
                <Text style={[styles.cardTitle, rtlText]}>{item.name}</Text>
                <Text style={[styles.cardSubtitle, rtlText]}>{item.id}</Text>
              </View>
              <ChevronLeft size={19} color={colors.muted} />
            </View>

            <View style={styles.divider} />

            <View style={[styles.transferBottom]}>
              <View style={{ alignItems: "flex-start" }}>
                <Text style={[styles.cardSubtitle, rtlText]}>{item.date}</Text>
                <Text style={[styles.amount, rtlText]}>
                  {item.amount}{" "}
                  <Text style={styles.currency}>{item.currency}</Text>
                </Text>
              </View>

              <View style={[styles.pendingBadge]}>
                <Clock3 size={13} color={colors.warning} />
                <Text style={[styles.pendingText, rtlText]}>بانتظار الدفع</Text>
              </View>
            </View>
          </TouchableOpacity>
        ))}

        <View style={[styles.syncCard]}>
          <RefreshCw size={18} color={colors.success} />
          <View style={[styles.syncInfo, { alignItems: "flex-start" }]}>
            <Text style={[styles.cardTitle, rtlText]}>المزامنة مكتملة</Text>
            <Text style={[styles.cardSubtitle, rtlText]}>
              جميع البيانات متزامنة مع الخادم
            </Text>
          </View>
          <View style={styles.onlineDot} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}


