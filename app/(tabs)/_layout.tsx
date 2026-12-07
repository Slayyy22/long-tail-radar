import { Tabs } from 'expo-router'
import { ColorValue, Text } from 'react-native'
import { colors } from '@/constants/theme'

const icon = (glyph: string) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return <Text style={{ color, fontSize: 18 }}>{glyph}</Text>
  }

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.cardBorder },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textDim,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="radar" options={{ title: 'Radar', tabBarIcon: icon('◎') }} />
      <Tabs.Screen name="scan" options={{ title: 'Scan', tabBarIcon: icon('⌕') }} />
      <Tabs.Screen name="guard" options={{ title: 'Guard', tabBarIcon: icon('⛨') }} />
      <Tabs.Screen name="wallet" options={{ title: 'Wallet', tabBarIcon: icon('◈') }} />
    </Tabs>
  )
}
