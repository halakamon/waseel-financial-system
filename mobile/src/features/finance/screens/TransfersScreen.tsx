import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Search, RefreshCw } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppBar } from "@/shared/ui/AppBar";
import { AppText } from "@/shared/ui/AppText";
import { colors } from "@/constants/colors";

import type { TransferStatus } from "../../../../../shared/types/enums";
import { useTransfers } from "../hooks/useTransfers";
import { TransferListItem } from "../components/TransferListItem";

const filters: {
  label: string;
  value?: TransferStatus;
}[] = [
  { label: "الكل" },
  { label: "قيد الانتظار", value: "PENDING" },
  { label: "مدفوعة جزئياً", value: "PARTIALLY_PAID" },
  { label: "مدفوعة", value: "PAID" },
  { label: "ملغاة", value: "CANCELLED" },
];

export default function TransfersScreen() {
  const router = useRouter();

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<TransferStatus | undefined>();

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput);
    }, 400);

    return () => clearTimeout(timer);
  }, [searchInput]);

  const {
    items,
    loading,
    refreshing,
    loadingMore,
    error,
    hasMore,
    refresh,
    loadMore,
  } = useTransfers(search, status);

  const openTransfer = (transferId: string) => {
    router.push({
      pathname: "/transfer-details",
      params: { transferId },
    });
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <AppBar title="الحوالات" />

      <View style={styles.searchContainer}>
        <Search size={19} color={colors.muted} />

        <TextInput
          value={searchInput}
          onChangeText={setSearchInput}
          placeholder="ابحث برقم الحوالة أو الاسم"
          placeholderTextColor={colors.placeholder}
          style={styles.searchInput}
          returnKeyType="search"
        />

        {!!searchInput && (
          <Pressable onPress={() => setSearchInput("")}>
            <AppText style={styles.clearText}>مسح</AppText>
          </Pressable>
        )}
      </View>

      <ScrollView
        horizontal
        style={styles.filtersScroll}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filters}
      >
        {filters.map((filter) => {
          const selected = status === filter.value;

          return (
            <Pressable
              key={filter.label}
              onPress={() => setStatus(filter.value)}
              style={[styles.filter, selected && styles.selectedFilter]}
            >
              <AppText
                style={[
                  styles.filterText,
                  selected && styles.selectedFilterText,
                ]}
              >
                {filter.label}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView
        style={styles.list}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.primary}
          />
        }
      >
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
            <AppText style={styles.helperText}>جاري تحميل الحوالات...</AppText>
          </View>
        ) : error && items.length === 0 ? (
          <View style={styles.center}>
            <AppText style={styles.errorText}>{error}</AppText>

            <Pressable style={styles.retryButton} onPress={refresh}>
              <RefreshCw size={16} color={colors.primary} />
              <AppText style={styles.retryText}>إعادة المحاولة</AppText>
            </Pressable>
          </View>
        ) : items.length === 0 ? (
          <View style={styles.center}>
            <AppText style={styles.emptyTitle}>لا توجد حوالات</AppText>
            <AppText style={styles.helperText}>
              لم يتم العثور على حوالات مطابقة للبحث أو الفلتر.
            </AppText>
          </View>
        ) : (
          <>
            {items.map((transfer) => (
              <TransferListItem
                key={transfer.id}
                transfer={transfer}
                onPress={() => openTransfer(transfer.id)}
              />
            ))}

            {hasMore && (
              <Pressable
                style={styles.loadMoreButton}
                onPress={loadMore}
                disabled={loadingMore}
              >
                {loadingMore ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  <AppText style={styles.loadMoreText}>تحميل المزيد</AppText>
                )}
              </Pressable>
            )}
          </>
        )}

        {!!error && items.length > 0 && (
          <AppText style={styles.errorText}>{error}</AppText>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  searchContainer: {
    marginHorizontal: 20,
    marginTop: 12,
    marginBottom: 12,
    minHeight: 48,
    paddingHorizontal: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.inputBackground,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    paddingVertical: 10,
    fontFamily: "Cairo_400Regular",
  },
  clearText: {
    color: colors.primary,
    fontSize: 12,
  },
  filtersScroll: {
    flexGrow: 0,
    flexShrink: 0,
    height: 52,
  },

  filters: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    gap: 8,
    height: 52,
  },

  filter: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  selectedFilter: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterText: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: "600",
  },
  selectedFilterText: {
    color: "#FFFFFF",
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 5,
    paddingBottom: 25,
    flexGrow: 1,
  },
  center: {
    flex: 1,
    minHeight: 220,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: 20,
  },
  helperText: {
    color: colors.muted,
    fontSize: 12,
    textAlign: "center",
  },
  emptyTitle: {
    color: colors.text,
    fontWeight: "700",
    fontSize: 16,
  },
  errorText: {
    color: colors.error,
    fontSize: 12,
    textAlign: "center",
    marginVertical: 10,
  },
  retryButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    padding: 10,
  },
  retryText: {
    color: colors.primary,
    fontWeight: "600",
    fontSize: 13,
  },
  loadMoreButton: {
    alignItems: "center",
    justifyContent: "center",
    padding: 14,
    marginTop: 3,
  },
  loadMoreText: {
    color: colors.primary,
    fontWeight: "600",
    fontSize: 13,
  },
});
