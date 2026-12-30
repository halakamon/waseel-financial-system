import { Tabs } from 'expo-router';
import { House, MoreHorizontal } from 'lucide-react-native';

const colors = {
  background: '#101412',
  bar: '#19211D',
  border: '#303A34',
  active: '#C9A96E',
  inactive: '#87918A',
};

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.active,
        tabBarInactiveTintColor: colors.inactive,
        tabBarStyle: {
          display: 'flex',
          height: 76,
          paddingTop: 9,
          paddingBottom: 10,
          backgroundColor: colors.bar,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          elevation: 0,
        },
        tabBarItemStyle: {
          flex: 1,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginTop: 3,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'الرئيسية',
          tabBarIcon: ({ color, size }) => (
            <House color={color} size={size} strokeWidth={2} />
          ),
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'المزيد',
          tabBarIcon: ({ color, size }) => (
            <MoreHorizontal color={color} size={size} strokeWidth={2} />
          ),
        }}
      />
    </Tabs>
  );
}