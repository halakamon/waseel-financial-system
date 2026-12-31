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
    marginBottom: 24,
  },
  backButton: {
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
  section: {
    backgroundColor: colors.surface,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 15,
    marginBottom: 15,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 15,
  },
  personField: {
    flexDirection: "row",
    
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  personInput: {
    flex: 1,
  },
  field: {
    marginBottom: 13,
    width: "100%",
  },
  label: {
    color: colors.muted,
    fontSize: 12,
    marginBottom: 7,
  },
  input: {
    height: 47,
    borderRadius: 11,
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    color: colors.text,
    fontSize: 14,
  },
  warning: {
    flexDirection: "row",
    
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.warningBackground,
    padding: 10,
    borderRadius: 10,
    marginTop: 4,
  },
  warningText: {
    color: colors.warning,
    fontSize: 11,
    flex: 1,
    lineHeight: 18,
  },
  currencyRow: {
    flexDirection: "row",
    
    gap: 10,
  },
  currencyField: {
    flex: 1,
  },
  select: {
    height: 47,
    borderRadius: 11,
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    flexDirection: "row",
    
    justifyContent: "space-between",
    alignItems: "center",
  },
  selectText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  summary: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 18,
  },
  summaryTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 14,
  },
  summaryLine: {
    flexDirection: "row",
    
    justifyContent: "space-between",
    alignItems: "center",
    marginVertical: 6,
  },
  summaryLabel: {
    color: colors.muted,
    fontSize: 12,
  },
  summaryValue: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
    textAlign: "left",
  },
  summaryDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 9,
  },
  total: {
    color: colors.success,
    fontSize: 17,
    fontWeight: "800",
  },
  submit: {
    minHeight: 54,
    borderRadius: 14,
    backgroundColor: colors.primary,
    flexDirection: "row",
    
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  submitDisabled: {
    opacity: 0.4,
  },
  submitText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: "800",
  },
});


