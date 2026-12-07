import { Linking, Pressable, Text } from 'react-native'
import { ATTRIBUTION, ATTRIBUTION_URL } from '@/constants/radar-config'
import { colors } from '@/constants/theme'

/** "Data by CoinGecko API", shown wherever CoinGecko data is on screen. */
export function Attribution() {
  return (
    <Pressable onPress={() => Linking.openURL(ATTRIBUTION_URL)} hitSlop={8} accessibilityRole="link">
      <Text style={{ color: colors.textDim, fontSize: 12, textAlign: 'center', paddingVertical: 12 }}>
        {ATTRIBUTION}
      </Text>
    </Pressable>
  )
}
