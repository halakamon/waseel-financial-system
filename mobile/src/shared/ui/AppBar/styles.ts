import { StyleSheet } from "react-native";
import { colors } from "@/constants/colors";
import { theme } from "@/constants/theme";

export const styles = StyleSheet.create({
  homeBar: {
    minHeight: 58,
    width: "100%",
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

  screenBar: {
    minHeight: 62,
    width: "100%",
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },

  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceMuted,
  },

  titleContainer: {
    flex: 1,
    alignItems: "flex-start",
  },

  title: {
    ...theme.typography.title,
    color: colors.text,
    fontSize: 19,
    fontWeight: "800",
  },

  subtitle: {
    color: colors.muted,
    fontSize: 12,
    marginTop: 4,
  },
});
