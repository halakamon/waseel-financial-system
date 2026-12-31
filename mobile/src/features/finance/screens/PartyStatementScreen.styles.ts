
import { StyleSheet } from "react-native";
import { colors } from "../../../constants/colors";

export default StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 32,
    paddingBottom: 40,
  },
  header: {
    flexDirection: "row",
    
    alignItems: "center",
    gap: 13,
    marginBottom: 20,
  },
  back: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "800",
  },
  subtitle: {
    color: colors.muted,
    fontSize: 12,
    marginTop: 4,
  },
  partyCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 17,
    padding: 16,
    marginBottom: 14,
  },
  partyTop: {
    flexDirection: "row",
    
    alignItems: "center",
    gap: 11,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: colors.successBackground,
    alignItems: "center",
    justifyContent: "center",
  },
  partyInfo: {
    flex: 1,
    alignItems: "flex-start",
  },
  partyName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "800",
  },
  phone: {
    color: colors.muted,
    fontSize: 11,
    marginTop: 4,
  },
  partyDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 15,
  },
  balanceHeader: {
    flexDirection: "row",
    
    justifyContent: "space-between",
    alignItems: "center",
  },
  balanceTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
  },
  balanceCaption: {
    color: colors.muted,
    fontSize: 10,
  },
  balances: {
    flexDirection: "row",
    
    gap: 8,
    marginTop: 13,
  },
  balanceItem: {
    flex: 1,
    backgroundColor: colors.inputBackground,
    borderRadius: 11,
    padding: 10,
    alignItems: "center",
  },
  balanceValue: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "800",
  },
  balanceCurrency: {
    color: colors.success,
    fontSize: 10,
    marginTop: 5,
  },
  filters: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    marginBottom: 19,
  },
  filterHeading: {
    flexDirection: "row",
    
    alignItems: "center",
    gap: 7,
    marginBottom: 14,
  },
  filterTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
  },
  label: {
    color: colors.muted,
    fontSize: 11,
    marginBottom: 8,
    marginTop: 4,
  },
  chips: {
    flexDirection: "row",
    
    flexWrap: "wrap",
    gap: 7,
    marginBottom: 10,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.border,
  },
  activeChip: {
    backgroundColor: colors.primaryContainer,
    borderColor: colors.primary,
  },
  chipText: {
    color: colors.muted,
    fontSize: 10,
  },
  activeChipText: {
    color: colors.primary,
    fontWeight: "700",
  },
  transactionsHeader: {
    flexDirection: "row",
    
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
  },
  resultCount: {
    color: colors.muted,
    fontSize: 11,
  },
  transaction: {
    flexDirection: "row",
    
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 13,
    padding: 12,
    marginBottom: 9,
  },
  transactionIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  inIcon: {
    backgroundColor: colors.successBackground,
  },
  outIcon: {
    backgroundColor: colors.warningBackground,
  },
  transactionInfo: {
    flex: 1,
    alignItems: "flex-start",
  },
  transactionTitle: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "700",
  },
  transactionDate: {
    color: colors.muted,
    fontSize: 10,
    marginTop: 5,
  },
  transactionId: {
    color: colors.placeholder,
    fontSize: 9,
    marginTop: 3,
  },
  transactionAmount: {
    fontSize: 11,
    fontWeight: "800",
    maxWidth: 105,
    textAlign: "left",
  },
  inAmount: {
    color: colors.success,
  },
  outAmount: {
    color: colors.warning,
  },
  settleButton: {
    minHeight: 52,
    borderRadius: 13,
    backgroundColor: colors.primary,
    flexDirection: "row",
    
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    marginTop: 12,
  },
  settleText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: "800",
  },
});


