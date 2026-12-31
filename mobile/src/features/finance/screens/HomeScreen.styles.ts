import { StyleSheet } from "react-native";
import { colors } from "../../../constants/colors";

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 30,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 18,
  },
  profile: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.primaryContainer,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 19,
    fontWeight: "800",
    color: colors.primary,
  },
  userName: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.text,
  },
  notification: {
    width: 43,
    height: 43,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  notificationDot: {
    position: "absolute",
    top: 8,
    right: 9,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.error,
  },
  connection: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 20,
  },
  muted: {
    fontSize: 12,
    color: colors.muted,
  },
  onlineDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.success,
  },
  primaryButton: {
    minHeight: 100,
    backgroundColor: colors.primary,
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 16,
    width: "100%",
    flexDirection: "row",
    
    alignItems: "center",
    justifyContent: "flex-start",
    marginBottom: 27,
  },
  primaryText: {
    flex: 1,
    marginHorizontal: 12,
  },
  primaryTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.onPrimary,
  },
  primarySubtitle: {
    fontSize: 12,
    color: colors.onPrimary,
    marginTop: 6,
    opacity: 0.9,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.text,
    marginBottom: 14,
  },
  quickActions: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 27,
  },
  actionCard: {
    flex: 1,
    backgroundColor: colors.cardBackground,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 15,
    // width: "100%",
    alignItems: "flex-start",
    
  },
  actionIcon: {
    width: 43,
    height: 43,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  receiveIcon: {
    backgroundColor: colors.successBackground,
  },
  payIcon: {
    backgroundColor: colors.warningBackground,
  },
  cardTitle: {
    width: "100%",
    fontSize: 14,
    fontWeight: "800",
    color: colors.text,
    textAlign: "left",
  },

  cardSubtitle: {
    width: "100%",
    fontSize: 11,
    color: colors.muted,
    marginTop: 5,
    textAlign: "left",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  titleWithBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  countBadge: {
    minWidth: 23,
    height: 23,
    borderRadius: 12,
    backgroundColor: colors.primaryContainer,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  countText: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.primary,
  },
  link: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primary,
  },
  transferCard: {
    backgroundColor: colors.cardBackground,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 15,
    marginBottom: 12,
  },
  transferTop: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    
    alignItems: "center",
    gap: 11,
  },
  transferIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.successBackground,
    alignItems: "center",
    justifyContent: "center",
  },
  transferInfo: {
    flex: 1,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 13,
  },
  transferBottom: {
    width: "100%",
    flexDirection: "row",
    
    justifyContent: "space-between",
    alignItems: "center",
  },
  amount: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.text,
    marginTop: 5,
  },
  currency: {
    fontSize: 11,
    color: colors.muted,
    fontWeight: "600",
  },
  pendingBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.warningBackground,
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  pendingText: {
    fontSize: 10,
    color: colors.warning,
    fontWeight: "700",
  },
  syncCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.cardBackground,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    marginTop: 8,
  },
  syncInfo: {
    flex: 1,
  },
});

export default styles;

