// The only place layout direction is set. Styles use 'row' and textAlign 'left' (= start):
// React Native mirrors both in RTL. Never add row-reverse or direction: 'rtl'.
// forceRTL takes effect after the app is fully closed and reopened. Do not reload from here.
import { I18nManager } from 'react-native';

I18nManager.allowRTL(true);
I18nManager.forceRTL(true);
