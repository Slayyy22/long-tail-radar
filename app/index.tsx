import { Redirect } from 'expo-router'

// The app opens on the Radar tab.
export default function Index() {
  return <Redirect href="/radar" />
}
