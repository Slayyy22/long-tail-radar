import { Tabs } from 'expo-router'
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs'
import * as Haptics from 'expo-haptics'
import { Radar, Shield, Wallet } from 'lucide-react-native'
import { Pressable, Text, View } from 'react-native'
import { colors, fonts, radius } from '@/constants/theme'

const ICONS = { radar: Radar, guard: Shield, wallet: Wallet } as const
const LABELS: Record<string, string> = { radar: 'RADAR', guard: 'NIGHTWATCH', wallet: 'WALLET' }
type TabName = keyof typeof ICONS

/** Floating three-tab bar: Radar, Nightwatch (the guard route), Wallet. Scan stays routable but hidden. */
function RadarTabBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  const visible = state.routes.filter((r) => r.name in ICONS)

  return (
    // A solid strip under the floating bar, so list text never shows through or below it.
    <View
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        paddingTop: 6,
        paddingHorizontal: 12,
        paddingBottom: Math.max(insets.bottom, 12),
        backgroundColor: colors.bg,
      }}
    >
      <View
        style={{
          height: 62,
          borderRadius: radius.xl,
          backgroundColor: colors.card,
          borderColor: colors.cardBorder,
          borderWidth: 1,
          flexDirection: 'row',
          justifyContent: 'space-around',
          alignItems: 'center',
        }}
      >
        {visible.map((route) => {
          const focused = state.routes[state.index]?.key === route.key
          const Icon = ICONS[route.name as TabName]
          const color = focused ? colors.accent : colors.textFaint
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={(LABELS[route.name] ?? route.name).toLowerCase()}
              hitSlop={8}
              onPress={() => {
                if (!focused) {
                  Haptics.selectionAsync().catch(() => {})
                  navigateToTab(route.key)
                }
              }}
              style={{ alignItems: 'center', gap: 3, minWidth: 72, paddingVertical: 6 }}
            >
              <Icon size={22} color={color} strokeWidth={1.6} />
              <Text style={{ color, fontFamily: fonts.monoMedium, fontSize: 10, letterSpacing: 1 }}>
                {LABELS[route.name] ?? route.name.toUpperCase()}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <RadarTabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}
    >
      <Tabs.Screen name="radar" />
      <Tabs.Screen name="guard" />
      <Tabs.Screen name="wallet" />
      <Tabs.Screen name="scan" options={{ href: null }} />
    </Tabs>
  )
}
