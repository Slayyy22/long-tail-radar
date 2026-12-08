import { DappIdentity } from '@solana-mobile/seeker-connect-react-native'
import { createSolanaMainnet, SolanaCluster } from '@wallet-ui/react-native-kit'

export class AppConfig {
  static identity: DappIdentity = { name: 'Long-Tail Radar', uri: 'https://github.com/Slayyy22/long-tail-radar' }
  // Mainnet only: the radar shows mainnet tokens and swaps go through Jupiter on mainnet.
  static networks: SolanaCluster[] = [
    createSolanaMainnet({ url: process.env.EXPO_PUBLIC_RPC_URL || 'https://api.mainnet-beta.solana.com' }),
  ]
}
