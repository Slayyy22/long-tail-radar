import { TAB_BAR_SPACE } from '@/components/ui'
import { ScrollView, Text } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AccountFeatureIndex } from '@/features/account/account-feature-index'
import { NetworkFeatureIndex } from '@/features/network/network-feature-index'
import { t } from '@/constants/theme'

// Wallet connection (Seeker Connect / Mobile Wallet Adapter) from the official template.
export default function WalletScreen() {
  return (
    <SafeAreaView style={[t.screen, { backgroundColor: '#ffffff' }]} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: TAB_BAR_SPACE }}>
        <Text style={{ fontSize: 24, fontWeight: '700' }}>Wallet</Text>
        <AccountFeatureIndex />
        <NetworkFeatureIndex />
      </ScrollView>
    </SafeAreaView>
  )
}
