import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F3F6FB',
  },
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 35,
  },
  content: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
  },
  brandArea: {
    alignItems: 'center',
    marginBottom: 34,
  },
  logo: {
    width: 76,
    height: 76,
    borderRadius: 23,
    backgroundColor: '#173B67',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 13,
    elevation: 5,
  },
  brand: {
    fontSize: 29,
    fontWeight: '800',
    color: '#173B67',
    textAlign: 'center',
  },
  tagline: {
    fontSize: 13,
    color: '#7B8798',
    textAlign: 'center',
    marginTop: 7,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 25,
    borderWidth: 1,
    borderColor: '#E9EDF3',
    elevation: 4,
    shadowColor: '#173B67',
    shadowOpacity: 0.07,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 7 },
  },
  cardHeader: {
    marginBottom: 27,
  },
  title: {
    fontSize: 21,
    fontWeight: '800',
    color: '#172F50',
    textAlign: 'right',
  },
  description: {
    fontSize: 13,
    color: '#8792A1',
    textAlign: 'right',
    marginTop: 9,
  },
  field: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    color: '#34445A',
    textAlign: 'right',
    marginBottom: 9,
  },
  input: {
    height: 55,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DDE4ED',
    backgroundColor: '#FAFBFD',
    paddingHorizontal: 15,
    color: '#203650',
    fontSize: 15,
  },
  errorBox: {
    backgroundColor: '#FFF1F0',
    borderWidth: 1,
    borderColor: '#F5D0CC',
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  errorText: {
    color: '#B33A32',
    fontSize: 13,
    textAlign: 'right',
  },
  button: {
    height: 55,
    backgroundColor: '#173B67',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 5,
  },
  buttonPressed: {
    backgroundColor: '#244F7F',
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  security: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 7,
    marginTop: 22,
  },
  securityText: {
    color: '#718092',
    fontSize: 12,
  },
  footer: {
    textAlign: 'center',
    color: '#929DAC',
    fontSize: 12,
    marginTop: 28,
  },
});

export default styles;
