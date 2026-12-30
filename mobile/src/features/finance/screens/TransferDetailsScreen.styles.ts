
import { StyleSheet } from 'react-native';
import { colors } from '../../../constants/colors';

export default StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 18, paddingTop: 32, paddingBottom: 40 },
  header: { flexDirection: 'row', direction: 'rtl', alignItems: 'center', gap: 13, marginBottom: 20 },
  back: { width: 42, height: 42, borderRadius: 13, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: 20, fontWeight: '800' },
  subtitle: { color: colors.muted, fontSize: 12, marginTop: 4 },

  statusCard: { backgroundColor: colors.warningBackground, borderRadius: 17, padding: 19, alignItems: 'center', marginBottom: 14 },
  statusIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.warningBackground, alignItems: 'center', justifyContent: 'center' },
  statusTitle: { color: colors.warning, fontSize: 17, fontWeight: '800', marginTop: 10 },
  statusDescription: { color: colors.muted, fontSize: 12, marginTop: 5, textAlign: 'center' },
  reference: { color: colors.muted, fontSize: 11, marginTop: 12 },

  amountCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 16, flexDirection: 'row', direction: 'rtl', flexWrap: 'wrap', justifyContent: 'space-around', marginBottom: 14 },
  amountColumn: { flex: 1, alignItems: 'center', minWidth: '45%', paddingVertical: 5 },
  label: { color: colors.muted, fontSize: 11, textAlign: 'center' },
  amount: { color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 7 },
  currency: { color: colors.success, fontSize: 12, marginTop: 3 },
  amountDivider: { width: 1, backgroundColor: colors.border },
  exchange: { width: '100%', borderTopWidth: 1, borderTopColor: colors.border, marginTop: 14, paddingTop: 12, flexDirection: 'row', direction: 'rtl', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  exchangeText: { color: colors.muted, fontSize: 11 },

  section: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 15, marginBottom: 13 },
  sectionTitle: { color: colors.text, fontSize: 14, fontWeight: '700', marginBottom: 14 },
  partyRow: { flexDirection: 'row', direction: 'rtl', alignItems: 'center', gap: 10 },
  partyIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.successBackground, alignItems: 'center', justifyContent: 'center' },
  partyInfo: { flex: 1, alignItems: 'flex-end' },
  partyLabel: { color: colors.muted, fontSize: 10 },
  partyName: { color: colors.text, fontSize: 13, fontWeight: '700', marginTop: 3 },
  partyPhone: { color: colors.muted, fontSize: 11, marginTop: 3 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 13 },

  progressLabels: { flexDirection: 'row', direction: 'rtl', justifyContent: 'space-between', alignItems: 'center' },
  progressPercent: { color: colors.success, fontSize: 17, fontWeight: '800' },
  progressCaption: { color: colors.muted, fontSize: 11 },
  progressTrack: { height: 9, backgroundColor: colors.surfaceMuted, borderRadius: 6, overflow: 'hidden', marginTop: 12 },
  progressFill: { width: '75%', height: '100%', backgroundColor: colors.success, borderRadius: 6 },
  progressNumbers: { flexDirection: 'row', direction: 'rtl', justifyContent: 'space-between', marginTop: 10 },
  remaining: { color: colors.warning, fontSize: 10 },
  paid: { color: colors.success, fontSize: 10 },

  paymentRow: { flexDirection: 'row', direction: 'rtl', alignItems: 'center', gap: 9, borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: 11 },
  paymentIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.successBackground, alignItems: 'center', justifyContent: 'center' },
  paymentInfo: { flex: 1, alignItems: 'flex-end' },
  paymentAmount: { color: colors.text, fontSize: 13, fontWeight: '700' },
  paymentDate: { color: colors.muted, fontSize: 10, marginTop: 3 },
  paymentId: { color: colors.placeholder, fontSize: 9, marginTop: 2 },
  paidStatus: { color: colors.success, fontSize: 10 },

  addPayment: { height: 45, borderRadius: 11, backgroundColor: colors.primary, flexDirection: 'row', direction: 'rtl', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 14 },
  addPaymentText: { color: colors.onPrimary, fontSize: 12, fontWeight: '800' },
  shareButton: { height: 49, borderWidth: 1, borderColor: colors.primary, borderRadius: 12, flexDirection: 'row', direction: 'rtl', alignItems: 'center', justifyContent: 'center', gap: 9, marginTop: 2 },
  shareText: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  cancelButton: { height: 47, flexDirection: 'row', direction: 'rtl', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 8 },
  cancelText: { color: colors.error, fontSize: 12, fontWeight: '700' },
});
