import { DappIdentity } from '@solana-mobile/seeker-connect-react-native'
import {
  createSolanaDevnet,
  createSolanaLocalnet,
  createSolanaMainnet,
  createSolanaTestnet,
  SolanaCluster,
} from '@wallet-ui/react-native-kit'

export class AppConfig {
  static identity: DappIdentity = { name: 'Long-Tail Radar', uri: 'https://long-tail-radar.example.com' }
  // Mainnet first: the radar shows mainnet tokens and swaps go through Jupiter on mainnet.
  static networks: SolanaCluster[] = [
    createSolanaMainnet({ url: process.env.EXPO_PUBLIC_RPC_URL || 'https://api.mainnet-beta.solana.com' }),
    createSolanaDevnet({ url: 'https://api.devnet.solana.com' }),
    createSolanaLocalnet({ url: 'http://localhost:8899' }),
    createSolanaTestnet({ url: 'https://api.testnet.solana.com' }),
  ]
}
